import { useEffect, useMemo, useRef } from 'react'
import { MapContainer, TileLayer, CircleMarker, Circle, Polygon, Polyline, Tooltip, useMap } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { gstime } from 'satellite.js'
import { groundTrack, subPoint } from '../lib/orbit.js'
import { nightPolygon, footprintRadiusM } from '../lib/terminator.js'

const MAX_GROUP_DOTS = 2500

/** Imperatively-managed canvas dots for every satellite in the group (fast for Starlink). */
function GroupDots({ sats, selectedId, now, onSelect }) {
  const map = useMap()
  const layerRef = useRef(null)
  const markersRef = useRef(new Map())
  const tick = Math.floor(now.getTime() / 5000) // refresh every 5 s

  useEffect(() => {
    const layer = L.layerGroup().addTo(map)
    layerRef.current = layer
    const markers = markersRef.current
    return () => {
      layer.remove()
      markers.clear()
    }
  }, [map])

  useEffect(() => {
    const layer = layerRef.current
    if (!layer) return
    const markers = markersRef.current
    const date = new Date(tick * 5000)
    const gmst = gstime(date)
    const list = sats.length > MAX_GROUP_DOTS ? sats.slice(0, MAX_GROUP_DOTS) : sats
    const seen = new Set()
    for (const sat of list) {
      if (sat.id === selectedId) continue
      const p = subPoint(sat.satrec, date, gmst)
      if (!p) continue
      seen.add(sat.id)
      let m = markers.get(sat.id)
      if (!m) {
        m = L.circleMarker(p, { radius: 2.5, color: '#94a3b8', weight: 0, fillOpacity: 0.7 })
          .bindTooltip(sat.name, { className: 'sat-tip', direction: 'top' })
          .on('click', () => onSelect(sat.id))
        m.addTo(layer)
        markers.set(sat.id, m)
      } else {
        m.setLatLng(p)
      }
    }
    for (const [id, m] of markers) {
      if (!seen.has(id)) {
        m.remove()
        markers.delete(id)
      }
    }
  }, [sats, selectedId, tick, onSelect])

  return null
}

function FollowSat({ position, follow }) {
  const map = useMap()
  useEffect(() => {
    if (follow && position) map.panTo(position, { animate: true })
  }, [follow, position, map])
  return null
}

export default function MapView({ observer, sat, state, sats, now, follow, onSelect }) {
  const trackTick = Math.floor(now.getTime() / 30000)
  const track = useMemo(
    () => (sat ? groundTrack(sat.satrec, new Date(trackTick * 30000)) : { past: [], future: [] }),
    [sat, trackTick],
  )
  const pos = state ? [state.lat, state.lon] : null
  const nightTick = Math.floor(now.getTime() / 60000)
  const night = useMemo(() => {
    const ring = nightPolygon(new Date(nightTick * 60000))
    // Copies left and right so the shading survives horizontal panning across the date line.
    return [-360, 0, 360].map((off) => ring.map(([la, lo]) => [la, lo + off]))
  }, [nightTick])

  return (
    <MapContainer
      center={[observer.lat, observer.lon]}
      zoom={2}
      minZoom={1}
      worldCopyJump
      preferCanvas
      className="h-full w-full"
      attributionControl
    >
      {/* Esri World Dark Gray Canvas: free, no API key (CARTO now requires one). */}
      <TileLayer
        url="https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}"
        attribution="Tiles &copy; Esri &mdash; Esri, HERE, Garmin, &copy; OpenStreetMap contributors"
        maxZoom={16}
      />
      <Polygon positions={night} interactive={false} pathOptions={{ stroke: false, fillColor: '#000814', fillOpacity: 0.45 }} />
      {state && (
        <Circle center={pos} radius={footprintRadiusM(state.altKm, 0)} interactive={false}
          pathOptions={{ color: '#22d3ee', weight: 1, opacity: 0.5, fillColor: '#22d3ee', fillOpacity: 0.06, dashArray: '3 5' }} />
      )}
      <GroupDots sats={sats} selectedId={sat?.id} now={now} onSelect={onSelect} />
      {track.past.map((seg, i) => (
        <Polyline key={`p${i}`} positions={seg} pathOptions={{ color: '#22d3ee', weight: 2, opacity: 0.35, dashArray: '4 6' }} />
      ))}
      {track.future.map((seg, i) => (
        <Polyline key={`f${i}`} positions={seg} pathOptions={{ color: '#22d3ee', weight: 2, opacity: 0.85 }} />
      ))}
      <CircleMarker center={[observer.lat, observer.lon]} radius={6} pathOptions={{ color: '#fbbf24', fillColor: '#fbbf24', fillOpacity: 0.9, weight: 2 }}>
        <Tooltip className="sat-tip" direction="top">{observer.name}</Tooltip>
      </CircleMarker>
      {pos && (
        <CircleMarker center={pos} radius={8} pathOptions={{ color: '#67e8f9', fillColor: '#06b6d4', fillOpacity: 1, weight: 3 }}>
          <Tooltip className="sat-tip" direction="top" permanent>{sat.name}</Tooltip>
        </CircleMarker>
      )}
      <FollowSat position={pos} follow={follow} />
    </MapContainer>
  )
}
