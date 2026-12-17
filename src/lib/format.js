const POINTS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW']

export const compass = (az) => POINTS[Math.round(((az % 360) + 360) % 360 / 22.5) % 16]
export const fmtAz = (az) => `${Math.round(az)}° ${compass(az)}`

export function fmtTime(date, timeZone, opts = {}) {
  try {
    return new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', timeZone, ...opts }).format(date)
  } catch {
    return new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', ...opts }).format(date)
  }
}

export function fmtDay(date, timeZone) {
  return fmtTime(date, timeZone, { hour: undefined, minute: undefined, weekday: 'short', day: 'numeric', month: 'short' })
}

export function fmtDuration(sec) {
  const m = Math.floor(sec / 60)
  const s = sec % 60
  if (m === 0) return `${s}s`
  return `${m}m ${String(s).padStart(2, '0')}s`
}

export function fmtCountdown(ms) {
  if (ms <= 0) return 'now'
  const totalMin = Math.floor(ms / 60000)
  const h = Math.floor(totalMin / 60)
  const m = totalMin % 60
  if (h === 0) return `in ${m} min`
  return `in ${h}h ${String(m).padStart(2, '0')}m`
}

/** Great-circle distance (km) and initial bearing (deg) from a to b. */
export function bearingDistance(a, b) {
  const R = 6371
  const toRad = (d) => (d * Math.PI) / 180
  const φ1 = toRad(a.lat), φ2 = toRad(b.lat)
  const Δφ = toRad(b.lat - a.lat), Δλ = toRad(b.lon - a.lon)
  const h = Math.sin(Δφ / 2) ** 2 + Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) ** 2
  const distanceKm = 2 * R * Math.asin(Math.sqrt(h))
  const y = Math.sin(Δλ) * Math.cos(φ2)
  const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ)
  const bearing = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360
  return { distanceKm, bearing }
}
