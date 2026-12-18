import { twoline2satrec } from 'satellite.js'
import { predictPasses } from './orbit.js'
import { standardMagnitude } from './brightness.js'

/** Groups bigger than this (Starlink) are not scanned: too slow on a phone, and mostly faint. */
export const SCAN_LIMIT = 600

/**
 * Visible passes of every satellite in a list, brightest first.
 * entries: [{ id, name, tle: [l1, l2] }]. Times in the result are epoch ms so it can cross a worker boundary.
 */
export function scanVisiblePasses(entries, observer, { start, hours = 24, group, now = start, trains = false } = {}) {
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
        launch: e.launch ?? null,
      })
    }
  }
  const ranked = mergeDocked(out.sort(rankPasses))
  return trains ? mergeTrains(ranked) : ranked
}

/** Launch key from a TLE line 1 ("25135AL" -> "25135"), or null. */
export const launchKey = (line1) => (/^\d{5}/.test(line1?.slice(9, 14) ?? '') ? line1.slice(9, 14) : null)

/** "25135" -> "2025-135" */
export const launchLabel = (key) => `${Number(key.slice(0, 2)) >= 57 ? 19 : 20}${key.slice(0, 2)}-${key.slice(2)}`

/**
 * Starlink satellites still low after launch (mean motion above 15.45 rev/day, i.e. below ~425 km)
 * travel as a "train" of bright dots. Returns those satellites, tagged with their launch,
 * for launches with at least `minCount` of them. This keeps a 9,000-satellite group scannable.
 */
export function starlinkTrainCandidates(entries, minCount = 5) {
  const byLaunch = new Map()
  for (const e of entries) {
    if (!/^STARLINK/i.test(e.name)) continue
    const key = launchKey(e.tle[0])
    const meanMotion = parseFloat(e.tle[1].slice(52, 63))
    if (!key || !(meanMotion > 15.45)) continue
    if (!byLaunch.has(key)) byLaunch.set(key, [])
    byLaunch.get(key).push({ ...e, launch: key })
  }
  return [...byLaunch.values()].filter((list) => list.length >= minCount).flat()
}

/** Fold passes of satellites from the same launch, minutes apart, into one train row. */
export function mergeTrains(ranked) {
  const kept = []
  for (const p of ranked) {
    const train = p.launch && kept.find((k) => k.launch === p.launch && Math.abs(k.start - p.start) < 20 * 60000)
    if (train) {
      train.trainCount += 1 + p.docked.length
      train.start = Math.min(train.start, p.start)
      train.end = Math.max(train.end, p.end)
    } else {
      kept.push({ ...p, trainCount: 1 + p.docked.length })
    }
  }
  return kept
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

/** Known-bright first (magnitude in half-magnitude steps), then higher in the sky, then sooner. */
export function rankPasses(a, b) {
  const step = (m) => (m == null ? 99 : Math.round(m * 2) / 2)
  return step(a.magnitude) - step(b.magnitude) || Math.round(b.maxEl) - Math.round(a.maxEl) || a.start - b.start
}
