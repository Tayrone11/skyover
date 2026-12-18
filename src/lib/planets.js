import { gstime } from 'satellite.js'

// Low-precision positions of the Moon and the bright planets, after Paul Schlyter's
// "How to compute planetary positions". Good to a fraction of a degree: plenty for
// "Jupiter is the bright dot in the south-east", and about 3 kB instead of a full ephemeris.

const RAD = Math.PI / 180
const sin = (d) => Math.sin(d * RAD)
const cos = (d) => Math.cos(d * RAD)
const rev = (d) => ((d % 360) + 360) % 360

const ELEMENTS = {
  sun: (d) => ({ N: 0, i: 0, w: 282.9404 + 4.70935e-5 * d, a: 1, e: 0.016709 - 1.151e-9 * d, M: 356.047 + 0.9856002585 * d }),
  moon: (d) => ({ N: 125.1228 - 0.0529538083 * d, i: 5.1454, w: 318.0634 + 0.1643573223 * d, a: 60.2666, e: 0.0549, M: 115.3654 + 13.0649929509 * d }),
  mercury: (d) => ({ N: 48.3313 + 3.24587e-5 * d, i: 7.0047 + 5e-8 * d, w: 29.1241 + 1.01444e-5 * d, a: 0.387098, e: 0.205635 + 5.59e-10 * d, M: 168.6562 + 4.0923344368 * d }),
  venus: (d) => ({ N: 76.6799 + 2.4659e-5 * d, i: 3.3946 + 2.75e-8 * d, w: 54.891 + 1.38374e-5 * d, a: 0.72333, e: 0.006773 - 1.302e-9 * d, M: 48.0052 + 1.6021302244 * d }),
  mars: (d) => ({ N: 49.5574 + 2.11081e-5 * d, i: 1.8497 - 1.78e-8 * d, w: 286.5016 + 2.92961e-5 * d, a: 1.523688, e: 0.093405 + 2.516e-9 * d, M: 18.6021 + 0.5240207766 * d }),
  jupiter: (d) => ({ N: 100.4542 + 2.76854e-5 * d, i: 1.303 - 1.557e-7 * d, w: 273.8777 + 1.64505e-5 * d, a: 5.20256, e: 0.048498 + 4.469e-9 * d, M: 19.895 + 0.0830853001 * d }),
  saturn: (d) => ({ N: 113.6634 + 2.3898e-5 * d, i: 2.4886 - 1.081e-7 * d, w: 339.3939 + 2.97661e-5 * d, a: 9.55475, e: 0.055546 - 9.499e-9 * d, M: 316.967 + 0.0334442282 * d }),
}

export const PLANETS = ['mercury', 'venus', 'mars', 'jupiter', 'saturn']

/** Days since 2000 Jan 0.0 UT (Schlyter's epoch). */
const dayNumber = (date) => date.getTime() / 86400000 + 2440587.5 - 2451543.5

/** Position in the orbit plane rotated into ecliptic coordinates (same units as a). */
function orbitXYZ({ N, i, w, a, e, M }) {
  M = rev(M)
  let E = M + (e / RAD) * sin(M) * (1 + e * cos(M))
  for (let k = 0; k < 8; k++) {
    const dE = (E - (e / RAD) * sin(E) - M) / (1 - e * cos(E))
    E -= dE
    if (Math.abs(dE) < 1e-6) break
  }
  const xv = a * (cos(E) - e)
  const yv = a * Math.sqrt(1 - e * e) * sin(E)
  const v = Math.atan2(yv, xv) / RAD
  const r = Math.hypot(xv, yv)
  const vw = v + w
  return {
    x: r * (cos(N) * cos(vw) - sin(N) * sin(vw) * cos(i)),
    y: r * (sin(N) * cos(vw) + cos(N) * sin(vw) * cos(i)),
    z: r * sin(vw) * sin(i),
  }
}

function toLonLatR({ x, y, z }) {
  return { lon: rev(Math.atan2(y, x) / RAD), lat: Math.atan2(z, Math.hypot(x, y)) / RAD, r: Math.hypot(x, y, z) }
}
function fromLonLatR({ lon, lat, r }) {
  return { x: r * cos(lon) * cos(lat), y: r * sin(lon) * cos(lat), z: r * sin(lat) }
}

