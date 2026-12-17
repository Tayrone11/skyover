import { conditionsAt, skyScore } from './weather.js'

const RANK = { clear: 3, partly: 2, unknown: 1, obscured: 0 }

/** Best upcoming visible pass: clearest sky first, then highest peak, then soonest. */
export function pickBestPass(passes, conditions, now, horizonHours = 30) {
  const limit = now.getTime() + horizonHours * 3600 * 1000
  const data = conditions?.status === 'ready' ? conditions.data : null
  const candidates = passes
    .filter((p) => p.visible && p.visibleEnd.getTime() > now.getTime() && p.riseTime.getTime() < limit)
    .map((p) => ({ p, rank: RANK[skyScore(conditionsAt(data, p.visibleMaxTime ?? p.maxTime)).level] }))
  candidates.sort((a, b) => b.rank - a.rank || (b.p.visibleMaxEl ?? b.p.maxEl) - (a.p.visibleMaxEl ?? a.p.maxEl) || a.p.riseTime - b.p.riseTime)
  return candidates[0]?.p ?? null
}
