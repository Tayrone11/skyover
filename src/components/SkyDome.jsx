import { useI18n } from '../i18n/core.js'
import { useReducedMotion } from '../lib/hooks.js'

const SIZE = 340
const C = SIZE / 2
const R = 140

/** Azimuth/elevation (deg) to SVG x/y. Zenith at centre, horizon at R. North up, east right. */
function project(az, el, clamp = true) {
  const r = (R * (90 - (clamp ? Math.max(0, el) : el))) / 90
  const a = (az * Math.PI) / 180
  return [C + r * Math.sin(a), C - r * Math.cos(a)]
}

export default function SkyDome({ state, pass, landmarks = [], landmarkMode, timeZone, satName }) {
  const { t, time, lmName } = useI18n()
  const reduceMotion = useReducedMotion()
  const above = state && state.el > 0
  const pathPts = pass?.path ?? []
  const arc = pathPts.map((p) => project(p.az, p.el).join(',')).join(' ')
  const visArc = pathPts.filter((p) => p.visible).map((p) => project(p.az, p.el).join(',')).join(' ')
  const vis = pathPts.filter((p) => p.visible)
  const span = vis.length ? vis : pathPts
  const top = span.reduce((a, b) => (b.el > a.el ? b : a), span[0])
  const marks = span.length
    ? [
        { key: 's', ...span[0], style: 'start' },
        { key: 'p', ...top, style: 'peak' },
        { key: 'e', ...span[span.length - 1], style: 'end' },
      ]
        .map((m) => ({ ...m, t: new Date(m.t) }))
    : []
  // Only label points whose labels would not collide (short visible arcs put them close together).
  const placed = []
  for (const m of [marks[0], marks[2], marks[1]].filter(Boolean)) {
    const [x, y] = project(m.az, m.el)
    const dx = C - x, dy = C - y, len = Math.hypot(dx, dy) || 1
    const lx = x + (dx / len) * 16, ly = y + (dy / len) * 16
    if (placed.every((q) => Math.abs(q.lx - lx) > 52 || Math.abs(q.ly - ly) > 14)) placed.push({ key: m.key, lx, ly })
  }

  return (
    <figure className="flex flex-col items-center">
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="w-full max-w-[22rem]" role="img"
        aria-label={`${t('dome.title')}. ${satName ?? ''} ${above ? t('dome.above', { az: Math.round(state.az), el: Math.round(state.el) }) : t('dome.below')}`}>
        <defs>
          <radialGradient id="sky" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#0b1530" />
            <stop offset="100%" stopColor="#05070d" />
          </radialGradient>
        </defs>
        <circle cx={C} cy={C} r={R} fill="url(#sky)" stroke="#334155" strokeWidth="1.5" />
        {[30, 60].map((el) => (
          <circle key={el} cx={C} cy={C} r={(R * (90 - el)) / 90} fill="none" stroke="#1e293b" strokeDasharray="3 4" />
        ))}
        <line x1={C - R} y1={C} x2={C + R} y2={C} stroke="#1e293b" />
        <line x1={C} y1={C - R} x2={C} y2={C + R} stroke="#1e293b" />
        <text x={C + 3} y={C - (R * 60) / 90 + 11} fontSize="8" fill="#475569">30°</text>
        <text x={C + 3} y={C - (R * 30) / 90 + 11} fontSize="8" fill="#475569">60°</text>
        {[['N', 0], ['E', 90], ['S', 180], ['W', 270]].map(([k, az]) => {
          const l = t(`dome.${k}`)
          const [x, y] = project(az, -10, false)
          return (
            <text key={k} x={x} y={y} fontSize="12" fontWeight="600" fill={k === 'N' ? '#fbbf24' : '#94a3b8'} textAnchor="middle" dominantBaseline="middle">{l}</text>
          )
        })}

        {landmarkMode && landmarks.map((lm) => {
          const [x1, y1] = project(lm.bearing, 0)
          const a = (lm.bearing * Math.PI) / 180
          const x2 = C + (R + 6) * Math.sin(a)
          const y2 = C - (R + 6) * Math.cos(a)
          return (
            <g key={lm.name}>
              <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#f59e0b" strokeWidth="2" />
              <title>{`${lmName(lm)} · ${Math.round(lm.bearing)}° · ${lm.distanceKm.toFixed(1)} km`}</title>
            </g>
          )
        })}

        {arc && <polyline points={arc} fill="none" stroke="#22d3ee" strokeOpacity="0.35" strokeWidth="2" strokeDasharray="4 4" />}
        {visArc && <polyline points={visArc} fill="none" stroke="#22d3ee" strokeWidth="3" strokeLinecap="round" />}
        {marks.map(({ key, az, el, style }) => {
          const [x, y] = project(az, el)
          if (style === 'start') return <circle key={key} cx={x} cy={y} r="4" fill="#0f172a" stroke="#22d3ee" strokeWidth="2" />
          if (style === 'peak') return <circle key={key} cx={x} cy={y} r="3.5" fill="#fbbf24" />
          return <circle key={key} cx={x} cy={y} r="3" fill="#22d3ee" fillOpacity="0.6" />
        })}
        {placed.map(({ key, lx, ly }) => (
          <text key={`l${key}`} x={lx} y={ly} fontSize="9.5" fill="#cbd5e1" textAnchor="middle" dominantBaseline="middle"
            stroke="#05070d" strokeWidth="3" paintOrder="stroke">{time(marks.find((m) => m.key === key).t, timeZone)}</text>
        ))}

        {above && (() => {
          const [x, y] = project(state.az, state.el)
          return (
            <g>
              <circle cx={x} cy={y} r="11" fill="#22d3ee" fillOpacity="0.15">
                {!reduceMotion && <animate attributeName="r" values="7;14;7" dur="2s" repeatCount="indefinite" />}
              </circle>
              <circle cx={x} cy={y} r="5" fill="#67e8f9" stroke="#ecfeff" strokeWidth="1.5" />
            </g>
          )
        })()}
      </svg>
      <figcaption className="mt-1 text-center text-xs text-slate-400">
        {above
          ? <span className="text-cyan-300">{t('dome.above', { az: Math.round(state.az), el: Math.round(state.el) })}</span>
          : t('dome.below')}
        {pass && (
          <div className="mt-0.5">
            {t('dome.arc', { time: time(pass.visibleStart ?? pass.riseTime, timeZone) })}
          </div>
        )}
      </figcaption>
    </figure>
  )
}
