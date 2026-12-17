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
