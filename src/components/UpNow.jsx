import { Eye, Sun } from 'lucide-react'
import BrightnessBadge from './BrightnessBadge.jsx'
import { useI18n } from '../i18n/core.js'

const SHOW = 8

/** Satellites you could see this minute, brightest first. Tap one to follow it. */
export default function UpNow({ result, tooMany, selectedId, landmarks, landmarkMode, onPick }) {
  const { t, dir, elev } = useI18n()
  return (
    <section id="up-now" className="rounded-xl border border-slate-800 bg-space-900/80">
      <header className="border-b border-slate-800 px-3 py-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold"><Eye className="size-4 text-emerald-300" /> {t('up.title')}</h2>
      </header>
      {tooMany ? (
        <p className="px-3 py-3 text-sm text-slate-400">{t('up.tooMany')}</p>
      ) : !result.dark ? (
        <p className="flex items-center gap-2 px-3 py-3 text-sm text-slate-400"><Sun className="size-4 shrink-0 text-amber-300" /> {t('up.daylight')}</p>
      ) : result.list.length === 0 ? (
        <p className="px-3 py-3 text-sm text-slate-400">{t('up.none')}</p>
      ) : (
        <ul className="divide-y divide-slate-800">
          {result.list.slice(0, SHOW).map((s) => (
            <li key={s.id}>
              <button onClick={() => onPick(s.id)} aria-current={s.id === selectedId || undefined}
                className={`w-full px-3 py-2 text-left ${s.id === selectedId ? 'bg-emerald-500/10' : 'hover:bg-slate-800/60'}`}>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium">{s.name}</span>
                  {s.docked > 0 && <span className="text-xs text-slate-500">{t('scan.docked', { n: s.docked })}</span>}
                  <span className="ml-auto"><BrightnessBadge magnitude={s.magnitude} estimated={s.magEstimated} /></span>
                </div>
                <p className="mt-0.5 text-xs text-slate-400">{t('up.where', { dir: dir(s.az, landmarks, landmarkMode), elev: elev(s.el) })}</p>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
