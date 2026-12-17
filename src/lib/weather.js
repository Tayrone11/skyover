const HOURLY = 'cloud_cover,cloud_cover_low,cloud_cover_mid,cloud_cover_high,visibility'

/** Fetch hourly cloud and visibility forecast from Open-Meteo (no key needed). */
export async function fetchConditions({ lat, lon }, signal) {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}` +
    `&hourly=${HOURLY}&timezone=auto&forecast_days=3&timeformat=unixtime`
  let res
  try {
    res = await fetch(url, { signal })
  } catch (e) {
    if (signal?.aborted) throw e
    throw Object.assign(new Error('Weather service unreachable (offline or blocked).'), { code: 'wx.unreachable' })
  }
  if (!res.ok) {
    throw Object.assign(new Error(`Weather HTTP ${res.status}`), { code: res.status === 429 ? 'wx.rate' : 'wx.failed' })
  }
  const data = await res.json()
  const h = data.hourly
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
