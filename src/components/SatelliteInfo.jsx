import { useMemo, useState } from 'react'
import { Satellite } from 'lucide-react'

const MAX_OPTIONS = 300

export function SatellitePicker({ sats, selectedId, onSelect }) {
  const [filter, setFilter] = useState('')
  const options = useMemo(() => {
    const q = filter.trim().toLowerCase()
    const matched = q ? sats.filter((s) => s.name.toLowerCase().includes(q) || s.id.includes(q)) : sats
    const list = matched.slice(0, MAX_OPTIONS)
    const sel = sats.find((s) => s.id === selectedId)
    if (sel && !list.includes(sel)) list.unshift(sel)
    return { list, total: matched.length }
  }, [sats, filter, selectedId])

  return (
    <div className="flex flex-col gap-2 sm:flex-row">
      {sats.length > 20 && (
        <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder={`Filter ${sats.length} satellites…`}
          aria-label="Filter satellites"
          className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none sm:w-48" />
      )}
      <select value={selectedId ?? ''} onChange={(e) => onSelect(e.target.value)} aria-label="Satellite"
        className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm focus:border-cyan-500 focus:outline-none">
        {options.list.map((s) => <option key={s.id} value={s.id}>{s.name} · #{s.id}</option>)}
      </select>
      {options.total > MAX_OPTIONS && <span className="self-center text-xs text-slate-500">showing {MAX_OPTIONS} of {options.total}</span>}
    </div>
  )
}

function Stat({ label, value, unit }) {
  return (
    <div className="rounded-lg bg-slate-900/70 px-2.5 py-1.5">
      <div className="text-[10px] uppercase tracking-wide text-slate-500">{label}</div>
      <div className="text-sm font-semibold tabular-nums">{value}<span className="ml-0.5 text-xs font-normal text-slate-400">{unit}</span></div>
    </div>
  )
}

export default function SatelliteInfo({ sat, state }) {
  if (!sat) return null
  return (
    <section className="rounded-xl border border-slate-800 bg-space-900/80 p-3">
      <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold">
        <Satellite className="size-4 text-cyan-400" /> {sat.name}
        <span className="font-normal text-slate-500">#{sat.id}</span>
      </h2>
      {state ? (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          <Stat label="Lat" value={state.lat.toFixed(2)} unit="°" />
          <Stat label="Lon" value={state.lon.toFixed(2)} unit="°" />
          <Stat label="Altitude" value={Math.round(state.altKm).toLocaleString()} unit="km" />
          <Stat label="Speed" value={state.speedKms.toFixed(2)} unit="km/s" />
          <Stat label="Azimuth" value={Math.round(state.az)} unit="°" />
          <Stat label="Elevation" value={state.el.toFixed(1)} unit="°" />
        </div>
      ) : (
        <p className="text-sm text-amber-300">Position could not be computed from this element set (it may have decayed).</p>
      )}
    </section>
  )
}
