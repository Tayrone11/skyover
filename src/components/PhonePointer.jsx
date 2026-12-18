import { useEffect, useRef, useState } from 'react'
import { X, Navigation, Compass, ArrowUp, ArrowDown, Check } from 'lucide-react'
import { useI18n } from '../i18n/core.js'
import { cameraDirection, compassAlpha, guidance } from '../lib/pointer.js'

/**
 * Full-screen "point your phone" finder. Hold the phone up like taking a photo;
 * an arrow says which way to turn and tilt until the back camera faces the target.
 */
export default function PhonePointer({ target, denied, onClose }) {
  const { t, compass } = useI18n()
  const [aim, setAim] = useState(null)
  const [status, setStatus] = useState(denied ? 'denied' : 'starting') // starting | live | denied | nocompass
  const buzzed = useRef(false)
  const smooth = useRef(null)

  useEffect(() => {
    if (denied) return undefined
    let gotCompass = false
    const onOrient = (e) => {
      const alpha = compassAlpha(e)
      if (alpha == null || e.beta == null || e.gamma == null) return
      gotCompass = true
      const d = cameraDirection(alpha, e.beta, e.gamma)
      // Light smoothing: phone compasses jitter by a few degrees.
      const prev = smooth.current
      const next = prev ? { az: prev.az + (((d.az - prev.az + 540) % 360) - 180) * 0.3, el: prev.el + (d.el - prev.el) * 0.3 } : d
      next.az = (next.az + 360) % 360
      smooth.current = next
      setAim(next)
      setStatus('live')
    }
    const type = 'ondeviceorientationabsolute' in window ? 'deviceorientationabsolute' : 'deviceorientation'
    window.addEventListener(type, onOrient)
    const timer = setTimeout(() => { if (!gotCompass) setStatus((s) => (s === 'starting' ? 'nocompass' : s)) }, 2500)
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener(type, onOrient)
      window.removeEventListener('keydown', onKey)
      clearTimeout(timer)
    }
  }, [onClose, denied])

  const g = aim ? guidance(aim, target) : null
  useEffect(() => {
    if (g?.onTarget && !buzzed.current) {
      buzzed.current = true
      navigator.vibrate?.(60)
    }
    if (g && !g.onTarget && g.off > 15) buzzed.current = false
  }, [g])

  return (
    <div role="dialog" aria-modal="true" aria-label={t('point.title')}
      className="fixed inset-0 z-[3000] flex flex-col bg-space-950 p-4 text-center">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-base font-semibold"><Compass className="size-5 text-cyan-400" /> {t('point.title')}</h2>
        <button onClick={onClose} aria-label={t('share.close')} className="rounded-lg border border-slate-700 p-2 text-slate-300"><X className="size-5" /></button>
      </div>
      <p className="mt-2 text-sm text-slate-300">{target.label}</p>
      <p className="text-xs text-slate-500">{Math.round(target.az)}° {compass(target.az)} · {t('point.alt', { n: Math.round(target.el) })}</p>

      <div className="flex flex-1 flex-col items-center justify-center gap-5">
        {status === 'live' && g ? (
          g.onTarget ? (
            <>
              <div className="flex size-40 items-center justify-center rounded-full border-4 border-emerald-400 bg-emerald-400/10">
                <Check className="size-20 text-emerald-300" />
              </div>
              <p className="text-2xl font-semibold text-emerald-300">{t('point.on')}</p>
            </>
          ) : (
            <>
              <div className="relative flex size-48 items-center justify-center rounded-full border border-slate-700">
                <Navigation className="size-24 text-cyan-300 transition-transform duration-150"
                  style={{ transform: `rotate(${Math.max(-150, Math.min(150, g.turn)) - 45}deg)` }} />
              </div>
              <div className="space-y-1">
                {Math.abs(g.turn) >= 5 && <p className="text-xl font-semibold">{t(g.turn > 0 ? 'point.right' : 'point.left', { n: Math.round(Math.abs(g.turn)) })}</p>}
                {Math.abs(g.raise) >= 5 && (
                  <p className="flex items-center justify-center gap-1 text-lg text-slate-200">
                    {g.raise > 0 ? <ArrowUp className="size-5" /> : <ArrowDown className="size-5" />}
                    {t(g.raise > 0 ? 'point.up' : 'point.down', { n: Math.round(Math.abs(g.raise)) })}
                  </p>
                )}
              </div>
            </>
          )
        ) : status === 'denied' ? (
          <p className="max-w-xs text-sm text-amber-300">{t('point.denied')}</p>
        ) : status === 'nocompass' ? (
          <p className="max-w-xs text-sm text-amber-300">{t('point.nocompass')}</p>
        ) : (
          <p className="max-w-xs text-sm text-slate-400">{t('point.starting')}</p>
        )}
      </div>
      <p className="text-xs text-slate-500">{t('point.tip')}</p>
    </div>
  )
}
