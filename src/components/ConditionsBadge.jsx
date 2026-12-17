import { Cloud, CloudSun, Sun, CloudOff } from 'lucide-react'
import { conditionsAt, skyScore } from '../lib/weather.js'
import { useI18n } from '../i18n/core.js'

const STYLES = {
  clear: { cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30', Icon: Sun },
  partly: { cls: 'bg-amber-500/15 text-amber-300 border-amber-500/30', Icon: CloudSun },
  obscured: { cls: 'bg-slate-500/20 text-slate-300 border-slate-500/30', Icon: Cloud },
  unknown: { cls: 'bg-slate-800 text-slate-500 border-slate-700', Icon: CloudOff },
}

export default function ConditionsBadge({ conditions, date, compact = false }) {
  const { t } = useI18n()
  const row = conditions?.status === 'ready' ? conditionsAt(conditions.data, date) : null
  const loading = conditions?.status === 'loading'
  const score = skyScore(row)
  const { cls, Icon } = STYLES[loading ? 'unknown' : score.level]
  const title = row
    ? t('sky.detail', { total: row.total, low: row.low, mid: row.mid, high: row.high, vis: (row.visibilityM / 1000).toFixed(0) })
    : conditions?.status === 'error' ? t(conditions.error) : t('sky.unknown')
  return (
    <span title={title} className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium ${cls}`}>
      <Icon className="size-3.5" />
      {loading ? '…' : t(`sky.${score.level}`)}
      {!compact && row && <span className="opacity-70">· {row.total}%</span>}
    </span>
  )
}
