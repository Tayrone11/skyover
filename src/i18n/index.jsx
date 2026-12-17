import { useEffect, useMemo, useState } from 'react'
import { I18nContext, LANG_KEY, initialLang, makeI18n } from './core.js'

export function I18nProvider({ children }) {
  const [lang, setLang] = useState(initialLang)
  useEffect(() => {
    document.documentElement.lang = lang
    try { localStorage.setItem(LANG_KEY, lang) } catch { /* ignore */ }
  }, [lang])
  const value = useMemo(() => ({ ...makeI18n(lang), setLang }), [lang])
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

