import { useState, useRef } from 'react'
import { Crosshair, MapPin, Search, X, Loader2 } from 'lucide-react'
import { searchPlaces } from '../lib/geocode.js'
import { DEFAULT_LOCATION } from '../config/defaults.js'
import { parseCoord, parseCoordPair } from '../lib/format.js'
import { useI18n } from '../i18n/core.js'


export default function LocationBar({ location, onChange }) {
  const { t, lang } = useI18n()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(null)
  const [manual, setManual] = useState({ lat: '', lon: '', elevation: '' })
  const ctrlRef = useRef(null)

  const useGeolocation = () => {
    if (!('geolocation' in navigator)) {
      setMsg('loc.noGeo')
      return
    }
    setBusy(true)
    setMsg(null)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setBusy(false)
        onChange({
          name: 'My location',
          nameKey: 'loc.mine',
          lat: pos.coords.latitude,
          lon: pos.coords.longitude,
          elevation: pos.coords.altitude ?? location.elevation ?? 0,
        })
        setOpen(false)
      },
      (err) => {
        setBusy(false)
        setMsg(err.code === 1 ? 'loc.denied' : 'loc.geoFail')
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 },
    )
  }

  const runSearch = async (e) => {
    e.preventDefault()
    if (!query.trim()) return
    ctrlRef.current?.abort()
    const ctrl = new AbortController()
    ctrlRef.current = ctrl
    setBusy(true)
    setMsg(null)
    try {
      const r = await searchPlaces(query.trim(), ctrl.signal, lang)
      setResults(r)
      if (!r.length) setMsg('loc.noResults')
    } catch {
      if (!ctrl.signal.aborted) setMsg('loc.searchFail')
    } finally {
      if (!ctrl.signal.aborted) setBusy(false)
    }
  }

  const applyManual = (e) => {
    e.preventDefault()
    // Accept a pasted "lat, lon" pair in the first box, and decimal commas everywhere.
    const pair = parseCoordPair(manual.lat)
    const lat = pair ? pair[0] : parseCoord(manual.lat)
    const lon = pair ? pair[1] : parseCoord(manual.lon)
    const elevation = manual.elevation === '' ? 0 : parseCoord(manual.elevation)
    if (!(lat >= -90 && lat <= 90) || !(lon >= -180 && lon <= 180) || Number.isNaN(elevation)) {
      setMsg('loc.badCoords')
      return
    }
    onChange({ name: `${lat.toFixed(4)}, ${lon.toFixed(4)}`, lat, lon, elevation })
    setOpen(false)
  }

  const input = 'w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm placeholder:text-slate-500 focus:outline-none focus:border-cyan-500'

  return (
    <div className="rounded-xl border border-slate-800 bg-space-900/80 p-3">
      <div className="flex items-center gap-2">
        <MapPin className="size-4 shrink-0 text-amber-400" />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium">{location.nameKey ? t(location.nameKey) : location.name}</div>
          <div className="text-xs text-slate-400 tabular-nums">
            {location.lat.toFixed(4)}°, {location.lon.toFixed(4)}° · {Math.round(location.elevation ?? 0)} m
          </div>
        </div>
        <button onClick={useGeolocation} disabled={busy} title={t('loc.useMine')} aria-label={t('loc.useMine')}
          className="rounded-lg border border-slate-700 p-2 text-cyan-300 hover:bg-slate-800 disabled:opacity-50">
          {busy ? <Loader2 className="size-4 animate-spin" /> : <Crosshair className="size-4" />}
        </button>
        <button onClick={() => setOpen((o) => !o)} title={t('loc.change')} aria-label={t('loc.change')}
          className="rounded-lg border border-slate-700 p-2 text-slate-300 hover:bg-slate-800">
          {open ? <X className="size-4" /> : <Search className="size-4" />}
        </button>
      </div>

      {open && (
        <div className="mt-3 space-y-3">
          <form onSubmit={runSearch} className="flex gap-2">
            <input className={input} placeholder={t('loc.search')} value={query} onChange={(e) => setQuery(e.target.value)} aria-label={t('loc.search')} />
            <button className="rounded-lg bg-cyan-600 px-3 text-sm font-medium text-white hover:bg-cyan-500">{t('loc.searchBtn')}</button>
          </form>
          {results.length > 0 && (
            <ul className="divide-y divide-slate-800 rounded-lg border border-slate-800">
              {results.map((r) => (
                <li key={`${r.lat},${r.lon}`}>
                  <button className="w-full px-3 py-2 text-left text-sm hover:bg-slate-800"
                    onClick={() => { onChange(r); setOpen(false); setResults([]) }}>
                    {r.name} <span className="text-xs text-slate-500">{r.lat.toFixed(2)}, {r.lon.toFixed(2)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <form onSubmit={applyManual} className="grid grid-cols-3 gap-2">
            <input className={input} inputMode="decimal" placeholder={t('loc.lat')} value={manual.lat} onChange={(e) => setManual({ ...manual, lat: e.target.value })} aria-label={t('loc.lat')} />
            <input className={input} inputMode="decimal" placeholder={t('loc.lon')} value={manual.lon} onChange={(e) => setManual({ ...manual, lon: e.target.value })} aria-label={t('loc.lon')} />
            <input className={input} inputMode="decimal" placeholder={t('loc.elev')} value={manual.elevation} onChange={(e) => setManual({ ...manual, elevation: e.target.value })} aria-label={t('loc.elev')} />
            <button className="col-span-3 rounded-lg border border-slate-700 py-2 text-sm hover:bg-slate-800">{t('loc.useCoords')}</button>
          </form>
          <button className="text-xs text-slate-400 underline hover:text-slate-200" onClick={() => { onChange(DEFAULT_LOCATION); setOpen(false) }}>
            {t('loc.reset')}
          </button>
        </div>
      )}
      {msg && <p className="mt-2 text-xs text-amber-300">{t(msg)}</p>}
    </div>
  )
}
