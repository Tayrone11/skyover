import { useEffect, useRef } from 'react'
import { X, Satellite, CloudSun, Landmark, ShieldCheck, Code } from 'lucide-react'
import { useI18n } from '../i18n/core.js'

const REPO = 'https://github.com/Tayrone11/skyover'

export default function AboutDialog({ open, onClose }) {
  const { t } = useI18n()
  const ref = useRef(null)

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])

  const rows = [
    [Satellite, 'about.orbits'],
    [CloudSun, 'about.weather'],
    [Landmark, 'about.landmarks'],
    [ShieldCheck, 'about.privacy'],
  ]

  return (
    <dialog ref={ref} onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose() }}
      aria-labelledby="about-title"
      className="m-auto w-[min(32rem,calc(100%-2rem))] rounded-2xl border border-slate-700 bg-space-900 p-0 text-slate-200 backdrop:bg-black/70">
      <div className="p-5">
        <div className="flex items-start justify-between gap-3">
          <h2 id="about-title" className="text-xl font-bold">Sky<span className="text-cyan-400">Over</span></h2>
          <button onClick={onClose} aria-label={t('about.close')} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-200">
            <X className="size-5" />
          </button>
        </div>
        <p className="mt-2 text-base text-slate-300">{t('about.intro')}</p>
        <ul className="mt-4 space-y-3 text-sm text-slate-300">
          {rows.map(([Icon, key]) => (
            <li key={key} className="flex gap-3"><Icon className="mt-0.5 size-4 shrink-0 text-cyan-400" />{t(key)}</li>
          ))}
        </ul>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-4 text-sm">
          <span className="text-slate-500">{t('about.made')}</span>
          <a href={REPO} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-1.5 text-slate-200 hover:border-cyan-500/50">
            <Code className="size-4" /> {t('about.source')}
          </a>
        </div>
      </div>
    </dialog>
  )
}
