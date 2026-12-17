import { Eye, EyeOff, ArrowUpRight, ArrowDownRight, Mountain } from 'lucide-react'
import ConditionsBadge from './ConditionsBadge.jsx'
import { fmtTime, fmtDay, fmtDuration, fmtCountdown } from '../lib/format.js'
import { describeDirection } from '../lib/landmarks.js'

export default function PassList({ passes, now, conditions, timeZone, selectedId, onSelect, visibleOnly, onToggleVisible, landmarks, landmarkMode, computing }) {
  const shown = visibleOnly ? passes.filter((p) => p.visible) : passes
  const hidden = passes.length - shown.length

  return (
    <section className="rounded-xl border border-slate-800 bg-space-900/80">
      <header className="flex items-center justify-between gap-2 border-b border-slate-800 px-3 py-2">
        <h2 className="text-sm font-semibold">Passes · next 48 h <span className="font-normal text-slate-500">(peak &gt; 15°)</span></h2>
        <button onClick={onToggleVisible}
          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs ${visibleOnly ? 'border-cyan-500/40 text-cyan-300' : 'border-slate-700 text-slate-400'}`}>
          {visibleOnly ? <Eye className="size-3.5" /> : <EyeOff className="size-3.5" />}
          {visibleOnly ? 'Visible only' : 'All passes'}
        </button>
      </header>

      {computing && <p className="px-3 py-4 text-sm text-slate-400">Computing passes…</p>}
      {!computing && shown.length === 0 && (
        <p className="px-3 py-4 text-sm text-slate-400">
          {passes.length === 0
            ? 'No passes above 15° in the next 48 hours.'
            : `No naked-eye visible passes (needs dark sky and a sunlit satellite). ${hidden} daytime or shadowed pass${hidden === 1 ? '' : 'es'} hidden.`}
        </p>
      )}

      <ul className="divide-y divide-slate-800">
        {shown.map((p) => {
          const active = p.id === selectedId
          const inProgress = now >= p.riseTime && now <= p.setTime
          const v = p.visible
          const startAz = v ? p.visibleStartAz : p.riseAz
          const endAz = v ? p.visibleEndAz : p.setAz
          const peakEl = v ? p.visibleMaxEl : p.maxEl
          return (
            <li key={p.id}>
              <button onClick={() => onSelect(p.id)}
                className={`w-full px-3 py-2.5 text-left transition-colors ${active ? 'bg-cyan-500/10' : 'hover:bg-slate-800/60'}`}>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="text-xs text-slate-400">{fmtDay(p.riseTime, timeZone)}</span>
                  <span className="text-base font-semibold tabular-nums">{fmtTime(p.visibleStart ?? p.riseTime, timeZone)}</span>
                  <span className={`text-xs ${inProgress ? 'text-emerald-300' : 'text-slate-500'}`}>
                    {inProgress ? 'happening now' : fmtCountdown((p.visibleStart ?? p.riseTime) - now)}
                  </span>
                  <span className="ml-auto flex items-center gap-1.5">
                    {p.visible
                      ? <span className="rounded-full bg-cyan-500/15 px-2 py-0.5 text-xs text-cyan-300">Visible</span>
                      : <span className="rounded-full bg-slate-800 px-2 py-0.5 text-xs text-slate-500">Not visible</span>}
                    <ConditionsBadge conditions={conditions} date={(v && p.visibleMaxTime) || p.maxTime} compact />
                  </span>
                </div>
                <div className="mt-1 grid grid-cols-3 gap-2 text-xs text-slate-300">
                  <span className="flex items-center gap-1"><Mountain className="size-3.5 text-amber-400" />{Math.round(peakEl)}° max{v && Math.round(p.maxEl) > Math.round(peakEl) ? <span className="text-slate-500"> (visible part)</span> : null}</span>
                  <span>{fmtDuration(p.visible ? Math.round((p.visibleEnd - p.visibleStart) / 1000) : p.durationSec)}</span>
                  <span className="text-slate-500">{Math.round(p.maxRangeKm)} km away</span>
                </div>
                <div className="mt-1 space-y-0.5 text-xs text-slate-400">
                  <div className="flex items-center gap-1"><ArrowUpRight className="size-3.5 text-cyan-400" />Appears {describeDirection(startAz, landmarks, landmarkMode)}</div>
                  <div className="flex items-center gap-1"><ArrowDownRight className="size-3.5 text-slate-500" />{v ? 'Fades out' : 'Leaves'} {describeDirection(endAz, landmarks, landmarkMode)}</div>
                </div>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