/** Geocentric ecliptic position (AU; Earth radii for the Moon). */
function geocentricEcliptic(body, d) {
  const sunEl = ELEMENTS.sun(d)
  const sun = orbitXYZ(sunEl)
  if (body === 'sun') return sun
  const el = ELEMENTS[body](d)
  let p = orbitXYZ(el)
  if (body === 'moon') {
    const Ms = rev(sunEl.M), Mm = rev(el.M)
    const Ls = rev(sunEl.M + sunEl.w), Lm = rev(el.M + el.w + el.N)
    const D = Lm - Ls, F = Lm - el.N
    const s = toLonLatR(p)
    s.lon += -1.274 * sin(Mm - 2 * D) + 0.658 * sin(2 * D) - 0.186 * sin(Ms) - 0.059 * sin(2 * Mm - 2 * D)
      - 0.057 * sin(Mm - 2 * D + Ms) + 0.053 * sin(Mm + 2 * D) + 0.046 * sin(2 * D - Ms) + 0.041 * sin(Mm - Ms)
      - 0.035 * sin(D) - 0.031 * sin(Mm + Ms) - 0.015 * sin(2 * F - 2 * D) + 0.011 * sin(Mm - 4 * D)
    s.lat += -0.173 * sin(F - 2 * D) - 0.055 * sin(Mm - F - 2 * D) - 0.046 * sin(Mm + F - 2 * D) + 0.033 * sin(F + 2 * D) + 0.017 * sin(2 * Mm + F)
    s.r += -0.58 * cos(Mm - 2 * D) - 0.46 * cos(2 * D)
    return fromLonLatR(s)
  }
  if (body === 'jupiter' || body === 'saturn') {
    const Mj = rev(ELEMENTS.jupiter(d).M), Msa = rev(ELEMENTS.saturn(d).M)
    const s = toLonLatR(p)
    if (body === 'jupiter') {
      s.lon += -0.332 * sin(2 * Mj - 5 * Msa - 67.6) - 0.056 * sin(2 * Mj - 2 * Msa + 21) + 0.042 * sin(3 * Mj - 5 * Msa + 21)
        - 0.036 * sin(Mj - 2 * Msa) + 0.022 * cos(Mj - Msa) + 0.023 * sin(2 * Mj - 3 * Msa + 52) - 0.016 * sin(Mj - 5 * Msa - 69)
    } else {
      s.lon += 0.812 * sin(2 * Mj - 5 * Msa - 67.6) - 0.229 * cos(2 * Mj - 4 * Msa - 2) + 0.119 * sin(Mj - 2 * Msa - 3)
        + 0.046 * sin(2 * Mj - 6 * Msa - 69) + 0.014 * sin(Mj - 3 * Msa + 32)
      s.lat += -0.02 * cos(2 * Mj - 4 * Msa - 2) + 0.018 * sin(2 * Mj - 6 * Msa - 49)
    }
    p = fromLonLatR(s)
  }
  return { x: p.x + sun.x, y: p.y + sun.y, z: p.z + sun.z }
}

/** Right ascension and declination (degrees) and distance. */
export function equatorial(body, date) {
  const d = dayNumber(date)
  const g = geocentricEcliptic(body, d)
  const ecl = 23.4393 - 3.563e-7 * d
  const x = g.x
  const y = g.y * cos(ecl) - g.z * sin(ecl)
  const z = g.y * sin(ecl) + g.z * cos(ecl)
  return { ra: rev(Math.atan2(y, x) / RAD), dec: Math.atan2(z, Math.hypot(x, y)) / RAD, r: Math.hypot(x, y, z) }
}

/** Azimuth (from north, through east) and elevation in degrees for an observer {lat, lon}. */
export function horizontal(body, date, observer) {
  const { ra, dec, r } = equatorial(body, date)
  const lst = gstime(date) / RAD + observer.lon
  const H = lst - ra
  const lat = observer.lat
  let el = Math.asin(sin(lat) * sin(dec) + cos(lat) * cos(dec) * cos(H)) / RAD
  const az = rev(Math.atan2(-cos(dec) * sin(H), cos(lat) * sin(dec) - sin(lat) * cos(dec) * cos(H)) / RAD)
  // The Moon is close enough that where you stand on Earth shifts it by up to a degree.
  if (body === 'moon') el -= (Math.asin(1 / r) / RAD) * cos(el)
  return { az, el }
}

/** Bodies above the horizon right now, for the sky dome. Planets only once the sky is darkish. */
export function visibleBodies(date, observer, sunEl) {
  const out = []
  const moon = horizontal('moon', date, observer)
  if (moon.el > 0) out.push({ id: 'moon', ...moon })
  if (sunEl < -4) {
    for (const p of PLANETS) {
      const h = horizontal(p, date, observer)
      if (h.el > 2) out.push({ id: p, ...h })
    }
  }
  return out
}
