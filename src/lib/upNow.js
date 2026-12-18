import { satState, isSunlit, sunElevation } from './orbit.js'
import { standardMagnitude, apparentMagnitude } from './brightness.js'

/** Largest group checked every few seconds on the main thread. */
export const UP_NOW_LIMIT = 800

/**
 * Satellites a person could see at this moment: above `minEl`, lit by the Sun, while the
 * observer is in darkness. Brightest first (unknown brightness last, then by height).
 * Returns { dark: boolean, list } — list is empty in daylight.
 */
export function upNow(sats, observerGd, date, group, { minEl = 10, darkSunElevation = -6 } = {}) {
  const dark = sunElevation(date, observerGd) < darkSunElevation
  if (!dark) return { dark, list: [] }
  const list = []
  for (const sat of sats.length > UP_NOW_LIMIT ? [] : sats) {
    const s = satState(sat.satrec, date, observerGd)
    if (!s || s.el < minEl) continue
    if (!isSunlit(s.eci, date)) continue
    const std = standardMagnitude(sat, group)
    list.push({
      id: sat.id,
      name: sat.name,
      az: s.az,
      el: s.el,
      magnitude: std ? apparentMagnitude(std.mag, s.eci, observerGd, date) : null,
      magEstimated: std?.estimated ?? false,
    })
  }
  list.sort((a, b) => (a.magnitude ?? 99) - (b.magnitude ?? 99) || b.el - a.el)
  // Docked modules and visiting craft share one spot in the sky: show the station once.
  const merged = []
  for (const x of list) {
    const twin = merged.find((m) => Math.abs(m.el - x.el) < 0.5 && Math.abs(((m.az - x.az + 540) % 360) - 180) < 0.5)
    if (twin) twin.docked += 1
    else merged.push({ ...x, docked: 0 })
  }
  return { dark, list: merged }
}
