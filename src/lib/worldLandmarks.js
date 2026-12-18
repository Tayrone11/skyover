import { bearingDistance } from './format.js'
import { fetchRetry } from './net.js'

/**
 * Worldwide landmarks from Wikidata (free, no key, CORS-enabled).
 *
 * Two groups, ranked by how many Wikipedia language editions cover them (sitelinks),
 * which is a good proxy for "a local would know this":
 *  - mountains and volcanoes within 120 km (visible from far away), and
 *  - towers, skyscrapers, monuments, churches, castles, stadiums, bridges, etc. within 15 km, and
 *  - towns and cities within 40 km, used only to fill gaps (in the countryside they are often
 *    the only references people know: "toward Ashtarak").
 */
const ENDPOINT = 'https://query.wikidata.org/sparql'
const CACHE_PREFIX = 'skyover:lm2:' // v2: includes towns
const CACHE_TTL_MS = 30 * 24 * 3600 * 1000

const PEAK_TYPES = ['Q8502', 'Q8072', 'Q169358', 'Q212057'] // mountain, volcano, stratovolcano, shield volcano
const NEAR_TYPES = [
  'Q12518', 'Q11166728', 'Q1440300', 'Q11303', 'Q4989906', 'Q179700', 'Q16970', 'Q2977', 'Q32815', 'Q23413',
  'Q57821', 'Q16560', 'Q12280', 'Q483110', 'Q153562', 'Q24354', 'Q13417', 'Q2041172', 'Q39715', 'Q44539',
  'Q202570', 'Q5003624', 'Q2319498', 'Q1798641', 'Q1195942', 'Q33506', 'Q1248784', 'Q41176', 'Q811979',
  'Q1081138', 'Q570116', 'Q842402', 'Q207694', 'Q22698', 'Q174782', 'Q16917', 'Q108325', 'Q1370598',
]

export function query(lat, lon, lang) {
  const center = `"Point(${lon} ${lat})"^^geo:wktLiteral`
  const values = (ids) => ids.map((q) => `wd:${q}`).join(' ')
  return `SELECT ?item ?label ?enLabel ?coord ?links ?peak WHERE {
  { SERVICE wikibase:around { ?item wdt:P625 ?coord . bd:serviceParam wikibase:center ${center} . bd:serviceParam wikibase:radius "120" . }
    VALUES ?pt { ${values(PEAK_TYPES)} } ?item wdt:P31 ?pt . ?item wikibase:sitelinks ?links . FILTER(?links >= 12) BIND(1 AS ?peak) }
  UNION
  { SERVICE wikibase:around { ?item wdt:P625 ?coord . bd:serviceParam wikibase:center ${center} . bd:serviceParam wikibase:radius "15" . }
    VALUES ?nt { ${values(NEAR_TYPES)} } ?item wdt:P31 ?nt . ?item wikibase:sitelinks ?links . FILTER(?links >= 5) }
  OPTIONAL { ?item rdfs:label ?label FILTER(lang(?label) = "${lang}") }
  OPTIONAL { ?item rdfs:label ?enLabel FILTER(lang(?enLabel) = "en") }
} ORDER BY DESC(?links) LIMIT 80`
}

/**
 * Towns and cities (population 5,000+) within 30 km. Asked only when the main query finds few
 * sights, because walking the settlement class tree is slow where there are many towns.
 */
export function townQuery(lat, lon, lang) {
  const center = `"Point(${lon} ${lat})"^^geo:wktLiteral`
  return `SELECT DISTINCT ?item ?label ?enLabel ?coord ?links ?town WHERE {
  SERVICE wikibase:around { ?item wdt:P625 ?coord . bd:serviceParam wikibase:center ${center} . bd:serviceParam wikibase:radius "30" . }
  ?item wikibase:sitelinks ?links . FILTER(?links >= 15)
  FILTER EXISTS { ?item wdt:P1082 ?pop . FILTER(?pop >= 5000) }
  FILTER EXISTS { ?item wdt:P31/wdt:P279* wd:Q486972 }
  BIND(1 AS ?town)
  OPTIONAL { ?item rdfs:label ?label FILTER(lang(?label) = "${lang}") }
  OPTIONAL { ?item rdfs:label ?enLabel FILTER(lang(?enLabel) = "en") }
} ORDER BY DESC(?links) LIMIT 30`
}

