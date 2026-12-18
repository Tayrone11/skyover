import { GROUPS } from './tle.js'

const num = (v, min, max) => {
  if (v == null || v === '') return null
  const n = Number(v)
  return Number.isFinite(n) && n >= min && n <= max ? n : null
}

/**
 * Read a shared link (?lat=&lon=&alt=&place=&g=&sat=). Anything invalid is ignored,
 * so a mangled link falls back to the user's saved settings instead of breaking.
 */
export function parseShareParams(search) {
  const q = new URLSearchParams(search)
  const out = {}
  const lat = num(q.get('lat'), -90, 90)
  const lon = num(q.get('lon'), -180, 180)
  if (lat != null && lon != null) {
    const elevation = num(q.get('alt'), -500, 9000) ?? 0
    const place = (q.get('place') ?? '').trim().slice(0, 80)
    out.location = { name: place || `${lat.toFixed(2)}, ${lon.toFixed(2)}`, lat, lon, elevation }
  }
  const g = q.get('g')
  if (g && GROUPS.some((x) => x.id === g)) out.group = g
  const sat = q.get('sat')
  if (sat && /^\d{1,9}$/.test(sat)) out.satId = sat
  return out
}

/**
 * Build a link to this view. Coordinates are rounded to ~1 km, and a "My location"
 * fix is never named, so sharing does not reveal exactly where someone lives.
 */
export function buildShareUrl(base, { location, group, satId }) {
  const u = new URL(base)
  u.search = ''
  u.hash = ''
  u.searchParams.set('lat', location.lat.toFixed(2))
  u.searchParams.set('lon', location.lon.toFixed(2))
  if (location.elevation) u.searchParams.set('alt', String(Math.round(location.elevation / 10) * 10))
  if (location.name && location.nameKey !== 'loc.mine' && !/^-?\d/.test(location.name)) u.searchParams.set('place', location.name)
  if (group) u.searchParams.set('g', group)
  if (satId) u.searchParams.set('sat', satId)
  return u.toString()
}

/** Remove share params from the address bar once they have been applied. */
export function clearShareParams() {
  try {
    const u = new URL(window.location.href)
    if (!u.search) return
    u.search = ''
    window.history.replaceState(null, '', u.toString())
  } catch { /* ignore */ }
}
