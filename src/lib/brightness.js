import { geodeticToEcf, ecfToEci, gstime, sunPos, jday } from 'satellite.js'

const AU_KM = 149597870.7

/**
 * Standard magnitudes (at 1000 km range, 50% illuminated), the convention used by
 * Heavens-Above / McCants. Lower = brighter. Values are approximate.
 */
const STANDARD_MAG = {
  25544: -1.8, // ISS
  48274: -0.8, // Tiangong (CSS Tianhe core; modules make it ~ -1)
  20580: 2.2, // Hubble
}

/** Standard magnitude for a satellite, or null when we have no honest estimate. */
export function standardMagnitude(sat, group) {
  const id = Number(sat.id)
  if (STANDARD_MAG[id] != null) return { mag: STANDARD_MAG[id], estimated: false }
  if (/^STARLINK/i.test(sat.name)) return { mag: 5.5, estimated: true }
  if (group === 'visual') return { mag: 3.5, estimated: true } // CelesTrak's "brightest" list
  return null
}

/** Lambertian sphere phase function, normalised to 1 at 90° phase. */
function phaseFactor(phase) {
  return Math.max(1e-3, (Math.sin(phase) + (Math.PI - phase) * Math.cos(phase)))
}

const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z })
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z
const len = (a) => Math.sqrt(dot(a, a))

/**
 * Apparent magnitude of a sunlit satellite.
 * satEci: satellite ECI position (km); observerGd: satellite.js geodetic (rad, km).
 */
export function apparentMagnitude(stdMag, satEci, observerGd, date) {
  const gmst = gstime(date)
  const obsEci = ecfToEci(geodeticToEcf(observerGd), gmst)
  const { rsun } = sunPos(jday(date))
  const sunEci = { x: rsun.x * AU_KM, y: rsun.y * AU_KM, z: rsun.z * AU_KM }
  const toSun = sub(sunEci, satEci)
  const toObs = sub(obsEci, satEci)
  const range = len(toObs)
  const phase = Math.acos(Math.min(1, Math.max(-1, dot(toSun, toObs) / (len(toSun) * range))))
  return stdMag + 5 * Math.log10(range / 1000) - 2.5 * Math.log10(phaseFactor(phase))
}

/** Plain-language brightness bucket key (translated in the UI). */
export function brightnessLevel(mag) {
  if (mag <= -2) return 'brilliant'
  if (mag <= 0) return 'veryBright'
  if (mag <= 2) return 'bright'
  if (mag <= 4) return 'faint'
  return 'veryFaint'
}
