import { describe, it, expect } from 'vitest'
import { parseTle } from '../lib/tle.js'
import { satState, toGeodetic } from '../lib/orbit.js'
import { latLonToScene, satScene, orbitRing, sunDirection, groupPositions, periodMin, EARTH_KM } from '../lib/globe.js'
import { subsolarPoint } from '../lib/terminator.js'
import { ISS_TLE, EPOCH, YEREVAN } from './fixtures.js'

const [iss] = parseTle(ISS_TLE)
const len = (v) => Math.hypot(...v)
const DEG = 180 / Math.PI

describe('3D globe geometry', () => {
  it('puts places where the texture shows them (north up, 180°W at the seam)', () => {
    expect(latLonToScene(90, 0)[1]).toBeCloseTo(1)
    const [x, , z] = latLonToScene(0, 90)
    expect(x).toBeCloseTo(0)
    expect(z).toBeCloseTo(-1) // three.js SphereGeometry: u = 0.75 sits at -Z
    expect(latLonToScene(0, -180)[0]).toBeCloseTo(-1)
  })

  it('places the ISS above its ground point at its altitude', () => {
    const s = satState(iss.satrec, EPOCH, toGeodetic(YEREVAN))
    const p = satScene(iss.satrec, EPOCH)
    expect((len(p) - 1) * EARTH_KM).toBeGreaterThan(380)
    expect((len(p) - 1) * EARTH_KM).toBeLessThan(450)
    expect(Math.asin(p[1] / len(p)) * DEG).toBeCloseTo(s.lat, 0) // geocentric vs geodetic: within ~0.2°
    expect(Math.atan2(-p[2], p[0]) * DEG).toBeCloseTo(s.lon, 1)
  })

  it('draws one closed orbit ring and points at the Sun', () => {
    expect(periodMin(iss.satrec)).toBeGreaterThan(90)
    expect(periodMin(iss.satrec)).toBeLessThan(95)
    const ring = orbitRing(iss.satrec, EPOCH, 120)
    expect(ring).toHaveLength(121)
    const gap = Math.hypot(...ring[0].map((v, i) => v - ring.at(-1)[i]))
    expect(gap).toBeLessThan(0.02) // back where it started
    const sun = sunDirection(EPOCH)
    const sp = subsolarPoint(EPOCH)
    expect(len(sun)).toBeCloseTo(1)
    expect(Math.asin(sun[1]) * DEG).toBeCloseTo(sp.lat, 3)
  })

  it('marks satellites in Earth’s shadow', () => {
    const pos = new Float32Array(3 * 200)
    const lit = new Uint8Array(200)
    const ids = []
    let sawLit = false
    let sawShadow = false
    for (let m = 0; m < 92; m += 2) {
      const n = groupPositions([iss], new Date(EPOCH.getTime() + m * 60000), pos, lit, ids)
      expect(n).toBe(1)
      expect(ids[0]).toBe(iss.id)
      if (lit[0]) sawLit = true
      else sawShadow = true
    }
    expect(sawLit && sawShadow).toBe(true)
  })
})