const parsePoint = (wkt) => {
  const m = /Point\(([-\d.eE]+) ([-\d.eE]+)\)/.exec(wkt)
  return m ? { lon: Number(m[1]), lat: Number(m[2]) } : null
}

/** Turn SPARQL rows into unique landmarks (an item can have several coordinates). */
export function parseRows(rows) {
  const byId = new Map()
  for (const b of rows) {
    const id = b.item.value.split('/').pop()
    const pt = parsePoint(b.coord.value)
    const name = b.label?.value || b.enLabel?.value
    if (!pt || !name || byId.has(id)) continue
    byId.set(id, { id, name, lat: pt.lat, lon: pt.lon, links: Number(b.links.value), kind: b.peak ? 'mountain' : b.town ? 'town' : 'landmark' })
  }
  return [...byId.values()]
}

/**
 * Keep the landmarks that make good direction references from this spot:
 * not too close, no near-duplicates, spread around the horizon, best-known first.
 */
export function selectLandmarks(list, observer, { max = 14, minDistanceKm = 0.4, minSeparationDeg = 6, minUseful = 6 } = {}) {
  const minKm = (lm) => (lm.kind === 'mountain' || lm.kind === 'town' ? 3 : minDistanceKm)
  const withGeo = list
    .map((lm) => ({ ...lm, ...bearingDistance(observer, lm) }))
    .filter((lm) => lm.distanceKm >= minKm(lm))
    .sort((a, b) => b.links - a.links)
  const chosen = []
  const add = (lm) => {
    const tooClose = chosen.some((c) => {
      const sep = Math.abs(((lm.bearing - c.bearing + 540) % 360) - 180)
      return sep < minSeparationDeg || bearingDistance(c, lm).distanceKm < 0.3
    })
    if (!tooClose) chosen.push(lm)
  }
  // Sights and mountains first; towns only fill in where there are few of those.
  for (const lm of withGeo) if (lm.kind !== 'town' && chosen.length < max) add(lm)
  const townLimit = Math.min(max, Math.max(minUseful, chosen.length + 2))
  for (const lm of withGeo) if (lm.kind === 'town' && chosen.length < townLimit) add(lm)
  return chosen
}

const cacheKey = (lat, lon, lang) => `${CACHE_PREFIX}${lat.toFixed(2)},${lon.toFixed(2)}:${lang}`

/** Fetch (or read cached) landmarks near a point. Rounds to ~1 km so nearby moves reuse the cache. */
export async function fetchWorldLandmarks({ lat, lon }, lang, signal) {
  const rlat = Math.round(lat * 100) / 100
  const rlon = Math.round(lon * 100) / 100
  const key = cacheKey(rlat, rlon, lang)
  try {
    const hit = JSON.parse(localStorage.getItem(key))
    if (hit && Date.now() - hit.at < CACHE_TTL_MS && Array.isArray(hit.list)) return hit.list
  } catch { /* ignore */ }

  const url = `${ENDPOINT}?format=json&query=${encodeURIComponent(query(rlat, rlon, lang))}`
  let res
  try {
    res = await fetchRetry(url, { signal, timeoutMs: 35000, retries: 1, baseDelayMs: 1500, init: { headers: { Accept: 'application/sparql-results+json' } } })
  } catch (e) {
    if (signal?.aborted) throw e
    throw new Error('Wikidata unreachable')
  }
  if (!res.ok) throw new Error(`Wikidata HTTP ${res.status}`)
  const data = await res.json()
  let list = parseRows(data.results?.bindings ?? [])
  // Few sights here (countryside): add nearby towns as references. Optional, so failures are ignored.
  if (selectLandmarks(list, { lat: rlat, lon: rlon }).length < 6) {
    try {
      const tr = await fetchRetry(`${ENDPOINT}?format=json&query=${encodeURIComponent(townQuery(rlat, rlon, lang))}`,
        { signal, timeoutMs: 25000, retries: 0, init: { headers: { Accept: 'application/sparql-results+json' } } })
      if (tr.ok) {
        const towns = parseRows((await tr.json()).results?.bindings ?? [])
        const seen = new Set(list.map((l) => l.id))
        list = [...list, ...towns.filter((t) => !seen.has(t.id))]
      }
    } catch (e) {
      if (signal?.aborted) throw e
    }
  }
  try { localStorage.setItem(key, JSON.stringify({ at: Date.now(), list })) } catch { /* quota: skip cache */ }
  return list
}
