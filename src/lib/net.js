/**
 * fetch() for free public APIs that sometimes hang or hiccup:
 * - gives up after `timeoutMs` (a hung request otherwise spins forever on bad mobile data),
 * - retries network errors, HTTP 5xx and 429 a few times with growing pauses,
 * - still stops at once when the caller aborts.
 * Resolves with the Response (any status that is not retried); rejects after the last try.
 */
export async function fetchRetry(url, { signal, timeoutMs = 15000, retries = 2, baseDelayMs = 700, init = {} } = {}) {
  let lastError
  for (let attempt = 0; attempt <= retries; attempt++) {
    if (signal?.aborted) throw signal.reason ?? abortError()
    const ctrl = new AbortController()
    const onAbort = () => ctrl.abort(signal.reason)
    signal?.addEventListener('abort', onAbort, { once: true })
    const timer = setTimeout(() => ctrl.abort(timeoutError()), timeoutMs)
    try {
      const res = await fetch(url, { ...init, signal: ctrl.signal })
      if ((res.status >= 500 || res.status === 429) && attempt < retries) {
        lastError = Object.assign(new Error(`HTTP ${res.status}`), { status: res.status })
        const retryAfter = Number(res.headers.get('Retry-After'))
        await wait(Number.isFinite(retryAfter) && retryAfter > 0 ? Math.min(retryAfter * 1000, 5000) : backoff(attempt, baseDelayMs), signal)
        continue
      }
      return res
    } catch (e) {
      if (signal?.aborted) throw e
      lastError = ctrl.signal.reason?.name === 'TimeoutError' ? ctrl.signal.reason : e
      if (attempt < retries) await wait(backoff(attempt, baseDelayMs), signal)
    } finally {
      clearTimeout(timer)
      signal?.removeEventListener('abort', onAbort)
    }
  }
  throw lastError
}

const backoff = (attempt, base) => base * 2 ** attempt * (0.75 + Math.random() * 0.5)

function wait(ms, signal) {
  return new Promise((resolve, reject) => {
    const id = setTimeout(resolve, ms)
    signal?.addEventListener('abort', () => { clearTimeout(id); reject(signal.reason ?? abortError()) }, { once: true })
  })
}

function timeoutError() {
  const e = new Error('Request timed out')
  e.name = 'TimeoutError'
  return e
}

function abortError() {
  const e = new Error('Aborted')
  e.name = 'AbortError'
  return e
}
