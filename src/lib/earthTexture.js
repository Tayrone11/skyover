import { feature } from 'topojson-client'
import land from 'world-atlas/land-110m.json'

/**
 * Draws a stylised, dark equirectangular Earth (180°W at the left edge) onto a canvas:
 * Natural Earth coastlines (public domain) plus a faint 30° grid. No image downloads.
 */
export function drawEarth(width = 2048) {
  const height = width / 2
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  const X = (lon) => ((lon + 180) / 360) * width
  const Y = (lat) => ((90 - lat) / 180) * height

  const ocean = ctx.createLinearGradient(0, 0, 0, height)
  ocean.addColorStop(0, '#0b1a33')
  ocean.addColorStop(0.5, '#0d2242')
  ocean.addColorStop(1, '#0b1a33')
  ctx.fillStyle = ocean
  ctx.fillRect(0, 0, width, height)

  ctx.strokeStyle = 'rgba(125, 211, 252, 0.10)'
  ctx.lineWidth = width / 2048
  for (let lon = -180; lon <= 180; lon += 30) { ctx.beginPath(); ctx.moveTo(X(lon), 0); ctx.lineTo(X(lon), height); ctx.stroke() }
  for (let lat = -60; lat <= 60; lat += 30) { ctx.beginPath(); ctx.moveTo(0, Y(lat)); ctx.lineTo(width, Y(lat)); ctx.stroke() }

  const geo = feature(land, land.objects.land)
  ctx.beginPath()
  for (const f of geo.features) {
    const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates
    for (const poly of polys) {
      for (const ring of poly) {
        // Rings that cross the date line (Russia, Antarctica) are unwrapped into one continuous
        // shape and drawn again one world-width left and right, so the canvas edge cuts them cleanly.
        const pts = []
        let prev = null
        for (const [lon0, lat] of ring) {
          let lon = lon0
          if (prev !== null) while (lon - prev > 180) lon -= 360
          if (prev !== null) while (prev - lon > 180) lon += 360
          pts.push([lon, lat])
          prev = lon
        }
        // A ring around a pole (Antarctica) ends a full turn from where it started: close it via the pole.
        const span = pts.at(-1)[0] - pts[0][0]
        if (Math.abs(span) > 180) {
          const pole = pts.reduce((a, p) => a + p[1], 0) < 0 ? -90 : 90
          pts.push([pts.at(-1)[0], pole], [pts[0][0], pole])
        }
        for (const shift of [-360, 0, 360]) {
          pts.forEach(([lon, lat], i) => (i ? ctx.lineTo(X(lon + shift), Y(lat)) : ctx.moveTo(X(lon + shift), Y(lat))))
          ctx.closePath()
        }
      }
    }
  }
  ctx.fillStyle = '#1f4256'
  ctx.fill('evenodd')
  ctx.strokeStyle = 'rgba(103, 232, 249, 0.55)'
  ctx.lineWidth = (1.4 * width) / 2048
  ctx.stroke()
  return canvas
}
