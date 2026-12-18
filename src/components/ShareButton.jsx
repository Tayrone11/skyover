import { useEffect, useState } from 'react'
import { Share2, Check } from 'lucide-react'
import { useI18n } from '../i18n/core.js'
import { buildShareUrl } from '../lib/share.js'

/** Share this location + satellite: the phone's share sheet where there is one, otherwise copy the link. */
export default function ShareButton({ location, group, satId, satName, placeName }) {
  const { t } = useI18n()
  const [status, setStatus] = useState(null) // null | 'copied' | url (copy failed: show it to copy by hand)

  useEffect(() => {
    if (status !== 'copied') return
    const id = setTimeout(() => setStatus(null), 2500)
    return () => clearTimeout(id)
  }, [status])

  const share = async () => {
    const url = buildShareUrl(window.location.href, { location, group, satId })
    const text = t('share.text', { sat: satName ?? 'ISS', place: placeName })
    if (navigator.share && matchMedia('(pointer: coarse)').matches) {
      try {
        await navigator.share({ title: 'SkyOver', text, url })
        return
      } catch (e) {
        if (e?.name === 'AbortError') return
      }
    }
    try {
      await navigator.clipboard.writeText(url)
      setStatus('copied')
    } catch {
      setStatus(url)
    }
  }

  return (
    <div className="relative">
      <button onClick={share} title={t('share.button')} aria-label={t('share.button')}
        className="inline-flex items-center gap-1 rounded-lg border border-slate-700 p-2 text-slate-300 hover:bg-slate-800">
        {status === 'copied' ? <Check className="size-4 text-emerald-400" /> : <Share2 className="size-4" />}
      </button>
      <div role="status" aria-live="polite">
        {status === 'copied' && (
          <span className="absolute right-0 top-full z-[1100] mt-1 whitespace-nowrap rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-emerald-300 shadow-lg">
            {t('share.copied')}
          </span>
        )}
        {status && status !== 'copied' && (
          <div className="absolute right-0 top-full z-[1100] mt-1 w-72 rounded-lg border border-slate-700 bg-slate-900 p-2 text-xs shadow-lg">
            <div className="mb-1 text-slate-400">{t('share.manual')}</div>
            <input readOnly value={status} onFocus={(e) => e.target.select()} autoFocus
              className="w-full rounded border border-slate-700 bg-slate-950 px-1.5 py-1 text-slate-200" />
            <button onClick={() => setStatus(null)} className="mt-1 text-slate-400 underline">{t('share.close')}</button>
          </div>
        )}
      </div>
    </div>
  )
}
