import { twoline2satrec } from 'satellite.js'

export const GROUPS = [
  { id: 'stations', label: 'Space stations (ISS, Tiangong)' },
  { id: 'visual', label: 'Brightest (visual)' },
  { id: 'weather', label: 'Weather' },
  { id: 'starlink', label: 'Starlink' },
]

const CACHE_TTL_MS = 6 * 60 * 60 * 1000
const CACHE_PREFIX = 'skyover:tle:'
const celestrakPath = (group) => `/NORAD/elements/gp.php?GROUP=${encodeURIComponent(group)}&FORMAT=tle`

/** Sources tried in order. The Vite proxy only exists under `npm run dev` / `preview`. */
function sources(group) {
  const direct = `https://celestrak.org${celestrakPath(group)}`
  const list = []
  if (import.meta.env.DEV) list.push({ name: 'dev proxy', url: `/api/celestrak${celestrakPath(group)}` })
  list.push({ name: 'CelesTrak', url: direct })
  list.push({ name: 'CORS proxy', url: `https://api.allorigins.win/raw?url=${encodeURIComponent(direct)}` })
  return list
}

function readCache(group) {
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + group)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (typeof parsed?.text !== 'string' || typeof parsed?.fetchedAt !== 'number') return null
    return parsed
  } catch {
    return null
  }
}

function writeCache(group, text) {
  const entry = { text, fetchedAt: Date.now() }
  try {
    localStorage.setItem(CACHE_PREFIX + group, JSON.stringify(entry))
  } catch {
    // Quota exceeded (Starlink is large): drop other groups' caches and retry once.
    try {
      for (const g of GROUPS) if (g.id !== group) localStorage.removeItem(CACHE_PREFIX + g.id)
      localStorage.setItem(CACHE_PREFIX + group, JSON.stringify(entry))
    } catch {
      /* caching is best-effort */
    }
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

async function fetchText(url, signal) {
  const res = await fetch(url, { signal })
  if (!res.ok) {
    const err = new Error(res.status === 403 || res.status === 429 ? `rate-limited (HTTP ${res.status})` : `HTTP ${res.status}`)
    err.status = res.status
    throw err
  }
  const text = await res.text()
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
  const cached = readCache(group)
  if (!force && cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return { sats: parseTle(cached.text), fetchedAt: cached.fetchedAt, source: 'cache', stale: false }
  }

  const errors = []
  for (const src of sources(group)) {
    try {
      const text = await fetchText(src.url, signal)
      const entry = writeCache(group, text)
      return { sats: parseTle(text), fetchedAt: entry.fetchedAt, source: src.name, stale: false }
    } catch (e) {
      if (signal?.aborted) throw e
      errors.push(`${src.name}: ${e.message}`)
    }
  }

  if (cached) {
    return {
      sats: parseTle(cached.text),
      fetchedAt: cached.fetchedAt,
      source: 'cache',
      stale: true,
      warning: 'Could not refresh orbital data, showing the last saved copy.',
    }
  }
  const err = new Error('Could not load orbital data from CelesTrak. It may be rate-limiting or unreachable; try again in a few minutes.')
  err.details = errors
  throw err
}
