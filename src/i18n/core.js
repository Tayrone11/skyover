import { createContext, useContext } from 'react'
import { STRINGS, COMPASS, LANGUAGES } from './strings.js'
import { describeAzimuth } from '../lib/landmarks.js'

export const LANG_KEY = 'skyover:lang'
const HY_WEEKDAYS = ['Կիր', 'Երկ', 'Երք', 'Չրք', 'Հնգ', 'Ուրբ', 'Շբթ']
const HY_MONTHS = ['հունվ.', 'փետր.', 'մարտի', 'ապր.', 'մայիսի', 'հունիսի', 'հուլիսի', 'օգոստ.', 'սեպտ.', 'հոկտ.', 'նոյեմբ.', 'դեկտ.']
export const I18nContext = createContext(null)

export function initialLang() {
  try {
    const saved = localStorage.getItem(LANG_KEY)
    if (STRINGS[saved]) return saved
  } catch { /* ignore */ }
  const prefs = typeof navigator !== 'undefined' ? navigator.languages ?? [navigator.language] : []
  for (const p of prefs) {
    const base = p?.toLowerCase().split('-')[0]
    if (STRINGS[base]) return base
  }
  return 'en'
}

// Building an Intl.DateTimeFormat is slow (much slower than using one); the UI formats
// dozens of times a second, so keep each configuration around.
const FORMATTERS = new Map()
function formatter(locale, options) {
  const key = `${locale}|${JSON.stringify(options)}`
  let f = FORMATTERS.get(key)
  if (!f) {
    f = new Intl.DateTimeFormat(locale, options)
    if (FORMATTERS.size > 200) FORMATTERS.clear()
    FORMATTERS.set(key, f)
  }
  return f
}

export function makeI18n(lang) {
  const dict = STRINGS[lang] ?? STRINGS.en
  const locale = LANGUAGES.find((l) => l.id === lang)?.locale
  const plural = new Intl.PluralRules(locale ?? 'en')
  const t = (key, vars = {}) => {
    const pk = typeof vars.n === 'number' ? `${key}_${plural.select(vars.n)}` : null
    const s = (pk && dict[pk]) ?? dict[key] ?? STRINGS.en[key] ?? key
    return s.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? `{${k}}`))
  }

  const compass = (az) => {
    const pts = COMPASS[lang] ?? COMPASS.en
    const n = pts.length
    return pts[Math.round((((az % 360) + 360) % 360) / (360 / n)) % n]
  }
  const lmName = (lm) => lm[`name_${lang}`] || lm.name

  /** "SSE, just right of Mount Ararat" / "145° SE". */
  const dir = (az, landmarks, landmarkMode) => {
    if (az == null) return ''
    const hit = landmarkMode ? describeAzimuth(az, landmarks) : null
    if (!hit) return lang === 'hy' ? `${compass(az)} (${Math.round(az)}°)` : `${Math.round(az)}° ${compass(az)}`
    const off = Math.abs(hit.offset)
    const side = t(hit.offset > 0 ? 'dir.right' : 'dir.left')
    const name = lmName(hit.landmark)
    const phrase = off < 4 ? t('dir.toward', { name }) : off < 12 ? t('dir.just', { name, side }) : t('dir.deg', { name, side, deg: Math.round(off) })
    return t('dir.compass', { compass: compass(az), phrase })
  }

  const elev = (el) => {
    if (el >= 80) return t('elev.overhead')
    if (el < 5) return t('elev.horizon')
    const n = Math.round(el / 10)
    return n === 1 ? t('elev.fist') : t('elev.fists', { n })
  }

  const time = (date, timeZone, opts = {}) => {
    const o = { hour: '2-digit', minute: '2-digit', ...(lang === 'hy' ? { hourCycle: 'h23' } : {}), ...opts }
    try {
      return formatter(locale, { ...o, timeZone }).format(date)
    } catch {
      return formatter(locale, o).format(date)
    }
  }
  const day = (date, timeZone) => {
    if (lang !== 'hy') return time(date, timeZone, { hour: undefined, minute: undefined, weekday: 'short', day: 'numeric', month: 'short' })
    // Many browsers ship without Armenian date names, so build them ourselves.
    const parts = (() => {
      try {
        return formatter('en-US', { timeZone, weekday: 'short', day: 'numeric', month: 'numeric' }).formatToParts(date)
      } catch {
        return formatter('en-US', { weekday: 'short', day: 'numeric', month: 'numeric' }).formatToParts(date)
      }
    })()
    const get = (type) => parts.find((x) => x.type === type)?.value
    const wd = HY_WEEKDAYS[['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(get('weekday'))]
    return `${wd}, ${get('day')} ${HY_MONTHS[Number(get('month')) - 1]}`
  }

  const countdown = (ms) => {
    if (ms <= 0) return t('time.now')
    const total = Math.floor(ms / 60000)
    const h = Math.floor(total / 60)
    const m = total % 60
    return h === 0 ? t('time.inMin', { m }) : t('time.inHours', { h, m: String(m).padStart(2, '0') })
  }
  const duration = (sec) => {
    const m = Math.floor(sec / 60)
    const s = sec % 60
    return m === 0 ? t('dur.s', { s }) : t('dur.ms', { m, s: String(s).padStart(2, '0') })
  }

  return { lang, locale, t, compass, dir, elev, time, day, countdown, duration, lmName }
}

export const useI18n = () => useContext(I18nContext)
