// Geometry for the 3D globe. Pure functions (no three.js) so they can be unit-tested.
//
// Scene units: 1 = Earth's mean radius. The frame is Earth-fixed (ECEF), with Y pointing
// to the North Pole, so the land texture never moves and satellites move around it.
// ECEF (x to lon 0, y to lon 90°E, z north) maps to scene (x, z, -y): that matches
// the UV layout of three.js's SphereGeometry for an equirectangular map that starts at 180°W.
import { propagate, gstime, eciToEcf } from 'satellite.js'
import { subsolarPoint } from './terminator.js'

export const EARTH_KM = 6371
const RAD = Math.PI / 180

export function ecfToScene({ x, y, z }) {
  return [x / EARTH_KM, z / EARTH_KM, -y / EARTH_KM]
}

/** Geodetic lat/lon (degrees) + altitude (km) -> scene coordinates (spherical Earth, plenty for a picture). */
export function latLonToScene(lat, lon, altKm = 0) {
  const r = 1 + altKm / EARTH_KM
  const cl = Math.cos(lat * RAD)
  return [r * cl * Math.cos(lon * RAD), r * Math.sin(lat * RAD), -r * cl * Math.sin(lon * RAD)]
}

/** Satellite position in the scene at `date`, or null if SGP4 fails. */
export function satScene(satrec, date, gmst = gstime(date)) {
  const pv = propagate(satrec, date)
  if (!pv || !pv.position || typeof pv.position === 'boolean') return null
  return ecfToScene(eciToEcf(pv.position, gmst))
}

/** Orbital period in minutes (satrec.no is the mean motion in radians per minute). */
export function periodMin(satrec) {
  return (2 * Math.PI) / satrec.no
}

/**
 * One full orbit as a closed ring, drawn as it sits in space right now: positions over one
 * period, all rotated into the Earth-fixed frame of `date` (so the ring does not smear into
 * a spiral as the Earth turns underneath).
 */
export function orbitRing(satrec, date, steps = 180) {
  const gmst = gstime(date)
  const period = periodMin(satrec)
  if (!Number.isFinite(period) || period <= 0 || period > 2000) return []
  const out = []
  for (let i = 0; i <= steps; i++) {
    const t = new Date(date.getTime() + (i / steps) * period * 60000)
    const pv = propagate(satrec, t)
    if (!pv || !pv.position || typeof pv.position === 'boolean') continue
    out.push(ecfToScene(eciToEcf(pv.position, gmst)))
  }
  return out
}

/** The path a pass traces over the Earth (Earth-fixed, so it lines up with the observer). */
export function passArc(satrec, pass, stepSec = 10) {
  const out = []
  for (let ms = pass.riseTime.getTime(); ms <= pass.setTime.getTime() + 1; ms += stepSec * 1000) {
    const p = satScene(satrec, new Date(ms))
    if (p) out.push(p)
  }
  return out
}

/** Unit vector toward the Sun, in scene coordinates. */
export function sunDirection(date) {
  const { lat, lon } = subsolarPoint(date)
  return latLonToScene(lat, lon)
}

/**
 * Positions (and lit/shadow flags) for a whole group, written into reusable typed arrays.
 * A satellite is drawn in shadow when it is inside the cylinder of Earth's shadow, which is
 * accurate enough at a glance and far cheaper than a full eclipse test for thousands of dots.
 */
export function groupPositions(sats, date, positions, lit, ids = []) {
  const gmst = gstime(date)
  const sun = sunDirection(date)
  let n = 0
  for (const sat of sats) {
    const p = satScene(sat.satrec, date, gmst)
    if (!p) continue
    positions[n * 3] = p[0]; positions[n * 3 + 1] = p[1]; positions[n * 3 + 2] = p[2]
    const along = p[0] * sun[0] + p[1] * sun[1] + p[2] * sun[2]
    const off2 = p[0] ** 2 + p[1] ** 2 + p[2] ** 2 - along ** 2
    lit[n] = along > 0 || off2 > 1 ? 1 : 0
    ids[n] = sat.id
    n++
  }
  return n
}
