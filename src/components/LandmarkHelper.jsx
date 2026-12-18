import { lazy, Suspense, useCallback, useState } from 'react'
import { Landmark, Navigation, Loader2, Compass } from 'lucide-react'
import { useI18n } from '../i18n/core.js'
import { pointerSupported, requestOrientationPermission } from '../lib/pointer.js'

const PhonePointer = lazy(() => import('./PhonePointer.jsx'))

export default function LandmarkHelper({ source, landmarks, landmarkMode, state, satName, pointerTarget }) {
  const { t, dir, elev, compass, lmName } = useI18n()
  const above = state && state.el > 0
  const [pointer, setPointer] = useState(null) // null | { denied }
  const [canPoint] = useState(pointerSupported)
  const openPointer = async () => setPointer({ denied: !(await requestOrientationPermission()) })
  const closePointer = useCallback(() => setPointer(null), [])

  return (
    <section className="rounded-xl border border-slate-800 bg-space-900/80 p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <Landmark className="size-4 text-amber-400" /> {t('look.title')}
        </h2>
        {canPoint && pointerTarget && (
          <button onClick={openPointer}
            className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/40 px-2 py-1 text-xs text-cyan-200 hover:bg-cyan-500/10">
            <Compass className="size-3.5" /> {t('point.button')}
          </button>
        )}
      </div>
      {pointer && pointerTarget && (
        <Suspense fallback={null}>
          <PhonePointer target={pointerTarget} denied={pointer.denied} onClose={closePointer} />
        </Suspense>
      )}

      {above ? (
        <p className="text-sm text-cyan-100">{t('look.now', { dir: dir(state.az, landmarks, landmarkMode), elev: elev(state.el) })}</p>
      ) : (
        <p className="text-sm text-slate-400">{t('look.below', { sat: satName ?? '' })}</p>
      )}

      {!landmarkMode ? (
        <p className="mt-2 text-xs text-slate-500">{t('look.off')}</p>
      ) : source === 'loading' ? (
        <p className="mt-2 flex items-center gap-2 text-xs text-slate-500"><Loader2 className="size-3.5 animate-spin" /> {t('look.loading')}</p>
      ) : landmarks.length ? (
        <div className="mt-3">
          <p className="mb-1 text-xs text-slate-500">{t('look.list')}</p>
          <ul className="grid grid-cols-1 gap-1 text-xs">
            {[...landmarks].sort((a, b) => a.bearing - b.bearing).map((l) => (
              <li key={l.id ?? l.name} className="flex items-center gap-2 text-slate-300">
                <Navigation className="size-3 shrink-0 text-amber-400" style={{ transform: `rotate(${l.bearing - 45}deg)` }} />
                <span className="truncate">{lmName(l)}</span>
                <span className="ml-auto shrink-0 tabular-nums text-slate-500">{Math.round(l.bearing)}° {compass(l.bearing)} · {l.distanceKm < 10 ? l.distanceKm.toFixed(1) : Math.round(l.distanceKm)} {t('sat.km')}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[11px] text-slate-500">{t('look.source', { src: t(source === 'curated' ? 'look.srcCurated' : 'look.srcWikidata') })}</p>
        </div>
      ) : (
        <p className="mt-2 text-xs text-slate-500">{t('look.none')}</p>
      )}
    </section>
  )
}
