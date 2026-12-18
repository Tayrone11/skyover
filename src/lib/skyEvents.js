import { sunElevation, toGeodetic } from './orbit.js'

const SYNODIC = 29.530588853
const KNOWN_NEW_MOON = Date.UTC(2000, 0, 6, 18, 14) // reference new moon

/** Moon phase from the mean synodic month (good to within about a day). */
export function moonPhase(date) {
  const age = ((((date.getTime() - KNOWN_NEW_MOON) / 86400000) % SYNODIC) + SYNODIC) % SYNODIC
  const illumination = (1 - Math.cos((2 * Math.PI * age) / SYNODIC)) / 2
  const names = ['new', 'waxingCrescent', 'firstQuarter', 'waxingGibbous', 'full', 'waningGibbous', 'lastQuarter', 'waningCrescent']
  const name = names[Math.round((age / SYNODIC) * 8) % 8]
  return { age, illumination, name, waxing: age < SYNODIC / 2 }
}

/** Find when the Sun's altitude crosses `target` degrees between from and to (minute precision). */
function crossings(gd, from, to, target, stepMin = 4) {
  const out = []
  let prevT = from
  let prev = sunElevation(new Date(from), gd) - target
  for (let t = from + stepMin * 60000; t <= to; t += stepMin * 60000) {
    const cur = sunElevation(new Date(t), gd) - target
    if (Math.sign(cur) !== Math.sign(prev)) {
      let lo = prevT, hi = t
      while (hi - lo > 30000) {
        const mid = (lo + hi) / 2
        if (Math.sign(sunElevation(new Date(mid), gd) - target) === Math.sign(prev)) lo = mid
        else hi = mid
      }
      out.push({ time: new Date((lo + hi) / 2), rising: cur > 0 })
    }
    prev = cur
    prevT = t
  }
  return out
}

/**
 * Tonight's key times for the observer: next sunset, when it gets dark enough for
 * satellites (Sun −6°), when that ends before dawn, and sunrise. Missing values mean
 * the event doesn't happen in the next 30 h (polar day or night).
 */
export function tonight(observer, now = new Date()) {
  const gd = toGeodetic(observer)
  // If it's already dark, look back a few hours so "tonight" still means this night.
  const start = now.getTime() - 10 * 3600000
  const end = now.getTime() + 30 * 3600000
  const sun0 = crossings(gd, start, end, -0.833)
  const sun6 = crossings(gd, start, end, -6)
  const sunset = sun0.find((c) => !c.rising && c.time.getTime() > now.getTime() - 14 * 3600000 &&
    !sun0.some((r) => r.rising && r.time > c.time && r.time.getTime() < now.getTime()))
  const ref = sunset ? sunset.time.getTime() : now.getTime()
  const darkStart = sun6.find((c) => !c.rising && c.time.getTime() >= ref - 60000)
  const darkEnd = sun6.find((c) => c.rising && c.time.getTime() > (darkStart?.time.getTime() ?? ref))
  const sunrise = sun0.find((c) => c.rising && c.time.getTime() > (darkEnd?.time.getTime() ?? ref))
  return {
    sunset: sunset?.time ?? null,
    darkStart: darkStart?.time ?? null,
    darkEnd: darkEnd?.time ?? null,
    sunrise: sunrise?.time ?? null,
    moon: moonPhase(now),
    isDark: sunElevation(now, gd) < -6,
  }
}
