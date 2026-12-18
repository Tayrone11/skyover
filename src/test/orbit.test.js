import { describe, it, expect } from 'vitest'
import { parseTle } from '../lib/tle.js'
import { predictPasses, satState, toGeodetic, sunElevation, groundTrack } from '../lib/orbit.js'
import { ISS_TLE, EPOCH, YEREVAN } from './fixtures.js'

const [iss] = parseTle(ISS_TLE)
const gd = toGeodetic(YEREVAN)
const passes = predictPasses(iss.satrec, YEREVAN, { start: EPOCH, hours: 48 })

describe('satState', () => {
  it('puts the ISS in a realistic orbit', () => {
    const s = satState(iss.satrec, EPOCH, gd)
    expect(s.altKm).toBeGreaterThan(380)
    expect(s.altKm).toBeLessThan(460)
    expect(s.speedKms).toBeGreaterThan(7.5)
    expect(s.speedKms).toBeLessThan(7.8)
    expect(Math.abs(s.lat)).toBeLessThanOrEqual(52) // inclination limit (geodetic lat runs slightly higher)
    expect(s.az).toBeGreaterThanOrEqual(0)
    expect(s.az).toBeLessThan(360)
  })
})

describe('predictPasses', () => {
  it('finds several ISS passes over Yerevan in 48 h', () => {
    expect(passes.length).toBeGreaterThanOrEqual(3)
    expect(passes.length).toBeLessThanOrEqual(14)
  })

  it('returns ordered, physically sensible passes', () => {
    let prevSet = 0
    for (const p of passes) {
      expect(p.riseTime.getTime()).toBeGreaterThan(prevSet)
      expect(p.riseTime < p.maxTime && p.maxTime < p.setTime).toBe(true)
      expect(p.maxEl).toBeGreaterThanOrEqual(15)
      expect(p.maxEl).toBeLessThanOrEqual(90)
      expect(p.durationSec).toBeGreaterThan(120)
      expect(p.durationSec).toBeLessThan(13 * 60)
      prevSet = p.setTime.getTime()
    }
  })

  it('locates rise and set within a few seconds of the horizon', () => {
    for (const p of passes) {
      const el = (t) => satState(iss.satrec, new Date(t), gd).el
      expect(el(p.riseTime.getTime() - 3000)).toBeLessThan(0)
      expect(el(p.riseTime.getTime() + 3000)).toBeGreaterThan(0)
      expect(el(p.setTime.getTime() - 3000)).toBeGreaterThan(0)
      expect(el(p.setTime.getTime() + 3000)).toBeLessThan(0)
    }
  })

  it('reports a peak that a fine 1-second scan agrees with', () => {
    const p = passes[0]
    let best = -90
    for (let t = p.riseTime.getTime(); t <= p.setTime.getTime(); t += 1000) {
      best = Math.max(best, satState(iss.satrec, new Date(t), gd).el)
    }
    expect(Math.abs(best - p.maxEl)).toBeLessThan(0.5)
  })

  it('only calls a pass visible when the observer is in darkness and the satellite is sunlit', () => {
    for (const p of passes) {
      for (const pt of p.path.filter((x) => x.visible)) {
        expect(pt.sunlit).toBe(true)
        expect(pt.el).toBeGreaterThanOrEqual(15)
        expect(sunElevation(new Date(pt.t), gd)).toBeLessThan(-6)
      }
      expect(p.visible).toBe(p.path.some((x) => x.visible))
    }
  })

  it('never marks a midday pass visible', () => {
    for (const p of passes.filter((x) => sunElevation(x.maxTime, gd) > 0)) expect(p.visible).toBe(false)
  })

  it('respects a custom minimum elevation', () => {
    const low = predictPasses(iss.satrec, YEREVAN, { start: EPOCH, hours: 48, minElevation: 0 })
    expect(low.length).toBeGreaterThanOrEqual(passes.length)
  })
})

describe('groundTrack', () => {
  it('splits at the antimeridian and covers past and future', () => {
    const gt = groundTrack(iss.satrec, EPOCH)
    expect(gt.past.flat().length).toBeGreaterThan(80)
    expect(gt.future.flat().length).toBeGreaterThan(170)
    for (const seg of [...gt.past, ...gt.future]) {
      for (let i = 1; i < seg.length; i++) expect(Math.abs(seg[i][1] - seg[i - 1][1])).toBeLessThan(180)
    }
  })
})

describe('visible part of a pass', () => {
  it('describes only the sunlit, dark-sky portion', () => {
    for (const p of passes.filter((x) => x.visible)) {
      const vis = p.path.filter((x) => x.visible)
      expect(p.visibleStartAz).toBe(vis[0].az)
      expect(p.visibleEndAz).toBe(vis.at(-1).az)
      expect(p.visibleMaxEl).toBe(Math.max(...vis.map((x) => x.el)))
      expect(p.visibleMaxEl).toBeLessThanOrEqual(p.maxEl)
    }
    for (const p of passes.filter((x) => !x.visible)) expect(p.visibleMaxEl).toBeNull()
  })
})

