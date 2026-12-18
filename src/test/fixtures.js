// ISS element set from CelesTrak, epoch 2026-12-17 04:36 UTC.
export const ISS_TLE = `ISS (ZARYA)
1 25544U 98067A   26351.19178611  .00004312  00000+0  83758-4 0  9995
2 25544  51.6312 114.3483 0006960 137.4510 222.7020 15.49904956600122
CSS (TIANHE)
1 48274U 21035A   26351.21227624  .00011584  00000+0  14697-3 0  9997
2 48274  41.4699 289.6803 0005572  54.8558 305.2802 15.59286777321755
`
export const EPOCH = new Date('2026-12-17T05:00:00Z')
export const YEREVAN = { lat: 40.1872, lon: 44.5152, elevation: 1000 }

/** localStorage stand-in. Like the real one, stored keys show up in Object.keys(). */
export function memoryStorage() {
  const proto = {
    getItem(k) { return Object.prototype.hasOwnProperty.call(this, k) ? this[k] : null },
    setItem(k, v) { this[k] = String(v) },
    removeItem(k) { delete this[k] },
    clear() { for (const k of Object.keys(this)) delete this[k] },
  }
  return Object.create(proto)
}
