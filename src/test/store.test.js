import 'fake-indexeddb/auto'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { getItem, setItem, removeItem } from '../lib/store.js'
import { loadGroup } from '../lib/tle.js'
import { ISS_TLE, memoryStorage } from './fixtures.js'

beforeEach(() => { globalThis.localStorage = memoryStorage() })

describe('IndexedDB store', () => {
  it('round-trips large values without touching localStorage', async () => {
    const big = 'x'.repeat(3_000_000)
    expect(await setItem('k', { text: big })).toBe(true)
    expect((await getItem('k')).text.length).toBe(3_000_000)
    expect(localStorage.getItem('k')).toBeNull()
    await removeItem('k')
    expect(await getItem('k')).toBeUndefined()
  })
  it('still reads entries an older version saved in localStorage', async () => {
    localStorage.setItem('old', JSON.stringify({ a: 1 }))
    expect(await getItem('old')).toEqual({ a: 1 })
  })
})

describe('gentle refresh', () => {
  it('does not download again within two hours, even when forced', async () => {
    globalThis.fetch = vi.fn(async () => new Response(ISS_TLE))
    await loadGroup('weather')
    const again = await loadGroup('weather', { force: true })
    expect(globalThis.fetch).toHaveBeenCalledTimes(1)
    expect(again.info).toBe('tle.upToDate')
  })
  it('downloads on a forced refresh once the data is older than two hours', async () => {
    await setItem('skyover:tle:visual', { text: ISS_TLE, fetchedAt: Date.now() - 3 * 3600e3 })
    globalThis.fetch = vi.fn(async () => new Response(ISS_TLE))
    const r = await loadGroup('visual', { force: true })
    expect(globalThis.fetch).toHaveBeenCalledTimes(1)
    expect(r.source).not.toBe('cache')
  })
})
