import {
  propagate, gstime, eciToGeodetic, eciToEcf, ecfToLookAngles,
  degreesLat, degreesLong, degreesToRadians, radiansToDegrees,
  sunPos, jday, shadowFraction,
} from 'satellite.js'
import { apparentMagnitude } from './brightness.js'

const AU_KM = 149597870.7
const MIN = 60 * 1000

/** Observer {lat, lon, elevation (m)} -> satellite.js geodetic (radians, km). */
export function toGeodetic(obs) {
  return {
    latitude: degreesToRadians(obs.lat),
    longitude: degreesToRadians(obs.lon),
    height: (obs.elevation ?? 0) / 1000,
  }
}

/** Full state of a satellite at `date`, or null if SGP4 fails (decayed/bad TLE). */
export function satState(satrec, date, observerGd) {
  const pv = propagate(satrec, date)
  if (!pv || !pv.position || typeof pv.position === 'boolean') return null
  const gmst = gstime(date)
  const geo = eciToGeodetic(pv.position, gmst)
  const out = {
    lat: degreesLat(geo.latitude),
    lon: degreesLong(geo.longitude),
    altKm: geo.height,
    speedKms: Math.hypot(pv.velocity.x, pv.velocity.y, pv.velocity.z),
    eci: pv.position,
  }
  if (observerGd) {
    const look = ecfToLookAngles(observerGd, eciToEcf(pv.position, gmst))
    out.az = (radiansToDegrees(look.azimuth) + 360) % 360
    out.el = radiansToDegrees(look.elevation)
    out.rangeKm = look.rangeSat
  }
  return out
}

/** Lightweight sub-point only (used for drawing whole groups). */
export function subPoint(satrec, date, gmst = gstime(date)) {
  const pv = propagate(satrec, date)
  if (!pv || !pv.position || typeof pv.position === 'boolean') return null
  const geo = eciToGeodetic(pv.position, gmst)
  return [degreesLat(geo.latitude), degreesLong(geo.longitude)]
}

function sunEciKm(date) {
  const { rsun } = sunPos(jday(date))
  return { x: rsun.x * AU_KM, y: rsun.y * AU_KM, z: rsun.z * AU_KM }
}

/** Sun elevation (degrees) as seen by the observer. */
export function sunElevation(date, observerGd) {
  const gmst = gstime(date)
  const look = ecfToLookAngles(observerGd, eciToEcf(sunEciKm(date), gmst))
  return radiansToDegrees(look.elevation)
}

/** True when the satellite is (mostly) in sunlight. */
export function isSunlit(satEci, date) {
  const { rsun } = sunPos(jday(date))
  return shadowFraction(rsun, satEci) < 0.5
}

/**
 * Ground track split into segments at the antimeridian so Leaflet doesn't draw
 * lines across the whole map. Returns { past: [[lat,lon]...][], future: [...][] }.
 */
export function groundTrack(satrec, now = new Date(), pastMin = 45, futureMin = 90, stepSec = 30) {
  const build = (fromMs, toMs) => {
    const segments = []
    let seg = []
    let prevLon = null
    for (let t = fromMs; t <= toMs; t += stepSec * 1000) {
      const p = subPoint(satrec, new Date(t))
      if (!p) continue
      if (prevLon !== null && Math.abs(p[1] - prevLon) > 180) {
        if (seg.length > 1) segments.push(seg)
        seg = []
      }
      seg.push(p)
      prevLon = p[1]
    }
    if (seg.length > 1) segments.push(seg)
    return segments
  }
  const n = now.getTime()
  return { past: build(n - pastMin * MIN, n), future: build(n, n + futureMin * MIN) }
}

function elevationAt(satrec, ms, observerGd) {
  const s = satState(satrec, new Date(ms), observerGd)
  return s ? s.el : -90
}

/** Bisect the horizon crossing between lo (below/above) and hi to ~1 s. */
function refineCrossing(satrec, observerGd, lo, hi, rising) {
  while (hi - lo > 1000) {
    const mid = (lo + hi) / 2
    const above = elevationAt(satrec, mid, observerGd) > 0
    if (above === rising) hi = mid
    else lo = mid
  }
  return Math.round((lo + hi) / 2)
}

