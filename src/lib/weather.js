import { fetchRetry } from './net.js'

const HOURLY = 'cloud_cover,cloud_cover_low,cloud_cover_mid,cloud_cover_high,visibility'
const CACHE_PREFIX = 'skyover:wx:'
const FRESH_MS = 60 * 60 * 1000 // forecasts update hourly
const STALE_MS = 12 * 60 * 60 * 1000 // still better than nothing if the service is down

const cacheKey = (lat, lon) => `${CACHE_PREFIX}${lat.toFixed(2)},${lon.toFixed(2)}`
function readCache(lat, lon) {
  try {
    const hit = JSON.parse(localStorage.getItem(cacheKey(lat, lon)))
    return hit && Array.isArray(hit.data?.hours) ? hit : null
  } catch {
    return null
  }
}
function writeCache(lat, lon, data) {
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith(CACHE_PREFIX)) localStorage.removeItem(k) // keep just one place
    localStorage.setItem(cacheKey(lat, lon), JSON.stringify({ at: Date.now(), data }))
  } catch { /* best effort */ }
}

/**
 * Hourly cloud and visibility forecast from Open-Meteo (no key needed), cached for an hour.
 * If the service fails, a forecast up to 12 hours old is returned with `stale: true`.
 */
export async function fetchConditions({ lat, lon }, signal) {
  const cached = readCache(lat, lon)
  if (cached && Date.now() - cached.at < FRESH_MS) return cached.data
  try {
    const data = await fetchConditionsLive({ lat, lon }, signal)
    writeCache(lat, lon, data)
    return data
  } catch (e) {
    if (signal?.aborted) throw e
    if (cached && Date.now() - cached.at < STALE_MS) return { ...cached.data, stale: true }
    throw e
  }
}

async function fetchConditionsLive({ lat, lon }, signal) {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}` +
    `&hourly=${HOURLY}&timezone=auto&forecast_days=3&timeformat=unixtime`
  let res
  try {
    res = await fetchRetry(url, { signal, timeoutMs: 12000, retries: 2 })
  } catch (e) {
    if (signal?.aborted) throw e
    throw Object.assign(new Error('Weather service unreachable (offline or blocked).'), { code: 'wx.unreachable' })
  }
  if (!res.ok) {
    throw Object.assign(new Error(`Weather HTTP ${res.status}`), { code: res.status === 429 ? 'wx.rate' : 'wx.failed' })
  }
  let data
  try {
    data = await res.json()
  } catch {
    throw Object.assign(new Error('Weather answer was not valid JSON'), { code: 'wx.failed' })
  }
  const h = data?.hourly
  const ok = h && Array.isArray(h.time) && ['cloud_cover', 'cloud_cover_low', 'cloud_cover_mid', 'cloud_cover_high', 'visibility'].every((k) => Array.isArray(h[k]))
  if (!ok) throw Object.assign(new Error('Weather answer had an unexpected shape'), { code: 'wx.failed' })
  const hours = h.time.map((t, i) => ({
    time: t * 1000,
    total: h.cloud_cover[i],
    low: h.cloud_cover_low[i],
    mid: h.cloud_cover_mid[i],
    high: h.cloud_cover_high[i],
    visibilityM: h.visibility[i],
  }))
  return { timezone: data.timezone, hours }
}

/** Hourly row closest to `date`, or null if the forecast does not cover it. */
export function conditionsAt(conditions, date) {
  if (!conditions?.hours?.length) return null
  const t = date.getTime()
  let best = null
  for (const row of conditions.hours) {
    if (!best || Math.abs(row.time - t) < Math.abs(best.time - t)) best = row
  }
  return best && Math.abs(best.time - t) <= 90 * 60 * 1000 ? best : null
}

/**
 * Sky score. Low and mid clouds block a satellite far more than thin high cirrus,
 * so they're weighted more heavily than the raw total.
 */
export function skyScore(row) {
  if (!row || row.total == null) return { level: 'unknown', label: 'No forecast' }
  const effective = Math.max(row.low ?? 0, row.mid ?? 0, (row.high ?? 0) * 0.5, (row.total ?? 0) * 0.8)
  const hazy = row.visibilityM != null && row.visibilityM < 5000
  if (effective < 25 && !hazy) return { level: 'clear', label: 'Clear', effective }
  if (effective < 65) return { level: 'partly', label: 'Partly Cloudy', effective }
  return { level: 'obscured', label: 'Obscured', effective }
}
