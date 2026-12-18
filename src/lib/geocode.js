import { fetchRetry } from './net.js'

/** Free place search via Open-Meteo geocoding (no key). */
export async function searchPlaces(query, signal, lang = 'en') {
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=6&language=${encodeURIComponent(lang)}&format=json`
  let res
  try {
    res = await fetchRetry(url, { signal, timeoutMs: 8000, retries: 1 })
  } catch (e) {
    if (signal?.aborted) throw e
    throw new Error('Place search is unreachable right now. You can still enter coordinates.')
  }
  if (!res.ok) throw new Error(`Place search failed (HTTP ${res.status}).`)
  const data = await res.json()
  return (data.results ?? []).map((r) => ({
    name: [r.name, r.admin1, r.country].filter(Boolean).join(', '),
    lat: r.latitude,
    lon: r.longitude,
    elevation: r.elevation ?? 0,
  }))
}
