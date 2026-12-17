import { useEffect, useRef, useState } from 'react'
import { CalendarPlus } from 'lucide-react'
import { passToIcs, googleCalendarUrl, downloadIcs } from '../lib/calendar.js'
import { useI18n } from '../i18n/core.js'

/** "Add to calendar" with an .ics download (Apple/Outlook/most phones) and a Google Calendar link. */
export default function CalendarButton({ pass, satName, location, timeZone, landmarks, landmarkMode }) {
  const { t, dir, time, duration } = useI18n()
  const [open, setOpen] = useState(false)
  const ref = useRef(null)

  useEffect(() => {
    if (!open) return
    const close = (e) => { if (!ref.current?.contains(e.target)) setOpen(false) }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [open])

  const start = pass.visibleStart ?? pass.riseTime
  const end = pass.visibleEnd ?? pass.setTime
  const startDir = dir(pass.visible ? pass.visibleStartAz : pass.riseAz, landmarks, landmarkMode)
  const event = {
    uid: pass.id,
    title: t('cal.title', { sat: satName, dir: startDir }),
    description: t('cal.desc', {
      sat: satName,
      start: startDir,
      time: time(start, timeZone),
      deg: Math.round(pass.visibleMaxEl ?? pass.maxEl),
      dur: duration(Math.max(0, Math.round((end - start) / 1000))),
    }),
    // Start a minute early so people are outside in time.
    start: new Date(start.getTime() - 60000),
    end: new Date(end.getTime() + 60000),
    location: location.name,
  }

  const item = 'block w-full px-3 py-2 text-left text-sm hover:bg-slate-800'
  return (
    <div ref={ref} className="relative" onClick={(e) => e.stopPropagation()}>
      <button type="button" onClick={() => setOpen((o) => !o)} title={t('pass.calendar')} aria-label={t('pass.calendar')} aria-expanded={open}
        className="inline-flex items-center gap-1 rounded-full border border-slate-700 px-2 py-0.5 text-xs text-slate-300 hover:border-cyan-500/50 hover:text-cyan-200">
        <CalendarPlus className="size-3.5" /> <span className="hidden sm:inline">{t('pass.calendar')}</span>
      </button>
      {open && (
        <div className="absolute right-0 z-20 mt-1 w-48 overflow-hidden rounded-lg border border-slate-700 bg-slate-900 shadow-xl">
          <button type="button" className={item} onClick={() => { downloadIcs(passToIcs(event), `skyover-${pass.id}.ics`); setOpen(false) }}>
            {t('pass.ics')}
          </button>
          <a className={item} href={googleCalendarUrl(event)} target="_blank" rel="noopener noreferrer" onClick={() => setOpen(false)}>
            {t('pass.google')}
          </a>
        </div>
      )}
    </div>
  )
}
