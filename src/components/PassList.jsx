import { Eye, EyeOff, ArrowUpRight, ArrowDownRight, Mountain } from 'lucide-react'
import ConditionsBadge from './ConditionsBadge.jsx'
import BrightnessBadge from './BrightnessBadge.jsx'
import CalendarButton from './CalendarButton.jsx'
import { useI18n } from '../i18n/core.js'

export default function PassList({ passes, now, conditions, timeZone, selectedId, onSelect, visibleOnly, onToggleVisible, landmarks, landmarkMode, computing, satName, magEstimated, location }) {
  const { t, dir, time, day, countdown, duration } = useI18n()
  const shown = visibleOnly ? passes.filter((p) => p.visible) : passes
  const hidden = passes.length - shown.length

  return (
    <section className="rounded-xl border border-slate-800 bg-space-900/80">
      <header className="flex items-center justify-between gap-2 border-b border-slate-800 px-3 py-2">
        <h2 className="text-sm font-semibold">{t('pass.title')} <span className="font-normal text-slate-500">{t('pass.peak')}</span></h2>
        <button onClick={onToggleVisible}
          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs ${visibleOnly ? 'border-cyan-500/40 text-cyan-300' : 'border-slate-700 text-slate-400'}`}>
          {visibleOnly ? <Eye className="size-3.5" /> : <EyeOff className="size-3.5" />}
          {visibleOnly ? t('pass.visOnly') : t('pass.all')}
        </button>
      </header>

      {computing && <p className="px-3 py-4 text-sm text-slate-400">{t('pass.computing')}</p>}
      {!computing && shown.length === 0 && (
        <div className="px-3 py-4 text-sm text-slate-400">
          <p>{passes.length === 0 ? t('pass.noneAtAll') : t('pass.noneVisible', { n: hidden })}</p>
          {passes.length > 0 && visibleOnly && (
            <button onClick={onToggleVisible} className="mt-2 rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:border-cyan-500/50 hover:text-cyan-200">
              {t('pass.showAll')}
            </button>
          )}
        </div>
      )}

      <ul className="divide-y divide-slate-800">
        {shown.map((p) => {
          const active = p.id === selectedId
          const v = p.visible
          const start = v ? p.visibleStart : p.riseTime
          const inProgress = now >= start && now <= (v ? p.visibleEnd : p.setTime)
          const peakEl = v ? p.visibleMaxEl : p.maxEl
          return (
            <li key={p.id} className={`relative ${active ? 'bg-cyan-500/10' : ''}`}>
              <button onClick={() => onSelect(p.id)} className={`w-full px-3 py-2.5 text-left transition-colors ${active ? '' : 'hover:bg-slate-800/60'}`}>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="text-xs text-slate-400">{day(start, timeZone)}</span>
                  <span className="text-base font-semibold tabular-nums">{time(start, timeZone)}</span>
                  <span className={`text-xs ${inProgress ? 'text-emerald-300' : 'text-slate-500'}`}>
                    {inProgress ? t('pass.now') : countdown(start - now)}
                  </span>
                  <span className="ml-auto flex flex-wrap items-center justify-end gap-1.5">
                    {v
                      ? <span className="rounded-full bg-cyan-500/15 px-2 py-0.5 text-xs text-cyan-300">{t('pass.visible')}</span>
                      : <span className="rounded-full bg-slate-800 px-2 py-0.5 text-xs text-slate-500">{t('pass.notVisible')}</span>}
                    {v && <BrightnessBadge magnitude={p.magnitude} estimated={magEstimated} />}
                    <ConditionsBadge conditions={conditions} date={(v && p.visibleMaxTime) || p.maxTime} compact />
                  </span>
                </div>
                <div className="mt-1 grid grid-cols-3 gap-2 text-xs text-slate-300">
                  <span className="flex flex-wrap items-center gap-1"><Mountain className="size-3.5 text-amber-400" />{t('pass.max', { n: Math.round(peakEl) })}{v && Math.round(p.maxEl) > Math.round(peakEl) ? <span className="text-slate-500">{t('pass.visPart')}</span> : null}</span>
                  <span>{duration(v ? Math.round((p.visibleEnd - p.visibleStart) / 1000) : p.durationSec)}</span>
                  <span className="text-slate-500">{t('pass.away', { n: Math.round(p.maxRangeKm) })}</span>
                </div>
                <div className="mt-1 space-y-0.5 pr-10 text-xs text-slate-400 sm:pr-36">
                  <div className="flex items-center gap-1"><ArrowUpRight className="size-3.5 shrink-0 text-cyan-400" />{t('pass.appears')} {dir(v ? p.visibleStartAz : p.riseAz, landmarks, landmarkMode)}</div>
                  <div className="flex items-center gap-1"><ArrowDownRight className="size-3.5 shrink-0 text-slate-500" />{v ? t('pass.fades') : t('pass.leaves')} {dir(v ? p.visibleEndAz : p.setAz, landmarks, landmarkMode)}</div>
                </div>
              </button>
              <div className="absolute bottom-2.5 right-3">
                <CalendarButton pass={p} satName={satName} location={location} timeZone={timeZone} landmarks={landmarks} landmarkMode={landmarkMode} />
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
