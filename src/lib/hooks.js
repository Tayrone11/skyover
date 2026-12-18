import { useEffect, useState, useCallback, useSyncExternalStore } from 'react'
import { loadGroup } from './tle.js'
import { fetchConditions } from './weather.js'
import { fetchWorldLandmarks } from './worldLandmarks.js'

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
  const [force, setForce] = useState(false)

  useEffect(() => {
    const ctrl = new AbortController()
    setState((s) => ({ ...s, status: 'loading', group, error: null }))
    loadGroup(group, { signal: ctrl.signal, force })
      .then((r) => setState({ status: 'ready', group, ...r }))
      .catch((e) => {
        if (ctrl.signal.aborted) return
        setState({ status: 'error', group, sats: [], error: e.code ?? 'tle.failed', details: e.details })
      })
    return () => ctrl.abort()
  }, [group, reloadKey, force])

  const refresh = useCallback(() => {
    setForce(true)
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
