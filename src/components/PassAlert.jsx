import { BellRing, Eye } from 'lucide-react'
import { useI18n } from '../i18n/core.js'

/** Banner at the top of the page when the selected satellite is about to appear, or is up now. */
export default function PassAlert({ pass, now, satName, landmarks, landmarkMode, onShow }) {
  const { t, dir } = useI18n()
  if (!pass) return null
  const toStart = pass.visibleStart.getTime() - now.getTime()
  const live = toStart <= 0
  if (toStart > 10 * 60000) return null
  const text = live
    ? t('alert.now', { sat: satName, dir: dir(pass.visibleMaxAz, landmarks, landmarkMode) })
    : t('alert.soon', { sat: satName, n: Math.max(1, Math.floor(toStart / 60000)), dir: dir(pass.visibleStartAz, landmarks, landmarkMode) })
  return (
    <button onClick={onShow} role="status"
      className={`sticky top-2 z-[1500] flex w-full items-center gap-2 rounded-xl border p-3 text-left text-sm shadow-lg backdrop-blur ${live ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-100' : 'border-cyan-400/50 bg-cyan-500/15 text-cyan-100'}`}>
      {live ? <Eye className="size-5 shrink-0" /> : <BellRing className="size-5 shrink-0" />}
      <span>{text}</span>
    </button>
  )
}