/**
 * Predict passes of one satellite over the observer.
 *
 * Every pass whose peak elevation exceeds `minElevation` is returned. Each one
 * carries `visible` (some point above `minElevation` has the observer in
 * darkness, sun below -6°, while the satellite is sunlit) plus the visible window.
 */
export function predictPasses(satrec, observer, {
  start = new Date(),
  hours = 48,
  minElevation = 15,
  stepSec = 30,
  darkSunElevation = -6,
  standardMag = null,
} = {}) {
  const gd = toGeodetic(observer)
  const t0 = start.getTime()
  const t1 = t0 + hours * 3600 * 1000
  const step = stepSec * 1000
  const passes = []

  let prevT = t0
  let prevUp = elevationAt(satrec, t0, gd) > 0
  // If a pass is in progress at the start time, walk back to find its rise.
  let riseMs = null
  if (prevUp) {
    let back = t0
    const limit = t0 - 30 * MIN
    while (back > limit && elevationAt(satrec, back, gd) > 0) back -= step
    riseMs = refineCrossing(satrec, gd, back, back + step, true)
  }

  for (let t = t0 + step; t <= t1 + 30 * MIN; t += step) {
    const up = elevationAt(satrec, t, gd) > 0
    if (up && !prevUp) {
      if (t > t1) break
      riseMs = refineCrossing(satrec, gd, prevT, t, true)
    } else if (!up && prevUp && riseMs !== null) {
      const setMs = refineCrossing(satrec, gd, prevT, t, false)
      const pass = describePass(satrec, gd, riseMs, setMs, minElevation, darkSunElevation, standardMag)
      if (pass && pass.maxEl >= minElevation) passes.push(pass)
      riseMs = null
    }
    prevUp = up
    prevT = t
  }
  return passes
}

function describePass(satrec, gd, riseMs, setMs, minElevation, darkSunElevation, standardMag) {
  const n = Math.max(12, Math.min(180, Math.round((setMs - riseMs) / 5000)))
  const dt = (setMs - riseMs) / n
  const path = []
  let max = null
  let visStart = null
  let visEnd = null
  for (let i = 0; i <= n; i++) {
    const ms = riseMs + i * dt
    const date = new Date(ms)
    const s = satState(satrec, date, gd)
    if (!s) return null
    const sunlit = isSunlit(s.eci, date)
    const dark = sunElevation(date, gd) < darkSunElevation
    const visible = sunlit && dark && s.el >= minElevation
    if (visible) {
      if (visStart === null) visStart = ms
      visEnd = ms
    }
    path.push({ t: ms, az: s.az, el: s.el, sunlit, visible, eci: visible && standardMag != null ? s.eci : undefined })
    if (!max || s.el > max.el) max = { t: ms, az: s.az, el: s.el, rangeKm: s.rangeKm, altKm: s.altKm }
  }
  const rise = path[0]
  const set = path[path.length - 1]
  // The part of the pass you can actually see (sunlit, dark sky, above minElevation).
  const vis = path.filter((p) => p.visible)
  const visPeak = vis.reduce((a, b) => (b.el > a.el ? b : a), vis[0] ?? null)
  // Brightest moment of the visible part (usually near the peak, but phase angle matters).
  let magnitude = null
  if (standardMag != null) {
    for (const p of vis) {
      const m = apparentMagnitude(standardMag, p.eci, gd, new Date(p.t))
      if (magnitude === null || m < magnitude) magnitude = m
    }
  }
  for (const p of path) delete p.eci
  return {
    id: `${satrec.satnum}-${riseMs}`,
    riseTime: new Date(riseMs),
    setTime: new Date(setMs),
    maxTime: new Date(max.t),
    riseAz: rise.az,
    setAz: set.az,
    maxAz: max.az,
    maxEl: max.el,
    maxRangeKm: max.rangeKm,
    durationSec: Math.round((setMs - riseMs) / 1000),
    visible: visStart !== null,
    visibleStart: visStart !== null ? new Date(visStart) : null,
    visibleEnd: visEnd !== null ? new Date(visEnd) : null,
    visibleStartAz: vis[0]?.az ?? null,
    visibleEndAz: vis.at(-1)?.az ?? null,
    visibleMaxEl: visPeak?.el ?? null,
    visibleMaxAz: visPeak?.az ?? null,
    visibleMaxTime: visPeak ? new Date(visPeak.t) : null,
    magnitude,
    path,
  }
}
