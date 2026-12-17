import { Landmark, Navigation } from 'lucide-react'
import { compass } from '../lib/format.js'
import { describeAzimuth, describeElevation } from '../lib/landmarks.js'

export default function LandmarkHelper({ city, landmarks, landmarkMode, state, satName }) {
  const above = state && state.el > 0
  const lm = above && landmarkMode ? describeAzimuth(state.az, landmarks) : null

  return (
    <section className="rounded-xl border border-slate-800 bg-space-900/80 p-3">
      <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold">
        <Landmark className="size-4 text-amber-400" /> Where to look
      </h2>

      {above ? (
        <p className="text-sm">
          Look <span className="font-semibold text-cyan-300">{compass(state.az)} ({Math.round(state.az)}°)</span>
          {lm && <>, <span className="text-amber-300">{lm.text}</span></>}, {describeElevation(state.el)}.
        </p>
      ) : (
        <p className="text-sm text-slate-400">{satName ?? 'The satellite'} is below the horizon. Pick a pass to see where it will appear.</p>
      )}

      {!landmarkMode ? (
        <p className="mt-2 text-xs text-slate-500">Landmark Mode is off. Directions are shown as compass bearings.</p>
      ) : city ? (
        <div className="mt-3">
          <p className="mb-1 text-xs text-slate-500">Landmarks around {city.name} from your spot:</p>
          <ul className="grid grid-cols-1 gap-1 text-xs">
            {[...landmarks].sort((a, b) => a.bearing - b.bearing).map((l) => (
              <li key={l.name} className="flex items-center gap-2 text-slate-300">
                <Navigation className="size-3 shrink-0 text-amber-400" style={{ transform: `rotate(${l.bearing - 45}deg)` }} />
                <span className="truncate">{l.name}</span>
                <span className="ml-auto shrink-0 tabular-nums text-slate-500">{Math.round(l.bearing)}° {compass(l.bearing)} · {l.distanceKm < 10 ? l.distanceKm.toFixed(1) : Math.round(l.distanceKm)} km</span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="mt-2 text-xs text-slate-500">
          No landmark set for this area yet. Add your city to <code className="text-slate-400">src/config/landmarks.json</code> to get directions like "just left of the TV tower".
        </p>
      )}
    </section>
  )
}
