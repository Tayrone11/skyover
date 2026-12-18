import { describe, it, expect } from 'vitest'
import { makeI18n } from '../i18n/core.js'
import { STRINGS } from '../i18n/strings.js'
import { landmarkBearings } from '../lib/landmarks.js'
import { passToIcs, googleCalendarUrl } from '../lib/calendar.js'
import { brightnessLevel, standardMagnitude } from '../lib/brightness.js'
import { parseTle } from '../lib/tle.js'
import { predictPasses } from '../lib/orbit.js'
import { ISS_TLE, EPOCH, YEREVAN } from './fixtures.js'

const landmarks = landmarkBearings(YEREVAN)
const ararat = landmarks.find((l) => l.name === 'Mount Ararat')

describe('i18n', () => {
  it('has every English key translated in every language, with the same placeholders', () => {
    for (const [lang, dict] of Object.entries(STRINGS)) {
      const missing = Object.keys(STRINGS.en).filter((k) => !(k in dict))
      expect(missing, lang).toEqual([])
      for (const [k, v] of Object.entries(STRINGS.en)) {
        const vars = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join()
        expect(vars(dict[k]), `${lang} ${k}`).toBe(vars(v))
      }
    }
  })

  it('uses plural forms where a language has them', () => {
    expect(makeI18n('ru').elev(30)).toBe('примерно на 3 кулака над горизонтом')
    expect(makeI18n('ru').elev(60)).toBe('примерно на 6 кулаков над горизонтом')
    expect(makeI18n('ja').dir(ararat.bearing, landmarks, true)).toBe('南南西（アララト山の方向）')
  })

  it('builds landmark directions in both languages', () => {
    expect(makeI18n('en').dir(ararat.bearing, landmarks, true)).toBe('SSW, toward Mount Ararat')
    expect(makeI18n('hy').dir(ararat.bearing, landmarks, true)).toBe('հարավ, դեպի Արարատ լեռ')
    expect(makeI18n('hy').dir(ararat.bearing + 8, landmarks, true)).toMatch(/Արարատ լեռից մի փոքր աջ$/)
  })

  it('fills placeholders and formats countdowns', () => {
    const en = makeI18n('en')
    expect(en.t('pass.max', { n: 34 })).toBe('34° max')
    expect(en.countdown(65 * 60000)).toBe('in 1h 05m')
    expect(makeI18n('hy').countdown(5 * 60000)).toBe('5 րոպեից')
    expect(en.duration(45)).toBe('45s')
    expect(makeI18n('hy').day(new Date('2026-12-18T02:34:00Z'), 'Asia/Yerevan')).toBe('Ուրբ, 18 դեկտ.')
  })
})

describe('calendar', () => {
  const ev = { uid: 'x1', title: 'ISS pass; look N', description: 'line', start: new Date('2026-12-18T02:34:00Z'), end: new Date('2026-12-18T02:36:00Z'), location: 'Yerevan, Armenia' }
  it('writes a valid iCalendar event with a reminder', () => {
    const ics = passToIcs(ev)
    expect(ics).toContain('DTSTART:20261218T023400Z')
    expect(ics).toContain('SUMMARY:ISS pass\\; look N')
    expect(ics).toContain('LOCATION:Yerevan\\, Armenia')
    expect(ics).toContain('TRIGGER:-PT10M')
    expect(ics.split('\r\n')[0]).toBe('BEGIN:VCALENDAR')
  })
  it('builds a Google Calendar link', () => {
    expect(googleCalendarUrl(ev)).toContain('dates=20261218T023400Z%2F20261218T023600Z')
  })
})

describe('brightness', () => {
  it('knows the ISS and refuses to guess for unknown satellites', () => {
    expect(standardMagnitude({ id: '25544', name: 'ISS (ZARYA)' }, 'stations').mag).toBe(-1.8)
    expect(standardMagnitude({ id: '99999', name: 'NOAA 19' }, 'weather')).toBeNull()
    expect(standardMagnitude({ id: '99998', name: 'STARLINK-1234' }, 'starlink').estimated).toBe(true)
  })

  it('gives ISS visible passes a bright, plausible magnitude', () => {
    const [iss] = parseTle(ISS_TLE)
    const passes = predictPasses(iss.satrec, YEREVAN, { start: EPOCH, hours: 48, standardMag: -1.8 })
    const visible = passes.filter((p) => p.visible)
    expect(visible.length).toBeGreaterThan(0)
    for (const p of visible) {
      expect(p.magnitude).toBeGreaterThan(-4.5)
      expect(p.magnitude).toBeLessThan(1)
    }
    for (const p of passes.filter((x) => !x.visible)) expect(p.magnitude).toBeNull()
  })

  it('buckets magnitudes into plain words', () => {
    expect(brightnessLevel(-3)).toBe('brilliant')
    expect(brightnessLevel(-1)).toBe('veryBright')
    expect(brightnessLevel(1.5)).toBe('bright')
    expect(brightnessLevel(5)).toBe('veryFaint')
  })
})

import { subsolarPoint, nightPolygon, footprintRadiusM } from '../lib/terminator.js'
describe('day/night and footprint', () => {
  it('puts the Sun over the southern hemisphere in December, near local noon longitude', () => {
    const s = subsolarPoint(new Date('2026-12-21T12:00:00Z'))
    expect(s.lat).toBeLessThan(-23)
    expect(s.lat).toBeGreaterThan(-23.6)
    expect(Math.abs(s.lon)).toBeLessThan(5) // 12:00 UTC: Sun over Greenwich
  })
  it('makes a closed night polygon over the dark pole', () => {
    const ring = nightPolygon(new Date('2026-12-21T12:00:00Z'))
    expect(ring.at(-1)[0]).toBe(90) // north pole is dark in December
  })
  it('gives the ISS a ~2200 km visibility radius at the horizon', () => {
    const km = footprintRadiusM(420, 0) / 1000
    expect(km).toBeGreaterThan(2100)
    expect(km).toBeLessThan(2400)
    expect(footprintRadiusM(420, 15)).toBeLessThan(footprintRadiusM(420, 0))
  })
})

