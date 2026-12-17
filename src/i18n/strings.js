import en from './locales/en.js'
import hy from './locales/hy.js'
import ru from './locales/ru.js'
import fr from './locales/fr.js'
import es from './locales/es.js'
import de from './locales/de.js'
import ja from './locales/ja.js'

// UI strings per language. {name} placeholders are filled by t(key, vars).
// A key may have plural variants (key_one, key_few, key_many…) picked with Intl.PluralRules on `n`.
// Everything except English is a first-pass translation: have native speakers review before launch.
export const STRINGS = { en, hy, ru, fr, es, de, ja }

/** Languages offered in the picker, in their own names. `locale` feeds Intl date/time formatting. */
export const LANGUAGES = [
  { id: 'en', name: 'English', locale: 'en' },
  { id: 'hy', name: 'Հայերեն', locale: 'hy-AM' },
  { id: 'ru', name: 'Русский', locale: 'ru' },
  { id: 'fr', name: 'Français', locale: 'fr' },
  { id: 'es', name: 'Español', locale: 'es' },
  { id: 'de', name: 'Deutsch', locale: 'de' },
  { id: 'ja', name: '日本語', locale: 'ja' },
]

/** Compass points. 16 points where the language has standard short forms; Armenian uses 8 full words. */
export const COMPASS = {
  en: ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'],
  hy: ['հյուսիս', 'հյուսիս-արևելք', 'արևելք', 'հարավ-արևելք', 'հարավ', 'հարավ-արևմուտք', 'արևմուտք', 'հյուսիս-արևմուտք'],
  ru: ['С', 'ССВ', 'СВ', 'ВСВ', 'В', 'ВЮВ', 'ЮВ', 'ЮЮВ', 'Ю', 'ЮЮЗ', 'ЮЗ', 'ЗЮЗ', 'З', 'ЗСЗ', 'СЗ', 'ССЗ'],
  fr: ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSO', 'SO', 'OSO', 'O', 'ONO', 'NO', 'NNO'],
  es: ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSO', 'SO', 'OSO', 'O', 'ONO', 'NO', 'NNO'],
  de: ['N', 'NNO', 'NO', 'ONO', 'O', 'OSO', 'SO', 'SSO', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'],
  ja: ['北', '北北東', '北東', '東北東', '東', '東南東', '南東', '南南東', '南', '南南西', '南西', '西南西', '西', '西北西', '北西', '北北西'],
}
