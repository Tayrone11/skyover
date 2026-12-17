import { useEffect, useState, useCallback } from 'react'
import { loadGroup } from './tle.js'
import { fetchConditions } from './weather.js'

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
        setState({ status: 'error', group, sats: [], error: e.message, details: e.details })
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
        setState({ status: 'error', error: e.message || 'Weather unavailable' })
      })
    return () => ctrl.abort()
  }, [lat, lon])
  return state
}
