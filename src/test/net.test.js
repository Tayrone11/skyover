import { describe, it, expect, vi, beforeEach } from 'vitest'
import { fetchRetry } from '../lib/net.js'
import { fetchConditions } from '../lib/weather.js'
import { memoryStorage } from './fixtures.js'

describe('fetchRetry', () => {
  it('retries 5xx and network errors, then succeeds', async () => {
    let n = 0
    globalThis.fetch = vi.fn(async () => {
      n++
      if (n === 1) throw new TypeError('Failed to fetch')
      if (n === 2) return new Response('busy', { status: 503 })
      return new Response('ok')
    })
    const res = await fetchRetry('https://x.test', { retries: 2, baseDelayMs: 1 })
    expect(await res.text()).toBe('ok')
    expect(n).toBe(3)
  })
  it('does not retry a 404', async () => {
    globalThis.fetch = vi.fn(async () => new Response('nope', { status: 404 }))
    const res = await fetchRetry('https://x.test', { retries: 2, baseDelayMs: 1 })
    expect(res.status).toBe(404)
    expect(globalThis.fetch).toHaveBeenCalledTimes(1)
  })
  it('times out a hung request', async () => {
    globalThis.fetch = vi.fn((url, { signal }) => new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason))))
    await expect(fetchRetry('https://x.test', { timeoutMs: 20, retries: 1, baseDelayMs: 1 })).rejects.toMatchObject({ name: 'TimeoutError' })
    expect(globalThis.fetch).toHaveBeenCalledTimes(2)
  })
  it('stops at once when the caller aborts', async () => {
    const ctrl = new AbortController()
    globalThis.fetch = vi.fn((url, { signal }) => new Promise((_, reject) => signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')))))
    const p = fetchRetry('https://x.test', { signal: ctrl.signal, retries: 3, baseDelayMs: 1 })
    ctrl.abort()
    await expect(p).rejects.toBeTruthy()
    expect(globalThis.fetch).toHaveBeenCalledTimes(1)
  })
})

describe('weather cache', () => {
  const hours = [0, 3600].map((s) => 1800000000 + s)
  const body = { timezone: 'Asia/Yerevan', hourly: { time: hours, cloud_cover: [10, 20], cloud_cover_low: [0, 0], cloud_cover_mid: [5, 5], cloud_cover_high: [10, 20], visibility: [30000, 30000] } }
  beforeEach(() => { globalThis.localStorage = memoryStorage() })

  it('serves a fresh forecast from cache, and an old one when the service is down', async () => {
    globalThis.fetch = vi.fn(async () => new Response(JSON.stringify(body)))
    const a = await fetchConditions({ lat: 40.18, lon: 44.51 })
    await fetchConditions({ lat: 40.18, lon: 44.51 })
    expect(globalThis.fetch).toHaveBeenCalledTimes(1)
    expect(a.hours).toHaveLength(2)

    const key = Object.keys(localStorage).find((k) => k.startsWith('skyover:wx:'))
    const entry = JSON.parse(localStorage.getItem(key))
    localStorage.setItem(key, JSON.stringify({ ...entry, at: Date.now() - 3 * 3600e3 }))
    globalThis.fetch = vi.fn(async () => { throw new TypeError('Failed to fetch') })
    const b = await fetchConditions({ lat: 40.18, lon: 44.51 })
    expect(b.stale).toBe(true)
    expect(b.hours).toHaveLength(2)
  })
  it('rejects a malformed answer with a clear code', async () => {
    globalThis.fetch = vi.fn(async () => new Response(JSON.stringify({ hourly: { time: [1] } })))
    await expect(fetchConditions({ lat: 1, lon: 2 })).rejects.toMatchObject({ code: 'wx.failed' })
  })
})
