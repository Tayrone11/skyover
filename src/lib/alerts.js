/** Ask for notification permission; resolves true if we may notify. */
export async function enableNotifications() {
  if (!('Notification' in window)) return false
  if (Notification.permission === 'granted') return true
  if (Notification.permission === 'denied') return false
  try {
    return (await Notification.requestPermission()) === 'granted'
  } catch {
    return false
  }
}

/** Show a system notification, through the service worker where there is one (required on Android). */
export async function notify(title, body) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return false
  const options = { body, icon: `${import.meta.env.BASE_URL}icon-192.png`, badge: `${import.meta.env.BASE_URL}icon-192.png`, tag: 'skyover-pass' }
  try {
    const reg = await navigator.serviceWorker?.getRegistration?.()
    if (reg) {
      await reg.showNotification(title, options)
      return true
    }
    new Notification(title, options)
    return true
  } catch {
    return false
  } finally {
    navigator.vibrate?.([80, 60, 80])
  }
}

/** The next visible pass that has not ended yet. */
export function nextVisiblePass(passes, now) {
  return passes.find((p) => p.visible && p.visibleEnd.getTime() > now.getTime()) ?? null
}
