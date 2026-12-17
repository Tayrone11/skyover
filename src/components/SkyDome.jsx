import { fmtTime } from '../lib/format.js'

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
  const above = state && state.el > 0
  const pathPts = pass?.path ?? []
  const arc = pathPts.map((p) => project(p.az, p.el).join(',')).join(' ')
  const visArc = pathPts.filter((p) => p.visible).map((p) => project(p.az, p.el).join(',')).join(' ')
  const rise = pathPts[0]
  const set = pathPts[pathPts.length - 1]
  const peak = pass ? project(pass.maxAz, pass.maxEl) : null

  return (
    <figure className="flex flex-col items-center">
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="w-full max-w-[22rem]" role="img"
        aria-label={above ? `${satName} at azimuth ${Math.round(state.az)}°, elevation ${Math.round(state.el)}°` : 'Sky dome'}>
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
        {[['N', 0], ['E', 90], ['S', 180], ['W', 270]].map(([l, az]) => {
          const [x, y] = project(az, -10, false)
          return (
            <text key={l} x={x} y={y} fontSize="13" fontWeight="600" fill={l === 'N' ? '#fbbf24' : '#94a3b8'} textAnchor="middle" dominantBaseline="middle">{l}</text>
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
              <title>{`${lm.name} · ${Math.round(lm.bearing)}° · ${lm.distanceKm.toFixed(1)} km`}</title>
            </g>
          )
        })}

        {arc && <polyline points={arc} fill="none" stroke="#22d3ee" strokeOpacity="0.35" strokeWidth="2" strokeDasharray="4 4" />}
        {visArc && <polyline points={visArc} fill="none" stroke="#22d3ee" strokeWidth="3" strokeLinecap="round" />}
        {rise && (() => { const [x, y] = project(rise.az, rise.el); return <circle cx={x} cy={y} r="4" fill="#0f172a" stroke="#22d3ee" strokeWidth="2" /> })()}
        {set && (() => { const [x, y] = project(set.az, set.el); return <circle cx={x} cy={y} r="3" fill="#22d3ee" fillOpacity="0.5" /> })()}
        {peak && <circle cx={peak[0]} cy={peak[1]} r="3" fill="#fbbf24" />}

        {above && (() => {
          const [x, y] = project(state.az, state.el)
          return (
            <g>
              <circle cx={x} cy={y} r="11" fill="#22d3ee" fillOpacity="0.15">
                <animate attributeName="r" values="7;14;7" dur="2s" repeatCount="indefinite" />
              </circle>
              <circle cx={x} cy={y} r="5" fill="#67e8f9" stroke="#ecfeff" strokeWidth="1.5" />
            </g>
          )
        })()}
      </svg>
      <figcaption className="mt-1 text-center text-xs text-slate-400">
        {above
          ? <>Now above the horizon: <span className="text-cyan-300">{Math.round(state.az)}° az, {Math.round(state.el)}° el</span></>
          : 'Satellite is currently below your horizon.'}
        {pass && (
          <div className="mt-0.5">
            Arc shown: pass at {fmtTime(pass.visibleStart ?? pass.riseTime, timeZone)} (bright line = visible part, amber dot = peak)
          </div>
        )}
      </figcaption>
    </figure>
  )
}