import { tonight, moonPhase } from '../lib/skyEvents.js'
describe('tonight', () => {
  it('finds Yerevan sunset ~17:37 local and darkness after it in December', () => {
    const r = tonight({ lat: 40.1872, lon: 44.5152, elevation: 1000 }, new Date('2026-12-18T10:00:00Z'))
    expect(r.sunset.toISOString().slice(11, 16)).toMatch(/^13:3\d$/)
    expect(r.darkStart > r.sunset).toBe(true)
    expect(r.darkEnd > r.darkStart).toBe(true)
    expect(r.sunrise > r.darkEnd).toBe(true)
  })
  it('reports no dark sky during polar summer', () => {
    const r = tonight({ lat: 69.65, lon: 18.96, elevation: 0 }, new Date('2026-06-21T12:00:00Z')) // Tromsø
    expect(r.darkStart).toBeNull()
    expect(r.isDark).toBe(false)
  })
  it('knows full and new Moon', () => {
    expect(moonPhase(new Date('2000-01-21T04:40:00Z')).name).toBe('full')
    expect(moonPhase(new Date('2000-01-06T18:14:00Z')).illumination).toBeLessThan(0.01)
  })
})

import { buildShareUrl, parseShareParams } from '../lib/share.js'

describe('share links', () => {
  it('round-trips a named place, group and satellite', () => {
    const url = buildShareUrl('https://x.test/skyover/?old=1#h', {
      location: { name: 'Paris, France', lat: 48.8566, lon: 2.3522, elevation: 35 }, group: 'visual', satId: '20580',
    })
    expect(url).toBe('https://x.test/skyover/?lat=48.86&lon=2.35&alt=40&place=Paris%2C+France&g=visual&sat=20580')
    const p = parseShareParams(new URL(url).search)
    expect(p.location).toEqual({ name: 'Paris, France', lat: 48.86, lon: 2.35, elevation: 40 })
    expect(p.group).toBe('visual')
    expect(p.satId).toBe('20580')
  })
  it('never names or pinpoints "My location"', () => {
    const url = buildShareUrl('https://x.test/', { location: { name: 'My location', nameKey: 'loc.mine', lat: 40.123456, lon: 44.987654, elevation: 0 } })
    expect(url).not.toContain('place=')
    expect(url).toContain('lat=40.12&lon=44.99')
  })
  it('ignores bad input', () => {
    expect(parseShareParams('?lat=999&lon=10&g=nope&sat=abc')).toEqual({})
    expect(parseShareParams('?lat=10')).toEqual({})
    expect(parseShareParams('')).toEqual({})
  })
})

import * as Astronomy from 'astronomy-engine'
import { horizontal, PLANETS } from '../lib/planets.js'

describe('Moon and planet positions', () => {
  // Reference: astronomy-engine (full VSOP87/ELP ephemeris), used only in tests.
  const obs = { lat: 40.1872, lon: 44.5152 }
  const ref = new Astronomy.Observer(obs.lat, obs.lon, 1000)
  const dates = ['2026-12-17T18:00:00Z', '2027-03-01T02:00:00Z', '2027-08-15T20:30:00Z', '2028-01-10T15:00:00Z'].map((s) => new Date(s))
  const sep = (a, b) => {
    const r = Math.PI / 180
    const c = Math.sin(a.el * r) * Math.sin(b.el * r) + Math.cos(a.el * r) * Math.cos(b.el * r) * Math.cos((a.az - b.az) * r)
    return Math.acos(Math.min(1, c)) / r
  }
  for (const body of ['moon', ...PLANETS]) {
    it(`${body} is within half a degree of a full ephemeris`, () => {
      for (const date of dates) {
        const eq = Astronomy.Equator(body[0].toUpperCase() + body.slice(1), date, ref, true, true)
        const hor = Astronomy.Horizon(date, ref, eq.ra, eq.dec)
        const mine = horizontal(body, date, obs)
        expect(sep(mine, { az: hor.azimuth, el: hor.altitude })).toBeLessThan(0.5)
      }
    })
  }
})

import { cameraDirection, compassAlpha, guidance } from '../lib/pointer.js'

describe('phone pointer', () => {
  const close = (a, b) => expect(Math.abs(a - b)).toBeLessThan(0.01)
  it('upright phone facing north looks at the horizon, north', () => {
    const d = cameraDirection(0, 90, 0)
    close(d.el, 0); close(Math.min(d.az, 360 - d.az), 0)
  })
  it('tilting up raises the view; turning to the east follows alpha = 270', () => {
    const d = cameraDirection(270, 120, 0)
    close(d.el, 30); close(d.az, 90)
  })
  it('flat phone looks at the ground', () => close(cameraDirection(123, 0, 0).el, -90))
  it('reads iOS and Android compass angles', () => {
    expect(compassAlpha({ webkitCompassHeading: 90 })).toBe(270)
    expect(compassAlpha({ absolute: true, alpha: 10 })).toBe(10)
    expect(compassAlpha({ absolute: false, alpha: 10 })).toBeNull()
  })
  it('gives signed turn and raise, wrapping through north', () => {
    const g = guidance({ az: 350, el: 10 }, { az: 20, el: 40 })
    close(g.turn, 30); close(g.raise, 30)
    expect(g.onTarget).toBe(false)
    expect(guidance({ az: 100, el: 45 }, { az: 103, el: 47 }).onTarget).toBe(true)
  })
})
