import { useEffect, useRef, useState, useCallback, useSyncExternalStore } from 'react'
import { loadGroup } from './tle.js'
import { fetchConditions } from './weather.js'
import { fetchWorldLandmarks } from './worldLandmarks.js'
import { SCAN_LIMIT, scanVisiblePasses } from './scan.js'

export function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), intervalMs)
    return () => clearInterval(id)
  }, [intervalMs])
  return now
}

export function useTleGroup(group) {
  const [state, setState] = useState({ status: 'loading', sats: [], group })
  const [reloadKey, setReloadKey] = useState(0)
  const forceRef = useRef(false) // a Refresh press applies to the next load only

  useEffect(() => {
    const ctrl = new AbortController()
    const force = forceRef.current
    forceRef.current = false
    setState((s) => ({ ...s, status: 'loading', group, error: null, info: null }))
    loadGroup(group, { signal: ctrl.signal, force })
      .then((r) => setState({ status: 'ready', group, ...r }))
      .catch((e) => {
        if (ctrl.signal.aborted) return
        setState({ status: 'error', group, sats: [], error: e.code ?? 'tle.failed', details: e.details })
      })
    return () => ctrl.abort()
  }, [group, reloadKey])

  const refresh = useCallback(() => {
    forceRef.current = true
    setReloadKey((k) => k + 1)
  }, [])
  return [state, refresh]
}

export function useConditions(observer) {
  const [state, setState] = useState({ status: 'loading' })
  const lat = Math.round(observer.lat * 100) / 100
  const lon = Math.round(observer.lon * 100) / 100
  useEffect(() => {
    const ctrl = new AbortController()
    setState({ status: 'loading' })
    fetchConditions({ lat, lon }, ctrl.signal)
      .then((data) => setState({ status: 'ready', data }))
      .catch((e) => {
        if (ctrl.signal.aborted) return
        setState({ status: 'error', error: e.code ?? 'wx.failed' })
      })
    return () => ctrl.abort()
  }, [lat, lon])
  return state
}

const IDLE = { status: 'idle', list: [] }

/** Wikidata landmarks around the observer (skipped where a hand-checked city list applies). */
export function useWorldLandmarks(observer, lang, enabled) {
  const [state, setState] = useState({ status: 'idle', list: [] })
  const lat = Math.round(observer.lat * 100) / 100
  const lon = Math.round(observer.lon * 100) / 100
  useEffect(() => {
    if (!enabled) return undefined
    const ctrl = new AbortController()
    let timedOut = false
    const timer = setTimeout(() => { timedOut = true; ctrl.abort() }, 40000)
    setState({ status: 'loading', list: [] })
    fetchWorldLandmarks({ lat, lon }, lang, ctrl.signal)
      .then((list) => setState({ status: 'ready', list }))
      .catch(() => { if (!ctrl.signal.aborted || timedOut) setState({ status: 'error', list: [] }) })
    return () => { clearTimeout(timer); ctrl.abort() }
  }, [lat, lon, lang, enabled])
  return enabled ? state : IDLE
}

function subscribeMedia(query) {
  return (cb) => {
    const mq = window.matchMedia(query)
    mq.addEventListener('change', cb)
    return () => mq.removeEventListener('change', cb)
  }
}
const reducedMotionSub = subscribeMedia('(prefers-reduced-motion: reduce)')

/** True when the user asked the OS for less motion. */
export function useReducedMotion() {
  return useSyncExternalStore(reducedMotionSub, () => window.matchMedia('(prefers-reduced-motion: reduce)').matches, () => false)
}

function subscribeOnline(cb) {
  window.addEventListener('online', cb)
  window.addEventListener('offline', cb)
  return () => {
    window.removeEventListener('online', cb)
    window.removeEventListener('offline', cb)
  }
}

/** Browser connectivity (navigator.onLine), live. */
export function useOnline() {
  return useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true)
}

/**
 * Visible passes of every satellite in the loaded group over the next 24 h, computed in a
 * Web Worker so the page stays smooth. `startMs` must match the pass list's start so pass ids agree.
 */
export function useGroupScan(sats, group, location, startMs, nowMs) {
  const [state, setState] = useState({ status: 'idle', results: [] })
  const { lat, lon, elevation } = location
  useEffect(() => {
    if (!sats.length) {
      setState({ status: 'idle', results: [] })
      return
    }
    const entries = sats.map((s) => ({ id: s.id, name: s.name, tle: s.tle }))
    // Too many to scan (Starlink): the worker looks only for launches still bunched in a "train".
    const trains = entries.length > SCAN_LIMIT && group === 'starlink'
    if (entries.length > SCAN_LIMIT && !trains) {
      setState({ status: 'tooMany', n: entries.length, results: [] })
      return
    }
    setState((s) => ({ status: 'loading', n: entries.length, trains, results: s.results }))
    const msg = {
      entries,
      observer: { lat, lon, elevation },
      start: startMs, hours: 24, group, now: nowMs, trains,
    }
    let worker
    try {
      worker = new Worker(new URL('./scan.worker.js', import.meta.url), { type: 'module' })
    } catch {
      worker = null
    }
    if (!worker) {
      // No worker support: compute on the main thread, after the current frame.
      const id = setTimeout(() => setState({ status: 'ready', trains, results: scanVisiblePasses(msg.entries, msg.observer, msg) }), 50)
      return () => clearTimeout(id)
    }
    worker.onmessage = (e) => setState(e.data.error ? { status: 'error', results: [] }
      : trains && !e.data.results.length ? { status: 'noTrains', results: [] }
        : { status: 'ready', trains, results: e.data.results })
    worker.onerror = () => setState({ status: 'error', results: [] })
    worker.postMessage(msg)
    return () => worker.terminate()
  }, [sats, group, lat, lon, elevation, startMs, nowMs])
  return state
}
