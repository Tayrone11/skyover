import { Cloud, CloudSun, Sun, CloudOff } from 'lucide-react'
import { conditionsAt, skyScore } from '../lib/weather.js'

const STYLES = {
  clear: { cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30', Icon: Sun },
  partly: { cls: 'bg-amber-500/15 text-amber-300 border-amber-500/30', Icon: CloudSun },
  obscured: { cls: 'bg-slate-500/20 text-slate-300 border-slate-500/30', Icon: Cloud },
  unknown: { cls: 'bg-slate-800 text-slate-500 border-slate-700', Icon: CloudOff },
}

export default function ConditionsBadge({ conditions, date, compact = false }) {
  const row = conditions?.status === 'ready' ? conditionsAt(conditions.data, date) : null
  const score = conditions?.status === 'loading' ? { level: 'unknown', label: '…' } : skyScore(row)
  const { cls, Icon } = STYLES[score.level]
  const title = row
    ? `Cloud ${row.total}% (low ${row.low}%, mid ${row.mid}%, high ${row.high}%) · visibility ${(row.visibilityM / 1000).toFixed(0)} km`
    : conditions?.status === 'error' ? conditions.error : 'No forecast for this time'
  return (
    <span title={title} className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium ${cls}`}>
      <Icon className="size-3.5" />
      {score.label}
      {!compact && row && <span className="opacity-70">· {row.total}%</span>}
    </span>
  )
}
