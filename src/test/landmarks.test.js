import { describe, it, expect } from 'vitest'
import { cityFor, landmarkBearings, describeAzimuth, describeElevation, describeDirection } from '../lib/landmarks.js'
import { bearingDistance, compass } from '../lib/format.js'
import { YEREVAN } from './fixtures.js'

const landmarks = landmarkBearings(YEREVAN)
const ararat = landmarks.find((l) => l.name === 'Mount Ararat')

describe('landmarks', () => {
  it('activates Yerevan near the city and nothing far away', () => {
    expect(cityFor(YEREVAN)?.id).toBe('yerevan')
    expect(cityFor({ lat: 48.85, lon: 2.35 })).toBeNull()
  })

  it('puts Mount Ararat to the south-southwest, about 57 km away', () => {
    expect(ararat.bearing).toBeGreaterThan(195)
    expect(ararat.bearing).toBeLessThan(203)
    expect(ararat.distanceKm).toBeGreaterThan(50)
    expect(ararat.distanceKm).toBeLessThan(65)
  })

  it('drops landmarks too close for a meaningful bearing', () => {
    expect(landmarks.find((l) => l.name === 'Opera House')).toBeUndefined()
  })

  it('describes azimuths relative to the nearest landmark', () => {
    expect(describeAzimuth(ararat.bearing, landmarks).text).toBe('toward Mount Ararat')
    const aragats = landmarks.find((l) => l.name === 'Mount Aragats')
    expect(describeAzimuth(aragats.bearing - 8, landmarks).text).toBe('just left of Mount Aragats')
    expect(describeAzimuth(aragats.bearing + 8, landmarks).text).toBe('just right of Mount Aragats')
    expect(describeAzimuth(aragats.bearing + 90, landmarks, 5)).toBeNull()
  })

  it('falls back to compass degrees when Landmark Mode is off', () => {
    expect(describeDirection(145, landmarks, false)).toBe('145° SE')
  })

  it('turns elevation into fists', () => {
    expect(describeElevation(30)).toBe('about 3 fists above the horizon')
    expect(describeElevation(10)).toBe('about 1 fist above the horizon')
    expect(describeElevation(85)).toBe('almost straight overhead')
  })
})

describe('geo helpers', () => {
  it('computes bearings and compass points', () => {
    expect(Math.round(bearingDistance({ lat: 0, lon: 0 }, { lat: 1, lon: 0 }).bearing)).toBe(0)
    expect(Math.round(bearingDistance({ lat: 0, lon: 0 }, { lat: 0, lon: 1 }).bearing)).toBe(90)
    expect(compass(359)).toBe('N')
    expect(compass(145)).toBe('SE')
  })
})

import landmarkConfig from '../config/landmarks.json'

describe('hand-picked Yerevan landmarks match Wikidata', () => {
  // Reference coordinates (P625) fetched from Wikidata on 2026-12-18.
  const WIKIDATA = {
    'Mount Ararat': [39.701944, 44.298333],
    'Cascade Complex': [40.191375, 44.515522],
    'Mother Armenia Monument': [40.19525, 44.524817],
    'Yerevan TV Tower': [40.171289, 44.536158],
    'Republic Square': [40.177525, 44.512572],
    'Karen Demirchyan Complex': [40.188056, 44.483333],
    'Erebuni Fortress': [40.140647, 44.537949],
    'Zvartnots Airport': [40.147222, 44.395833],
    'Garni Temple': [40.11258, 44.7301],
  }
  const yerevan = landmarkConfig.cities.find((c) => c.id === 'yerevan')
  for (const [name, [lat, lon]] of Object.entries(WIKIDATA)) {
    it(`${name} is within 100 m of Wikidata`, () => {
      const lm = yerevan.landmarks.find((l) => l.name === name)
      expect(lm).toBeTruthy()
      const r = Math.PI / 180
      const km = 6371 * Math.hypot((lm.lon - lon) * r * Math.cos(lat * r), (lm.lat - lat) * r)
      expect(km).toBeLessThan(0.1)
    })
  }
  it('Mount Aragats uses its highest (north) summit', () => {
    const lm = yerevan.landmarks.find((l) => l.name === 'Mount Aragats')
    expect(lm.lat).toBeGreaterThan(40.525) // Wikidata's point is the massif centre, ~1.2 km south
  })
})

describe('curated list from the edge of town', () => {
  it('never gives two references in almost the same direction', () => {
    for (const spot of [{ lat: 40.14, lon: 44.43 }, { lat: 40.23, lon: 44.56 }, YEREVAN]) {
      const lms = landmarkBearings(spot)
      for (const a of lms) for (const b of lms) {
        if (a === b) continue
        expect(Math.abs(((a.bearing - b.bearing + 540) % 360) - 180)).toBeGreaterThanOrEqual(5)
      }
    }
  })
  it('hands over to worldwide landmarks outside the city (e.g. Ashtarak)', () => {
    expect(cityFor({ lat: 40.3, lon: 44.36 })).toBeNull()
    expect(cityFor(YEREVAN)?.id).toBe('yerevan')
  })
})

import { parseCoord, parseCoordPair } from '../lib/format.js'

describe('typed coordinates', () => {
  it('accepts decimal points and decimal commas', () => {
    expect(parseCoord('40.1872')).toBeCloseTo(40.1872)
    expect(parseCoord('40,1872')).toBeCloseTo(40.1872)
    expect(parseCoord(' -3,5 ')).toBeCloseTo(-3.5)
    expect(parseCoord('44.5°')).toBeCloseTo(44.5)
    expect(parseCoord('40.1.2')).toBeNaN()
    expect(parseCoord('abc')).toBeNaN()
  })
  it('splits a pasted pair', () => {
    expect(parseCoordPair('40.1872, 44.5152')).toEqual([40.1872, 44.5152])
    expect(parseCoordPair('40,1872 44,5152')).toEqual([40.1872, 44.5152])
    expect(parseCoordPair('48.86;2.35')).toEqual([48.86, 2.35])
    expect(parseCoordPair('40.18')).toBeNull()
    expect(parseCoordPair('40,1872')).toBeNull() // a decimal comma, not a pair
    expect(parseCoordPair('40.1872,44.5152')).toEqual([40.1872, 44.5152])
  })
})
