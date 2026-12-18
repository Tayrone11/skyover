import { useMemo, useState } from 'react'
import { Satellite, Search } from 'lucide-react'
import { searchGroupFor } from '../lib/tle.js'
import { useI18n } from '../i18n/core.js'

const MAX_OPTIONS = 300

/**
 * One box does two jobs: typing filters the loaded list, and Enter (or the search button)
 * looks the text up across every satellite CelesTrak tracks, by name or NORAD number.
 */
export function SatellitePicker({ sats, selectedId, onSelect, onFind }) {
  const { t } = useI18n()
  const [filter, setFilter] = useState('')
  const options = useMemo(() => {
    const q = filter.trim().replace(/^#/, '').toLowerCase()
    const matched = q ? sats.filter((s) => s.name.toLowerCase().includes(q) || s.id.includes(q)) : sats
    const list = matched.slice(0, MAX_OPTIONS)
    const sel = sats.find((s) => s.id === selectedId)
    if (sel && !list.includes(sel)) list.unshift(sel)
    return { list, total: matched.length, q }
  }, [sats, filter, selectedId])
  const searchId = searchGroupFor(filter)

  const submit = (e) => {
    e.preventDefault()
    if (!searchId) return
    // If exactly one loaded satellite matches, just pick it; otherwise search everything.
    if (options.q && options.total === 1) onSelect(sats.find((s) => s.name.toLowerCase().includes(options.q) || s.id.includes(options.q)).id)
    else onFind(searchId)
    setFilter('')
  }

  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
      <form onSubmit={submit} role="search" className="relative flex sm:w-80">
        <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder={t('find.placeholder')}
          aria-label={t('find.placeholder')} enterKeyHint="search"
          className="w-full rounded-lg border border-slate-700 bg-slate-900 py-2 pl-3 pr-9 text-sm placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none" />
        <button type="submit" disabled={!searchId} title={t('find.button')} aria-label={t('find.button')}
          className="absolute right-1 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-slate-400 hover:text-cyan-300 disabled:opacity-40">
          <Search className="size-4" />
        </button>
      </form>
      {sats.length > 0 && (
        <select value={selectedId ?? ''} onChange={(e) => onSelect(e.target.value)} aria-label={t('sat.select')}
          className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm focus:border-cyan-500 focus:outline-none">
          {options.list.map((s) => <option key={s.id} value={s.id}>{s.name} · #{s.id}</option>)}
        </select>
      )}
      {options.q && options.total === 0 && searchId && <span className="self-center text-xs text-slate-400">{t('find.hint')}</span>}
      {options.total > MAX_OPTIONS && <span className="self-center text-xs text-slate-500">{t('sat.showing', { a: MAX_OPTIONS, b: options.total })}</span>}
    </div>
  )
}

function Stat({ label, value, unit }) {
  return (
    <div className="rounded-lg bg-slate-900/70 px-2.5 py-1.5">
      <div className="truncate text-[11px] text-slate-500">{label}</div>
      <div className="text-sm font-semibold tabular-nums">{value}<span className="ml-0.5 text-xs font-normal text-slate-400">{unit}</span></div>
    </div>
  )
}

export default function SatelliteInfo({ sat, state }) {
  const { t } = useI18n()
  if (!sat) return null
  return (
    <section id="sat-info" className="rounded-xl border border-slate-800 bg-space-900/80 p-3">
      <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold">
        <Satellite className="size-4 text-cyan-400" /> {sat.name}
        <span className="font-normal text-slate-500">#{sat.id}</span>
      </h2>
      {state ? (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          <Stat label={t('sat.lat')} value={state.lat.toFixed(2)} unit="°" />
          <Stat label={t('sat.lon')} value={state.lon.toFixed(2)} unit="°" />
          <Stat label={t('sat.alt')} value={Math.round(state.altKm).toLocaleString()} unit={t('sat.km')} />
          <Stat label={t('sat.speed')} value={state.speedKms.toFixed(2)} unit={t('sat.kms')} />
          <Stat label={t('sat.az')} value={Math.round(state.az)} unit="°" />
          <Stat label={t('sat.el')} value={state.el.toFixed(1)} unit="°" />
        </div>
      ) : (
        <p className="text-sm text-amber-300">{t('sat.decayed')}</p>
      )}
    </section>
  )
}
