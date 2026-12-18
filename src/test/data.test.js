import { describe, it, expect, beforeEach, vi } from 'vitest'
import { parseTle, loadGroup } from '../lib/tle.js'
import { skyScore, conditionsAt } from '../lib/weather.js'
import { pickBestPass } from '../lib/bestPass.js'
import { ISS_TLE, memoryStorage } from './fixtures.js'


describe('parseTle', () => {
  it('parses valid sets and skips junk', () => {
    const sats = parseTle(`garbage line\n${ISS_TLE}\nBROKEN\n1 nope\n`)
    expect(sats.map((s) => s.id)).toEqual(['25544', '48274'])
  })
})

describe('loadGroup', () => {
  beforeEach(() => { globalThis.localStorage = memoryStorage() })

  it('fetches once, then serves the 6-hour cache', async () => {
    const fetchMock = vi.fn(async () => new Response(ISS_TLE))
    globalThis.fetch = fetchMock
    const a = await loadGroup('stations')
    const b = await loadGroup('stations')
    expect(a.sats).toHaveLength(2)
    expect(b.source).toBe('cache')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('falls through sources when one is rate-limited', async () => {
    let n = 0
    globalThis.fetch = vi.fn(async () => (n++ === 0 ? new Response('rate limited', { status: 403 }) : new Response(ISS_TLE)))
    const r = await loadGroup('visual')
    expect(r.sats).toHaveLength(2)
    expect(n).toBe(2)
  })

  it('rejects CelesTrak text error pages', async () => {
    globalThis.fetch = vi.fn(async () => new Response('GROUP not found'))
    await expect(loadGroup('weather')).rejects.toThrow(/Could not load/)
  })

  it('serves a stale cache with a warning when every source fails', async () => {
    localStorage.setItem('skyover:tle:stations', JSON.stringify({ text: ISS_TLE, fetchedAt: Date.now() - 7 * 3600e3 }))
    globalThis.fetch = vi.fn(async () => { throw new TypeError('Failed to fetch') })
    const r = await loadGroup('stations')
    expect(r.stale).toBe(true)
    expect(r.warning).toBe('tle.stale')
    expect(r.sats).toHaveLength(2)
  })
})

describe('sky score', () => {
  it('grades cloud cover', () => {
    expect(skyScore({ total: 5, low: 0, mid: 0, high: 10, visibilityM: 30000 }).level).toBe('clear')
    expect(skyScore({ total: 50, low: 40, mid: 10, high: 0, visibilityM: 30000 }).level).toBe('partly')
    expect(skyScore({ total: 95, low: 90, mid: 80, high: 50, visibilityM: 30000 }).level).toBe('obscured')
    expect(skyScore({ total: 10, low: 0, mid: 0, high: 30, visibilityM: 2000 }).level).toBe('partly') // haze
    expect(skyScore(null).level).toBe('unknown')
  })

  it('only matches forecast hours close to the pass', () => {
    const data = { hours: [{ time: 0, total: 10 }] }
    expect(conditionsAt(data, new Date(30 * 60e3))).not.toBeNull()
    expect(conditionsAt(data, new Date(3 * 3600e3))).toBeNull()
  })
})

describe('pickBestPass', () => {
  const now = new Date('2026-12-17T12:00:00Z')
  const mk = (id, h, maxEl) => {
    const t = now.getTime() + h * 3600e3
    return { id, visible: true, riseTime: new Date(t), visibleStart: new Date(t), visibleEnd: new Date(t + 300e3), maxTime: new Date(t + 150e3), maxEl }
  }
  const forecast = (cloudy) => ({ status: 'ready', data: { hours: [2, 5].map((h) => ({ time: now.getTime() + h * 3600e3, total: cloudy[h], low: cloudy[h], mid: 0, high: 0, visibilityM: 30000 })) } })

  it('prefers a clear sky over a higher pass under cloud', () => {
    const passes = [mk('cloudy-high', 2, 80), mk('clear-low', 5, 30)]
    expect(pickBestPass(passes, forecast({ 2: 95, 5: 5 }), now).id).toBe('clear-low')
  })

  it('ignores passes that are not visible', () => {
    expect(pickBestPass([{ ...mk('x', 1, 60), visible: false }], null, now)).toBeNull()
  })
})

import { parseSearchGroup, searchGroupFor, isKnownGroup } from '../lib/tle.js'

describe('satellite search groups', () => {
  it('turns typed text into a search', () => {
    expect(searchGroupFor('25544')).toBe('cat:25544')
    expect(searchGroupFor(' #020580 ')).toBe('cat:20580')
    expect(searchGroupFor('Hubble')).toBe('cat:20580')
    expect(searchGroupFor('noaa 19')).toBe('name:noaa 19')
    expect(searchGroupFor('x')).toBeNull()
  })
  it('validates search ids', () => {
    expect(parseSearchGroup('cat:20580')).toEqual({ kind: 'cat', value: '20580' })
    expect(parseSearchGroup('name:NOAA 19')).toEqual({ kind: 'name', value: 'NOAA 19' })
    expect(parseSearchGroup('cat:abc')).toBeNull()
    expect(parseSearchGroup('stations')).toBeNull()
    expect(isKnownGroup('stations')).toBe(true)
    expect(isKnownGroup('name:hubble')).toBe(true)
    expect(isKnownGroup('bogus')).toBe(false)
  })
})

describe('loadGroup searches', () => {
  beforeEach(() => { globalThis.localStorage = memoryStorage() })
  it('asks CelesTrak by catalog number and name', async () => {
    const urls = []
    globalThis.fetch = vi.fn(async (u) => { urls.push(u); return new Response(ISS_TLE) })
    await loadGroup('cat:25544')
    await loadGroup('name:iss zarya')
    expect(urls[0]).toContain('gp.php?CATNR=25544&FORMAT=tle')
    expect(urls[1]).toContain('gp.php?NAME=iss%20zarya&FORMAT=tle')
  })
  it('reports "not found" instead of a network error', async () => {
    globalThis.fetch = vi.fn(async () => new Response('No GP data found', { status: 404 }))
    await expect(loadGroup('cat:99999')).rejects.toMatchObject({ code: 'tle.notFound' })
    expect(globalThis.fetch).toHaveBeenCalledTimes(1) // no pointless retry through the proxy
  })
})

describe('Starlink sources', () => {
  beforeEach(() => { globalThis.localStorage = memoryStorage() })
  it('falls back to the supplemental feed when CelesTrak rate-limits the group', async () => {
    const urls = []
    globalThis.fetch = vi.fn(async (u) => {
      urls.push(u)
      return u.includes('sup-gp.php') ? new Response(ISS_TLE) : new Response('blocked', { status: 403 })
    })
    const r = await loadGroup('starlink')
    expect(r.source).toBe('CelesTrak SupGP')
    expect(urls.some((u) => u.includes('GROUP=starlink'))).toBe(true)
  })
})

describe('rate limits', () => {
  beforeEach(() => { globalThis.localStorage = memoryStorage() })
  it('explains a CelesTrak download limit instead of a generic failure', async () => {
    globalThis.fetch = vi.fn(async (u) => (u.includes('allorigins') ? new Response('timeout', { status: 408 }) : new Response('blocked', { status: 403 })))
    await expect(loadGroup('visual')).rejects.toMatchObject({ code: 'tle.limited' })
  })
})
