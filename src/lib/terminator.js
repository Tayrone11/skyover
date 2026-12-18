import { sunPos, jday, gstime } from 'satellite.js'

const DEG = 180 / Math.PI

/** Sub-solar point (where the Sun is straight overhead), in degrees. */
export function subsolarPoint(date) {
  const { rtasc, decl } = sunPos(jday(date))
  let lon = (rtasc - gstime(date)) * DEG
  lon = ((lon + 540) % 360) - 180
  return { lat: decl * DEG, lon }
}

/**
 * Polygon (Leaflet [lat, lon] ring) covering the night side of the Earth.
 * For each longitude, the terminator latitude is where the Sun sits exactly on the horizon.
 */
export function nightPolygon(date, step = 2) {
  const { lat: sLat, lon: sLon } = subsolarPoint(date)
  const tanDecl = Math.tan(sLat / DEG) || 1e-6
  const ring = []
  for (let lon = -180; lon <= 180; lon += step) {
    const lat = Math.atan(-Math.cos((lon - sLon) / DEG) / tanDecl) * DEG
    ring.push([lat, lon])
  }
  // Close the polygon over the pole that is in darkness.
  const darkPole = sLat > 0 ? -90 : 90
  ring.push([darkPole, 180], [darkPole, -180])
  return ring
}

/** Ground radius (m) of the area that sees the satellite at least `minEl` degrees above the horizon. */
export function footprintRadiusM(altKm, minEl = 0) {
  const R = 6371
  const e = minEl / DEG
  const lambda = Math.acos((R / (R + altKm)) * Math.cos(e)) - e
  return Math.max(0, lambda * R * 1000)
}
