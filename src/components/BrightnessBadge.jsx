import { Star } from 'lucide-react'
import { brightnessLevel } from '../lib/brightness.js'
import { useI18n } from '../i18n/core.js'

const CLS = {
  brilliant: 'text-amber-200 border-amber-300/50 bg-amber-400/15',
  veryBright: 'text-amber-300 border-amber-400/40 bg-amber-400/10',
  bright: 'text-cyan-200 border-cyan-400/30 bg-cyan-400/10',
  faint: 'text-slate-300 border-slate-600 bg-slate-800',
  veryFaint: 'text-slate-500 border-slate-700 bg-slate-900',
}

export default function BrightnessBadge({ magnitude, estimated }) {
  const { t } = useI18n()
  if (magnitude == null) return null
  const level = brightnessLevel(magnitude)
  const m = magnitude.toFixed(1).replace('-', '\u2212')
  return (
    <span title={t('mag.title', { m })} className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium ${CLS[level]}`}>
      <Star className="size-3.5" />
      {t(`mag.${level}`)}
      <span className="opacity-70 tabular-nums">{estimated ? `${t('mag.est')} ` : ''}{magnitude > 0 ? '+' : ''}{m}</span>
    </span>
  )
}
