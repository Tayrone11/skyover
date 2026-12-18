const RAD = Math.PI / 180

/**
 * Where the phone's back camera points, from DeviceOrientation angles (degrees).
 * alpha must be compass-referenced (alpha = 0 when the top of a flat phone points north).
 * Uses the W3C Z-X'-Y'' rotation; the back camera looks along the device's -z axis.
 */
export function cameraDirection(alpha, beta, gamma) {
  const a = alpha * RAD, b = beta * RAD, g = gamma * RAD
  const vx = -Math.cos(a) * Math.sin(g) - Math.sin(a) * Math.sin(b) * Math.cos(g) // east
  const vy = -Math.sin(a) * Math.sin(g) + Math.cos(a) * Math.sin(b) * Math.cos(g) // north
  const vz = -Math.cos(b) * Math.cos(g) // up
  const az = ((Math.atan2(vx, vy) / RAD) + 360) % 360
  const el = Math.asin(Math.max(-1, Math.min(1, vz))) / RAD
  return { az, el }
}

/** Compass-referenced alpha from an orientation event, or null if the device has no usable compass. */
export function compassAlpha(e) {
  if (typeof e.webkitCompassHeading === 'number' && !Number.isNaN(e.webkitCompassHeading)) return (360 - e.webkitCompassHeading) % 360 // iOS
  if (e.absolute && typeof e.alpha === 'number') return e.alpha // Android deviceorientationabsolute
  return null
}

/** How to move the phone from `aim` to `target`: signed degrees (turn > 0 = right, raise > 0 = up). */
export function guidance(aim, target) {
  const turn = ((target.az - aim.az + 540) % 360) - 180
  const raise = target.el - aim.el
  const c = Math.sin(aim.el * RAD) * Math.sin(target.el * RAD) + Math.cos(aim.el * RAD) * Math.cos(target.el * RAD) * Math.cos((target.az - aim.az) * RAD)
  const off = Math.acos(Math.max(-1, Math.min(1, c))) / RAD
  return { turn, raise, off, onTarget: off < 8 }
}

/** Show the button only where a compass is plausible: touch devices with orientation events. */
export const pointerSupported = () =>
  typeof window !== 'undefined' && 'DeviceOrientationEvent' in window && window.matchMedia?.('(pointer: coarse)').matches

/** iOS asks for motion permission, and only from a tap. Resolves true when we may listen. */
export async function requestOrientationPermission() {
  const D = window.DeviceOrientationEvent
  if (typeof D?.requestPermission !== 'function') return true
  try {
    return (await D.requestPermission()) === 'granted'
  } catch {
    return false
  }
}
