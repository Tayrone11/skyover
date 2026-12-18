import { useState } from 'react'
import { Sparkles, Loader2, Mountain } from 'lucide-react'
import BrightnessBadge from './BrightnessBadge.jsx'
import ConditionsBadge from './ConditionsBadge.jsx'
import { useI18n } from '../i18n/core.js'
import { launchLabel } from '../lib/scan.js'

const FIRST = 6
const MAX = 20

/** The best visible passes of every satellite in the current group over the next 24 hours. */
export default function BestPasses({ scan, groupName, now, timeZone, conditions, selectedPassId, onPick }) {
  const { t, compass, time, day, countdown } = useI18n()
  const [expanded, setExpanded] = useState(false)
  if (scan.status === 'idle') return null
  const list = scan.results.slice(0, expanded ? MAX : FIRST)

  return (
    <section id="best-passes" className="rounded-xl border border-slate-800 bg-space-900/80">
      <header className="border-b border-slate-800 px-3 py-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold"><Sparkles className="size-4 text-amber-300" /> {t(scan.trains || scan.status === 'noTrains' ? 'scan.trainsTitle' : 'scan.title')}</h2>
        <p className="text-xs text-slate-500">{scan.trains || scan.status === 'noTrains' ? t('scan.trainsSub') : t('scan.subtitle', { group: groupName })}</p>
      </header>

      {scan.status === 'tooMany' && <p className="px-3 py-3 text-sm text-slate-400">{t('scan.tooMany', { n: scan.n })}</p>}
      {scan.status === 'noTrains' && <p className="px-3 py-3 text-sm text-slate-400">{t('scan.noTrains')}</p>}
      {scan.status === 'error' && <p className="px-3 py-3 text-sm text-amber-300">{t('scan.error')}</p>}
      {scan.status === 'loading' && !scan.results.length && (
        <p className="flex items-center gap-2 px-3 py-3 text-sm text-slate-400"><Loader2 className="size-4 animate-spin" /> {t('scan.loading', { n: scan.n })}</p>
      )}
      {scan.status === 'ready' && !scan.results.length && <p className="px-3 py-3 text-sm text-slate-400">{t('scan.none')}</p>}

      {list.length > 0 && (
        <ul className="divide-y divide-slate-800">
          {list.map((p) => {
            const active = p.passId === selectedPassId
            const inProgress = now >= p.start && now <= p.end
            return (
              <li key={p.passId}>
                <button onClick={() => onPick(p.satId, p.passId)} aria-current={active || undefined}
                  className={`w-full px-3 py-2 text-left transition-colors ${active ? 'bg-cyan-500/10' : 'hover:bg-slate-800/60'}`}>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="min-w-0 max-w-[16rem] truncate text-sm font-medium">
                      {p.launch ? t('scan.trainName', { launch: launchLabel(p.launch), n: p.trainCount }) : p.name}
                    </span>
                    {!p.launch && p.docked.length > 0 && (
                      <span title={p.docked.join(', ')} className="text-xs text-slate-500">{t('scan.docked', { n: p.docked.length })}</span>
                    )}
                    <span className="text-xs text-slate-400">{day(new Date(p.start), timeZone)}</span>
                    <span className="text-sm font-semibold tabular-nums">{time(new Date(p.start), timeZone)}</span>
                    <span className={`text-xs ${inProgress ? 'text-emerald-300' : 'text-slate-500'}`}>{inProgress ? t('pass.now') : countdown(p.start - now)}</span>
                    <span className="ml-auto flex items-center gap-1.5">
                      <BrightnessBadge magnitude={p.magnitude} estimated={p.magEstimated} />
                      <ConditionsBadge conditions={conditions} date={new Date((p.start + p.end) / 2)} compact />
                    </span>
                  </div>
                  <div className="mt-0.5 flex items-center gap-3 text-xs text-slate-400">
                    <span className="flex items-center gap-1"><Mountain className="size-3.5 text-amber-400" />{t('pass.max', { n: Math.round(p.maxEl) })}</span>
                    <span>{t('scan.path', { from: compass(p.startAz), to: compass(p.endAz) })}</span>
                  </div>
                </button>
              </li>
            )
          })}
        </ul>
      )}
      {scan.results.length > FIRST && (
        <button onClick={() => setExpanded((x) => !x)} className="w-full border-t border-slate-800 px-3 py-2 text-xs text-slate-400 hover:text-cyan-300">
          {expanded ? t('scan.less') : t('scan.more', { n: Math.min(scan.results.length, MAX) - FIRST })}
        </button>
      )}
    </section>
  )
}
