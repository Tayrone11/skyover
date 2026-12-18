import { twoline2satrec } from 'satellite.js'
import { fetchRetry } from './net.js'
import { getItem, setItem, removeItem } from './store.js'

export const GROUPS = [
  { id: 'stations', label: 'Space stations (ISS, Tiangong)' },
  { id: 'visual', label: 'Brightest (visual)' },
  { id: 'weather', label: 'Weather' },
  { id: 'starlink', label: 'Starlink' },
]

const CACHE_TTL_MS = 6 * 60 * 60 * 1000
// CelesTrak updates element sets every couple of hours and refuses repeat downloads of the same
// data, so even a manual Refresh does not download again within this window.
export const MIN_REFRESH_MS = 2 * 60 * 60 * 1000
const CACHE_PREFIX = 'skyover:tle:'

/**
 * Besides the fixed groups, a "group" can be a search: `cat:20580` (NORAD catalog number)
 * or `name:hubble` (CelesTrak name search). Returns null for anything else.
 */
export function parseSearchGroup(id) {
  const m = /^(cat|name):(.+)$/.exec(id ?? '')
  if (!m) return null
  const value = m[2].trim()
  if (m[1] === 'cat') return /^\d{1,9}$/.test(value) ? { kind: 'cat', value } : null
  return value.length >= 2 && value.length <= 40 ? { kind: 'name', value } : null
}

/** Everyday names that differ from the catalog name (CelesTrak lists Hubble as "HST"). */
const ALIASES = {
  hubble: 20580, 'hubble space telescope': 20580, hst: 20580,
  iss: 25544, 'international space station': 25544, zarya: 25544,
  tiangong: 48274, css: 48274, 'chinese space station': 48274, tianhe: 48274,
}

