import { describe, it, expect } from 'vitest'
import { parseTle } from '../lib/tle.js'
import { predictPasses, toGeodetic } from '../lib/orbit.js'
import { upNow, UP_NOW_LIMIT } from '../lib/upNow.js'
import { ISS_TLE, EPOCH, YEREVAN } from './fixtures.js'

const sats = parseTle(ISS_TLE)
const gd = toGeodetic(YEREVAN)
const pass = predictPasses(sats[0].satrec, YEREVAN, { start: EPOCH, hours: 72 }).find((p) => p.visible)

describe('up right now', () => {
  it('lists the ISS while it crosses a dark sky, with a direction and brightness', () => {
    const { dark, list } = upNow(sats, gd, pass.visibleMaxTime, 'stations')
    expect(dark).toBe(true)
    expect(list[0].id).toBe(sats[0].id)
    expect(list[0].el).toBeGreaterThan(10)
    expect(list[0].magnitude).toBeLessThan(0)
  })

  it('is empty in daylight and when nothing is up', () => {
    const noon = new Date('2026-12-17T08:30:00Z') // 12:30 in Yerevan
    expect(upNow(sats, gd, noon, 'stations')).toEqual({ dark: false, list: [] })
    const later = new Date(pass.visibleEnd.getTime() + 20 * 60000)
    const after = upNow(sats, gd, later, 'stations')
    if (after.dark) expect(after.list).toEqual([])
  })

  it('shows docked craft once, and skips huge groups', () => {
    const twin = { ...sats[0], id: 'twin', name: 'SOYUZ' }
    const { list } = upNow([sats[0], twin], gd, pass.visibleMaxTime, 'stations')
    expect(list).toHaveLength(1)
    expect(list[0].docked).toBe(1)
    const many = Array.from({ length: UP_NOW_LIMIT + 1 }, () => sats[0])
    expect(upNow(many, gd, pass.visibleMaxTime, 'starlink').list).toEqual([])
  })
})
