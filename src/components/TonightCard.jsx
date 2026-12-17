import { Sparkles, Clock, Compass, MoonStar } from 'lucide-react'
import ConditionsBadge from './ConditionsBadge.jsx'
import { pickBestPass } from '../lib/bestPass.js'
import { describeDirection, describeElevation } from '../lib/landmarks.js'
import { fmtTime, fmtDay, fmtCountdown, fmtDuration } from '../lib/format.js'

function dayWord(date, now, timeZone) {
  const key = (d) => fmtDay(d, timeZone)
  if (key(date) === key(now)) return 'Today'
  if (key(date) === key(new Date(now.getTime() + 86400000))) return 'Tomorrow'
  return key(date)
}

export default function TonightCard({ passes, conditions, now, timeZone, satName, landmarks, landmarkMode, onSelect }) {
  const best = pickBestPass(passes, conditions, now)

  if (!best) {
    return (
      <section className="rounded-2xl border border-slate-800 bg-gradient-to-br from-slate-900 to-space-950 p-4">
        <div className="flex items-center gap-2 text-sm text-slate-400"><MoonStar className="size-4 text-amber-400" /> Next good sighting</div>
        <p className="mt-2 text-lg font-semibold">No naked-eye passes of {satName} in the next 30 hours.</p>
        <p className="mt-1 text-sm text-slate-400">Satellites are only visible around dusk and dawn, when you're in darkness but they're still in sunlight. Try the "Brightest" group for more options.</p>
      </section>
    )
  }

  const start = best.visibleStart
  const live = now >= start && now <= best.visibleEnd

  return (
    <section className="rounded-2xl border border-cyan-500/30 bg-gradient-to-br from-cyan-950/60 via-slate-900 to-space-950 p-4 shadow-[0_0_40px_-20px_rgba(34,211,238,0.5)]">
      <div className="flex items-center gap-2 text-sm text-cyan-300">
        <Sparkles className="size-4" /> {live ? 'Visible right now' : 'Best chance to see it'}
      </div>
      <button onClick={() => onSelect(best.id)} className="mt-1 block w-full text-left">
        <div className="flex flex-wrap items-baseline gap-x-3">
          <span className="text-3xl font-bold tabular-nums sm:text-4xl">{fmtTime(start, timeZone)}</span>
          <span className="text-lg text-slate-300">{dayWord(start, now, timeZone)} · {satName}</span>
          <span className={`text-sm ${live ? 'text-emerald-300' : 'text-slate-400'}`}>{live ? 'look up now' : fmtCountdown(start - now)}</span>
        </div>
        <p className="mt-3 flex gap-2 text-base leading-snug">
          <Compass className="mt-0.5 size-5 shrink-0 text-amber-400" />
          <span>
            Appears <strong className="text-amber-200">{describeDirection(best.visibleStartAz, landmarks, landmarkMode)}</strong>
            {Math.round(best.visibleMaxAz) === Math.round(best.visibleStartAz)
              ? <>, {describeElevation(best.visibleMaxEl)} ({Math.round(best.visibleMaxEl)}°)</>
              : <>, highest {describeElevation(best.visibleMaxEl)} ({Math.round(best.visibleMaxEl)}°) toward {describeDirection(best.visibleMaxAz, landmarks, landmarkMode)}</>}
            , then fades out {describeDirection(best.visibleEndAz, landmarks, landmarkMode)}.
          </span>
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-slate-300">
          <span className="flex items-center gap-1"><Clock className="size-4 text-slate-400" />Visible for {fmtDuration(Math.max(0, Math.round((best.visibleEnd - start) / 1000)))}</span>
          <ConditionsBadge conditions={conditions} date={best.visibleMaxTime} />
        </div>
      </button>
    </section>
  )
}