/** Turn what someone typed into a search group id: digits mean a catalog number. */
export function searchGroupFor(text) {
  const q = (text ?? '').trim().replace(/^#/, '')
  const alias = ALIASES[q.toLowerCase()]
  if (alias) return `cat:${alias}`
  if (/^\d{1,9}$/.test(q)) return `cat:${Number(q)}`
  return q.length >= 2 ? `name:${q.slice(0, 40)}` : null
}

export const isKnownGroup = (id) => GROUPS.some((g) => g.id === id) || parseSearchGroup(id) != null

function celestrakPath(group) {
  const search = parseSearchGroup(group)
  const query = search?.kind === 'cat' ? `CATNR=${search.value}`
    : search?.kind === 'name' ? `NAME=${encodeURIComponent(search.value)}`
      : `GROUP=${encodeURIComponent(group)}`
  return `/NORAD/elements/gp.php?${query}&FORMAT=tle`
}

/** Sources tried in order. The Vite proxy only exists under `npm run dev` / `preview`. */
function sources(group) {
  const direct = `https://celestrak.org${celestrakPath(group)}`
  const list = []
  if (import.meta.env.DEV) list.push({ name: 'dev proxy', url: `/api/celestrak${celestrakPath(group)}` })
  list.push({ name: 'CelesTrak', url: direct })
  // Starlink also has CelesTrak's supplemental feed (from SpaceX's own ephemerides), which is
  // rate-limited separately: a good second source for the biggest download.
  if (group === 'starlink') list.push({ name: 'CelesTrak SupGP', url: 'https://celestrak.org/NORAD/elements/supplemental/sup-gp.php?FILE=starlink&FORMAT=tle' })
  list.push({ name: 'CORS proxy', url: `https://api.allorigins.win/raw?url=${encodeURIComponent(direct)}` })
  return list
}

async function readCache(group) {
  const entry = await getItem(CACHE_PREFIX + group)
  return typeof entry?.text === 'string' && typeof entry?.fetchedAt === 'number' ? entry : null
}

async function writeCache(group, text) {
  const entry = { text, fetchedAt: Date.now() }
  if (!(await setItem(CACHE_PREFIX + group, entry))) {
    // No room (only possible on the localStorage fallback): drop other groups and retry once.
    for (const g of GROUPS) if (g.id !== group) await removeItem(CACHE_PREFIX + g.id)
    await setItem(CACHE_PREFIX + group, entry)
  }
  return entry
}

/** Parse 3-line TLE text into satellites with satrecs. Invalid elements are skipped. */
export function parseTle(text) {
  const lines = text.split(/\r?\n/).map((l) => l.trimEnd()).filter(Boolean)
  const sats = []
  for (let i = 0; i + 2 < lines.length; ) {
    const name = lines[i]
    const l1 = lines[i + 1]
    const l2 = lines[i + 2]
    if (!l1?.startsWith('1 ') || !l2?.startsWith('2 ')) {
      i += 1
      continue
    }
    i += 3
    try {
      const satrec = twoline2satrec(l1, l2)
      if (satrec.error) continue
      sats.push({ id: satrec.satnum.trim(), name: name.trim(), satrec, tle: [l1, l2] })
    } catch {
      /* skip malformed element set */
    }
  }
  return sats
}

function looksLikeTle(text) {
  return /^1 \d{5}/m.test(text) && /^2 \d{5}/m.test(text)
}

async function fetchText(url, signal, timeoutMs = 15000) {
  // One retry per source: the next source (a proxy) is the real fallback.
  const res = await fetchRetry(url, { signal, timeoutMs, retries: 1 })
  // CelesTrak answers an unknown search with HTTP 404 and this exact message.
  if (res.status === 404) {
    const body = await res.text().catch(() => '')
    if (/no gp data found/i.test(body)) {
      const err = new Error('not found')
      err.notFound = true
      throw err
    }
  }
  if (!res.ok) {
    const err = new Error(res.status === 403 || res.status === 429 ? `rate-limited (HTTP ${res.status})` : `HTTP ${res.status}`)
    err.status = res.status
    throw err
  }
  const text = await res.text()
  if (/no gp data found/i.test(text)) {
    const err = new Error('not found')
    err.notFound = true
    throw err
  }
  if (!looksLikeTle(text)) {
    // CelesTrak answers with a plain-text message when it rate-limits or the group is unknown.
    throw new Error(text.trim().slice(0, 120) || 'empty response')
  }
  return text
}

/**
 * Load a CelesTrak group. Returns { sats, fetchedAt, source, stale, warning }.
 * Throws only if no network source and no cached copy are available.
 */
export async function loadGroup(group, { signal, force = false } = {}) {
  const cached = await readCache(group)
  const age = cached ? Date.now() - cached.fetchedAt : Infinity
  if (cached && (age < MIN_REFRESH_MS || (!force && age < CACHE_TTL_MS))) {
    return {
      sats: parseTle(cached.text), fetchedAt: cached.fetchedAt, source: 'cache', stale: false,
      info: force ? 'tle.upToDate' : undefined,
    }
  }

  const errors = []
  let limited = 0
  for (const src of sources(group)) {
    try {
      // Starlink is ~1.8 MB: give it (and the slower proxy) more time.
      const big = group === 'starlink'
      const text = await fetchText(src.url, signal, (big ? 40000 : 15000) * (src.name === 'CORS proxy' ? 1.5 : 1))
      const entry = await writeCache(group, text)
      return { sats: parseTle(text), fetchedAt: entry.fetchedAt, source: src.name, stale: false }
    } catch (e) {
      if (signal?.aborted) throw e
      if (e.notFound) {
        const err = new Error('No satellite matched that search.')
        err.code = 'tle.notFound'
        throw err
      }
      errors.push(`${src.name}: ${e.message}`)
      if (e.status === 403 || e.status === 429) limited++
    }
  }

  if (cached) {
    return {
      sats: parseTle(cached.text),
      fetchedAt: cached.fetchedAt,
      source: 'cache',
      stale: true,
      warning: 'tle.stale',
    }
  }
  const err = new Error('Could not load orbital data from CelesTrak. It may be rate-limiting or unreachable; try again in a few minutes.')
  // CelesTrak refuses repeat downloads of unchanged data for up to ~2 hours: say so plainly.
  err.code = limited > 0 ? 'tle.limited' : 'tle.failed'
  err.details = errors
  throw err
}
