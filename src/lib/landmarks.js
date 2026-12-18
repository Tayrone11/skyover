import config from '../config/landmarks.json'
import { bearingDistance, compass } from './format.js'

const angleDiff = (a, b) => ((a - b + 540) % 360) - 180 // signed, -180..180

/** City whose landmark set applies to this observer, or null. */
export function cityFor(observer) {
  let best = null
  for (const city of config.cities) {
    const { distanceKm } = bearingDistance(observer, city.center)
    if (distanceKm <= city.radiusKm && (!best || distanceKm < best.distanceKm)) best = { city, distanceKm }
  }
  return best?.city ?? null
}

/** Landmarks of the city with live bearing/distance from the observer. */
export function landmarkBearings(observer, city = cityFor(observer), minSeparationDeg = 5) {
  if (!city) return []
  const min = city.minDistanceKm ?? 0.3
  // Landmarks are listed in order of priority; skip ones that would sit in almost the same
  // direction as one already chosen (from the edge of town, five sights can line up).
  const chosen = []
  for (const lm of city.landmarks) {
    const g = { ...lm, ...bearingDistance(observer, lm) }
    if (g.distanceKm < min) continue
    if (chosen.some((c) => Math.abs(angleDiff(c.bearing, g.bearing)) < minSeparationDeg)) continue
    chosen.push(g)
  }
  return chosen
}


/**
 * Translate an azimuth into a landmark phrase, e.g.
 * "just right of Mount Ararat". Returns null if nothing is within `maxOffset`.
 */
export function describeAzimuth(az, landmarks, maxOffset = 25) {
  let best = null
  for (const lm of landmarks) {
    const d = angleDiff(az, lm.bearing)
    if (Math.abs(d) <= maxOffset && (!best || Math.abs(d) < Math.abs(best.d))) best = { lm, d }
  }
  if (!best) return null
  const off = Math.abs(best.d)
  const side = best.d > 0 ? 'right' : 'left'
  let text
  if (off < 4) text = `toward ${best.lm.name}`
  else if (off < 12) text = `just ${side} of ${best.lm.name}`
  else text = `${Math.round(off)}° ${side} of ${best.lm.name}`
  return { text, landmark: best.lm, offset: best.d }
}

/** "About 3 fists above the horizon" — an outstretched fist covers ~10°. */
export function describeElevation(el) {
  if (el >= 80) return 'almost straight overhead'
  if (el < 5) return 'right on the horizon'
  const fists = Math.round(el / 10)
  return `about ${fists} fist${fists === 1 ? '' : 's'} above the horizon`
}

export function describeDirection(az, landmarks, landmarkMode) {
  const lm = landmarkMode ? describeAzimuth(az, landmarks) : null
  return lm ? `${compass(az)}, ${lm.text}` : `${Math.round(az)}° ${compass(az)}`
}

export const landmarkConfig = config
