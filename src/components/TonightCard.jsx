import { Sparkles, Clock, Compass, MoonStar, Bell, BellRing } from 'lucide-react'
import ConditionsBadge from './ConditionsBadge.jsx'
import BrightnessBadge from './BrightnessBadge.jsx'
import CalendarButton from './CalendarButton.jsx'
import { pickBestPass } from '../lib/bestPass.js'
import { useI18n } from '../i18n/core.js'

export default function TonightCard({ passes, conditions, now, timeZone, satName, landmarks, landmarkMode, onSelect, magEstimated, location, reminder, onRemind, alternative, onPickAlternative }) {
  const { t, dir, elev, time, day, countdown, duration } = useI18n()
  const best = pickBestPass(passes, conditions, now)

  if (!best) {
    return (
      <section className="rounded-2xl border border-slate-800 bg-gradient-to-br from-slate-900 to-space-950 p-4">
        <div className="flex items-center gap-2 text-sm text-slate-400"><MoonStar className="size-4 text-amber-400" /> {t('best.noneTitle')}</div>
        <p className="mt-2 text-lg font-semibold">{t('best.none', { sat: satName })}</p>
        <p className="mt-1 text-sm text-slate-400">{t('best.noneWhy')}</p>
        {alternative && (
          <button onClick={() => onPickAlternative(alternative.satId, alternative.passId)}
            className="mt-3 flex w-full flex-wrap items-center gap-2 rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-3 py-2 text-left text-sm text-cyan-100 hover:bg-cyan-500/20">
            <Sparkles className="size-4 shrink-0 text-cyan-300" />
            <span>{t('best.instead', { sat: alternative.name, time: time(new Date(alternative.start), timeZone), when: countdown(alternative.start - now) })}</span>
            <BrightnessBadge magnitude={alternative.magnitude} estimated={alternative.magEstimated} />
          </button>
        )}
      </section>
    )
  }

  const start = best.visibleStart
  const live = now >= start && now <= best.visibleEnd
  const dayKey = day(start, timeZone)
  const dayLabel = dayKey === day(now, timeZone) ? t('best.today') : dayKey === day(new Date(now.getTime() + 86400000), timeZone) ? t('best.tomorrow') : dayKey
  const flat = Math.round(best.visibleMaxAz) === Math.round(best.visibleStartAz)
  const story = t(flat ? 'best.storyFlat' : 'best.story', {
    start: dir(best.visibleStartAz, landmarks, landmarkMode),
    elev: elev(best.visibleMaxEl),
    deg: Math.round(best.visibleMaxEl),
    peak: dir(best.visibleMaxAz, landmarks, landmarkMode),
    end: dir(best.visibleEndAz, landmarks, landmarkMode),
  })

  return (
    <section className="relative rounded-2xl border border-cyan-500/30 bg-gradient-to-br from-cyan-950/60 via-slate-900 to-space-950 p-4 shadow-[0_0_40px_-20px_rgba(34,211,238,0.5)]">
      <div className="flex items-center gap-2 text-sm text-cyan-300">
        <Sparkles className="size-4" /> {live ? t('best.live') : t('best.title')}
      </div>
      <button onClick={() => onSelect(best.id)} className="mt-1 block w-full text-left">
        <div className="flex flex-wrap items-baseline gap-x-3">
          <span className="text-3xl font-bold tabular-nums sm:text-4xl">{time(start, timeZone)}</span>
          <span className="text-lg text-slate-300">{dayLabel} · {satName}</span>
          <span className={`text-sm ${live ? 'text-emerald-300' : 'text-slate-400'}`}>{live ? t('best.lookNow') : countdown(start - now)}</span>
        </div>
        <p className="mt-3 flex gap-2 text-base leading-snug">
          <Compass className="mt-0.5 size-5 shrink-0 text-amber-400" />
          <span>{story}</span>
        </p>
      </button>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-slate-300">
        <span className="mr-1 flex items-center gap-1"><Clock className="size-4 text-slate-400" />{t('best.for', { dur: duration(Math.max(0, Math.round((best.visibleEnd - start) / 1000))) })}</span>
        <BrightnessBadge magnitude={best.magnitude} estimated={magEstimated} />
        <ConditionsBadge conditions={conditions} date={best.visibleMaxTime} />
        <CalendarButton pass={best} satName={satName} location={location} timeZone={timeZone} landmarks={landmarks} landmarkMode={landmarkMode} />
        {onRemind && best.visibleStart > now && (() => {
          const on = reminder && Math.abs(reminder.start - best.visibleStart) < 60000
          return (
            <button onClick={() => onRemind(best)} aria-pressed={!!on} title={on && reminder.blocked ? t('alert.blocked') : t('alert.hint')}
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs ${on ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-200' : 'border-slate-700 text-slate-300 hover:border-cyan-500/50'}`}>
              {on ? <BellRing className="size-3.5" /> : <Bell className="size-3.5" />} {t(on ? 'alert.armed' : 'alert.arm')}
            </button>
          )
        })()}
      </div>
    </section>
  )
}