import { scanVisiblePasses, rankPasses } from '../lib/scan.js'

describe('group scan', () => {
  const sats = parseTle(ISS_TLE)
  const entries = sats.map((s) => ({ id: s.id, name: s.name, tle: s.tle }))
  const results = scanVisiblePasses(entries, YEREVAN, { start: EPOCH.getTime(), hours: 24, group: 'stations' })

  it('finds visible passes and uses the same pass ids as the pass list', () => {
    expect(results.length).toBeGreaterThan(0)
    const issIds = predictPasses(sats[0].satrec, YEREVAN, { start: EPOCH, hours: 24 }).filter((p) => p.visible).map((p) => p.id)
    const scanned = results.filter((r) => r.satId === '25544').map((r) => r.passId)
    expect(scanned.sort()).toEqual(issIds.sort())
  })
  it('ranks brighter passes first', () => {
    for (let i = 1; i < results.length; i++) expect(rankPasses(results[i - 1], results[i])).toBeLessThanOrEqual(0)
  })
  it('skips broken element sets instead of failing', () => {
    const bad = [{ id: '1', name: 'BAD', tle: ['1 garbage', '2 garbage'] }, ...entries]
    expect(scanVisiblePasses(bad, YEREVAN, { start: EPOCH.getTime(), hours: 24 }).length).toBe(results.length)
  })
})

import { mergeDocked } from '../lib/scan.js'

describe('docked craft', () => {
  it('folds identical passes of docked modules into one row', () => {
    const base = { start: 1000000, end: 1300000, maxEl: 74, startAz: 270, endAz: 45 }
    const merged = mergeDocked([
      { ...base, name: 'CSS (TIANHE)', magnitude: -3.5 },
      { ...base, name: 'CSS (WENTIAN)', start: base.start + 2000 },
      { ...base, name: 'TIANZHOU-10', maxEl: 73.5 },
      { ...base, name: 'OTHER', start: base.start + 600000 },
    ])
    expect(merged.map((m) => m.name)).toEqual(['CSS (TIANHE)', 'OTHER'])
    expect(merged[0].docked).toEqual(['CSS (WENTIAN)', 'TIANZHOU-10'])
  })
})

describe('pass ranking', () => {
  it('is a consistent order (brightness steps, then height)', () => {
    const mk = (magnitude, maxEl, start = 0) => ({ magnitude, maxEl, start })
    const list = [mk(1.7, 85), mk(1.4, 78), mk(1.9, 86), mk(-3.5, 74), mk(null, 89), mk(1.5, 73)]
    const sorted = [...list].sort(rankPasses)
    expect(sorted.map((p) => p.magnitude)).toEqual([-3.5, 1.7, 1.4, 1.5, 1.9, null]) // 1.4–1.7 share a half-magnitude step, so height decides
  })
})

import { starlinkTrainCandidates, mergeTrains, launchKey, launchLabel } from '../lib/scan.js'

describe('Starlink trains', () => {
  const l1 = (intl) => `1 99999U ${intl.padEnd(8)} 26351.50000000  .00010000  00000+0  10000-3 0  9990`
  const l2 = (ma) => `2 99999  43.0000 100.0000 0001000  90.0000 ${ma.toFixed(4).padStart(8)} 15.80000000    10`
  const sat = (i, intl, ma) => ({ id: String(i), name: `STARLINK-${i}`, tle: [l1(intl), l2(ma)] })
  const at = new Date('2026-12-17T12:00:00Z')
  it('reads launch designators', () => {
    expect(launchKey(l1('26201A'))).toBe('26201')
    expect(launchLabel('26201')).toBe('2026-201')
    expect(launchLabel('98067')).toBe('1998-067')
  })
  it('finds launches still bunched together, not ones spread around the orbit', () => {
    const train = Array.from({ length: 6 }, (_, i) => sat(i, `26201${String.fromCharCode(65 + i)}`, 10 + i * 2))
    const spread = Array.from({ length: 12 }, (_, i) => sat(100 + i, `25050${String.fromCharCode(65 + i)}`, i * 30))
    const few = [sat(200, '26210A', 50), sat(201, '26210B', 51)]
    const out = starlinkTrainCandidates([...train, ...spread, ...few], at)
    expect(out.map((e) => e.id).sort()).toEqual(train.map((e) => e.id).sort())
    expect(out[0].launch).toBe('26201')
  })
  it('folds passes of one launch minutes apart into one train', () => {
    const p = (start, launch) => ({ start, end: start + 300000, launch, docked: [], name: 'x' })
    const merged = mergeTrains([p(0, '26201'), p(120000, '26201'), p(240000, '26201'), p(0, '26202'), p(5 * 3600e3, '26201')])
    expect(merged.map((m) => m.trainCount)).toEqual([3, 1, 1])
    expect(merged[0].end).toBe(540000)
  })
})
