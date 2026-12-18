import { twoline2satrec } from 'satellite.js'
import { predictPasses } from './orbit.js'
import { standardMagnitude } from './brightness.js'

/** Groups bigger than this (Starlink) are not scanned: too slow on a phone, and mostly faint. */
export const SCAN_LIMIT = 600

/**
 * Visible passes of every satellite in a list, brightest first.
 * entries: [{ id, name, tle: [l1, l2] }]. Times in the result are epoch ms so it can cross a worker boundary.
 */
export function scanVisiblePasses(entries, observer, { start, hours = 24, group, now = start } = {}) {
  const out = []
  for (const e of entries) {
    let satrec
    try {
      satrec = twoline2satrec(e.tle[0], e.tle[1])
    } catch {
      continue
    }
    if (satrec.error) continue
    const std = standardMagnitude(e, group)
    let passes
    try {
      passes = predictPasses(satrec, observer, { start: new Date(start), hours, standardMag: std?.mag ?? null })
    } catch {
      continue // decayed or bad elements: skip this one, keep scanning the rest
    }
    for (const p of passes) {
      if (!p.visible || p.visibleEnd < now) continue
      out.push({
        passId: p.id,
        satId: e.id,
        name: e.name,
        start: +p.visibleStart,
        end: +p.visibleEnd,
        maxEl: p.visibleMaxEl,
        startAz: p.visibleStartAz,
        endAz: p.visibleEndAz,
        magnitude: p.magnitude,
        magEstimated: std?.estimated ?? false,
      })
    }
  }
  return mergeDocked(out.sort(rankPasses))
}

/**
 * Modules and visiting craft docked to a station (Wentian, Mengtian, Soyuz, Dragon…) have their
 * own catalog entries but fly as one object. Fold passes that match in time and path into the
 * best-ranked one, keeping the other names.
 */
export function mergeDocked(ranked) {
  const kept = []
  for (const p of ranked) {
    const twin = kept.find((k) => Math.abs(k.start - p.start) < 60000 && Math.abs(k.end - p.end) < 60000
      && Math.abs(k.maxEl - p.maxEl) < 2 && angleDiff(k.startAz, p.startAz) < 3)
    if (twin) twin.docked.push(p.name)
    else kept.push({ ...p, docked: [] })
  }
  return kept
}

const angleDiff = (a, b) => Math.abs(((a - b + 540) % 360) - 180)

/** Known-bright first (lower magnitude), then higher in the sky, then sooner. */
export function rankPasses(a, b) {
  const ma = a.magnitude ?? 99
  const mb = b.magnitude ?? 99
  if (Math.abs(ma - mb) > 0.3) return ma - mb
  if (Math.abs(a.maxEl - b.maxEl) > 5) return b.maxEl - a.maxEl
  return a.start - b.start
}
