import { useEffect, useState, useCallback } from 'react'

/** Exposes the browser's "Install app" prompt (Chrome/Edge/Android) when available. */
export function useInstallPrompt() {
  const [event, setEvent] = useState(null)
  useEffect(() => {
    const onPrompt = (e) => { e.preventDefault(); setEvent(e) }
    const onInstalled = () => setEvent(null)
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])
  const prompt = useCallback(async () => {
    if (!event) return
    event.prompt()
    await event.userChoice.catch(() => null)
    setEvent(null)
  }, [event])
  return { available: !!event, prompt }
}
