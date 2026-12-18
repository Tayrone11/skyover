import { useMemo } from 'react'
import { Sunset, Sunrise, MoonStar, Moon } from 'lucide-react'
import { tonight } from '../lib/skyEvents.js'
import { useI18n } from '../i18n/core.js'

/** Moon disc drawn with the right lit fraction and side. */
function MoonIcon({ illumination, waxing }) {
  const r = 9
  const k = 1 - 2 * illumination // terminator ellipse x-radius factor
  const lit = waxing ? 1 : -1
  const d = `M 12 ${12 - r} A ${r} ${r} 0 0 ${lit > 0 ? 1 : 0} 12 ${12 + r} A ${Math.abs(k) * r} ${r} 0 0 ${(k > 0) === (lit > 0) ? 0 : 1} 12 ${12 - r} Z`
  return (
    <svg viewBox="0 0 24 24" className="size-4 shrink-0" aria-hidden="true">
      <circle cx="12" cy="12" r={r} fill="#1e293b" />
      <path d={d} fill="#e2e8f0" />
    </svg>
  )
}

export default function TonightStrip({ location, now, timeZone }) {
  const { t, time } = useI18n()
  const hourTick = Math.floor(now.getTime() / 900000) // refresh every 15 min
  const ev = useMemo(() => tonight(location, new Date(hourTick * 900000)), [location, hourTick])
  const pct = Math.round(ev.moon.illumination * 100)
  const item = 'flex items-center gap-1.5 whitespace-nowrap'

  return (
    <section aria-label={t('tonight.title')} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-xl border border-slate-800 bg-space-900/60 px-3 py-2 text-xs text-slate-300">
      <span className="font-semibold text-slate-200">{t('tonight.title')}</span>
      {ev.sunset && <span className={item}><Sunset className="size-4 text-amber-400" />{t('tonight.sunset')} {time(ev.sunset, timeZone)}</span>}
      {ev.darkStart && <span className={item}><MoonStar className="size-4 text-cyan-300" />{t('tonight.dark')} {time(ev.darkStart, timeZone)}–{ev.darkEnd ? time(ev.darkEnd, timeZone) : '…'}</span>}
      {ev.sunrise && <span className={item}><Sunrise className="size-4 text-amber-300" />{t('tonight.sunrise')} {time(ev.sunrise, timeZone)}</span>}
      <span className={item} title={pct >= 70 ? t('tonight.brightMoon') : undefined}>
        <MoonIcon illumination={ev.moon.illumination} waxing={ev.moon.waxing} />
        {t(`moon.${ev.moon.name}`)} · {t('tonight.lit', { n: pct })}
      </span>
      {!ev.darkStart && !ev.isDark && <span className={item}><Moon className="size-4 text-slate-500" />{t('tonight.noDark')}</span>}
    </section>
  )
}
