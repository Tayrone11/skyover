import { GraduationCap, X } from 'lucide-react'
import { useI18n } from '../i18n/core.js'

const STEPS = ['guide.s1', 'guide.s2', 'guide.s3', 'guide.s4', 'guide.s5']

/** Short first-visit guide for people who have never looked for a satellite. */
export default function Guide({ onClose }) {
  const { t } = useI18n()
  return (
    <section id="guide" aria-labelledby="guide-title" className="relative rounded-xl border border-amber-400/30 bg-amber-400/5 p-3">
      <button onClick={onClose} aria-label={t('share.close')} title={t('share.close')}
        className="absolute right-2 top-2 rounded-md p-1 text-slate-400 hover:text-slate-200"><X className="size-4" /></button>
      <h2 id="guide-title" className="flex items-center gap-2 pr-8 text-sm font-semibold text-amber-200">
        <GraduationCap className="size-4" /> {t('guide.title')}
      </h2>
      <ol className="mt-2 space-y-1.5 text-sm text-slate-300">
        {STEPS.map((k, i) => (
          <li key={k} className="flex gap-2">
            <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-amber-400/15 text-xs font-semibold text-amber-200">{i + 1}</span>
            <span>{t(k)}</span>
          </li>
        ))}
      </ol>
      <p className="mt-2 text-xs text-slate-500">{t('guide.mag')}</p>
    </section>
  )
}
