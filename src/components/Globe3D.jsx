import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  WebGLRenderer, Scene, PerspectiveCamera, SphereGeometry, Mesh, ShaderMaterial, MeshBasicMaterial,
  CanvasTexture, BufferGeometry, BufferAttribute, Float32BufferAttribute, Points, PointsMaterial, Line,
  LineBasicMaterial, LineDashedMaterial, Vector3, Vector2, Raycaster, BackSide, AdditiveBlending,
  CatmullRomCurve3, TubeGeometry, Color, Sprite, SpriteMaterial, SRGBColorSpace,
} from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { drawEarth } from '../lib/earthTexture.js'
import { latLonToScene, satScene, orbitRing, passArc, sunDirection, groupPositions } from '../lib/globe.js'
import { useI18n } from '../i18n/core.js'

const MAX_DOTS = 12000
const LIT = new Color('#a5f3fc')
const SHADOW = new Color('#3b4a63')

const earthVertex = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormal;
  void main() {
    vUv = uv;
    vNormal = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`
const earthFragment = /* glsl */ `
  uniform sampler2D map;
  uniform vec3 sunDir;
  varying vec2 vUv;
  varying vec3 vNormal;
  void main() {
    vec3 c = texture2D(map, vUv).rgb;
    float d = dot(normalize(vNormal), sunDir);
    float day = smoothstep(-0.10, 0.10, d);
    vec3 night = c * 0.45 + vec3(0.0, 0.01, 0.03);
    vec3 lit = c * (0.80 + 0.45 * max(d, 0.0));
    gl_FragColor = vec4(mix(night, lit, day), 1.0);
  }`
const glowVertex = /* glsl */ `
  varying vec3 vN;
  void main() {
    vN = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`
const glowFragment = /* glsl */ `
  varying vec3 vN;
  void main() {
    float i = pow(max(0.0, 0.72 - dot(vN, vec3(0.0, 0.0, 1.0))), 3.0);
    gl_FragColor = vec4(0.35, 0.75, 1.0, 1.0) * i * 1.6;
  }`

function dotTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  grad.addColorStop(0, 'rgba(255,255,255,1)')
  grad.addColorStop(0.45, 'rgba(255,255,255,0.9)')
  grad.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 64, 64)
  const tex = new CanvasTexture(c)
  tex.colorSpace = SRGBColorSpace
  return tex
}

/** True when the Earth (unit sphere) blocks the view from `cam` to `p`. */
function hidden(cam, p) {
  const d = p.clone().sub(cam)
  const a = d.dot(d)
  const b = 2 * cam.dot(d)
  const c = cam.dot(cam) - 1
  const disc = b * b - 4 * a * c
  if (disc <= 0) return false
  const t = (-b - Math.sqrt(disc)) / (2 * a)
  return t > 0 && t < 0.999
}

function webglAvailable() {
  try {
    const c = document.createElement('canvas')
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')))
  } catch {
    return false
  }
}

/**
 * Interactive 3D Earth: real day/night, every satellite in the group (bright when sunlit),
 * the selected satellite's orbit, the arc of the chosen pass, and your line of sight to it.
 */
export default function Globe3D({ sats, sat, pass, observer, follow, onSelect }) {
  const { t } = useI18n()
  const hostRef = useRef(null)
  const satLabelRef = useRef(null)
  const youLabelRef = useRef(null)
  const propsRef = useRef({})
  const [supported] = useState(webglAvailable)
  useLayoutEffect(() => { propsRef.current = { sats, sat, pass, observer, follow, onSelect, changed: true } })

  useEffect(() => {
    if (!supported) return
    const host = hostRef.current
    const renderer = new WebGLRenderer({ antialias: true, powerPreference: 'low-power' })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.setClearColor('#05070d')
    renderer.domElement.style.touchAction = 'none'
    renderer.domElement.setAttribute('role', 'img')
    renderer.domElement.setAttribute('aria-label', t('globe.label'))
    host.prepend(renderer.domElement)

    const scene = new Scene()
    const camera = new PerspectiveCamera(40, 1, 0.01, 200)
    const disposables = []
    const keep = (...xs) => { disposables.push(...xs); return xs[0] }

    // Earth
    const earthTex = keep(new CanvasTexture(drawEarth(window.innerWidth < 700 ? 2048 : 4096)))
    earthTex.anisotropy = renderer.capabilities.getMaxAnisotropy()
    const earthMat = keep(new ShaderMaterial({ uniforms: { map: { value: earthTex }, sunDir: { value: new Vector3(1, 0, 0) } }, vertexShader: earthVertex, fragmentShader: earthFragment }))
    const earth = new Mesh(keep(new SphereGeometry(1, 128, 64)), earthMat)
    scene.add(earth)
    scene.add(new Mesh(keep(new SphereGeometry(1.07, 64, 32)), keep(new ShaderMaterial({ vertexShader: glowVertex, fragmentShader: glowFragment, side: BackSide, blending: AdditiveBlending, transparent: true, depthWrite: false }))))

    // Stars (fixed random field far away)
    const starPos = new Float32Array(1500 * 3)
    for (let i = 0; i < 1500; i++) {
      const u = Math.random() * 2 - 1
      const a = Math.random() * Math.PI * 2
      const r = Math.sqrt(1 - u * u) * 80
      starPos.set([r * Math.cos(a), u * 80, r * Math.sin(a)], i * 3)
    }
    const starGeo = keep(new BufferGeometry())
    starGeo.setAttribute('position', new BufferAttribute(starPos, 3))
    scene.add(new Points(starGeo, keep(new PointsMaterial({ color: '#64748b', size: 1.4, sizeAttenuation: false }))))

    // Whole group
    const dot = keep(dotTexture())
    const groupPos = new Float32Array(MAX_DOTS * 3)
    const groupCol = new Float32Array(MAX_DOTS * 3)
    const groupLit = new Uint8Array(MAX_DOTS)
    let groupIds = []
    const groupGeo = keep(new BufferGeometry())
    groupGeo.setAttribute('position', new BufferAttribute(groupPos, 3))
    groupGeo.setAttribute('color', new BufferAttribute(groupCol, 3))
    const groupPts = new Points(groupGeo, keep(new PointsMaterial({ size: 5, sizeAttenuation: false, vertexColors: true, map: dot, transparent: true, alphaTest: 0.2, depthWrite: false })))
    groupPts.frustumCulled = false
    scene.add(groupPts)

    // Selected satellite
    const selMesh = new Mesh(keep(new SphereGeometry(0.016, 16, 12)), keep(new MeshBasicMaterial({ color: '#fbbf24' })))
    const selHalo = new Sprite(keep(new SpriteMaterial({ map: dot, color: '#fbbf24', transparent: true, opacity: 0.45, depthWrite: false })))
    selHalo.scale.set(0.09, 0.09, 1)
    selMesh.add(selHalo)
    scene.add(selMesh)
    const ringGeo = keep(new BufferGeometry())
    const ring = new Line(ringGeo, keep(new LineBasicMaterial({ color: '#22d3ee', transparent: true, opacity: 0.7 })))
    scene.add(ring)
    let arcMesh = null
    const arcMat = keep(new MeshBasicMaterial({ color: '#fbbf24', transparent: true, opacity: 0.9 }))

    // You
    const you = new Mesh(keep(new SphereGeometry(0.014, 16, 12)), keep(new MeshBasicMaterial({ color: '#f59e0b' })))
    scene.add(you)
    const sightGeo = keep(new BufferGeometry())
    sightGeo.setAttribute('position', new Float32BufferAttribute([0, 0, 0, 0, 0, 0], 3))
    const sight = new Line(sightGeo, keep(new LineDashedMaterial({ color: '#fde68a', dashSize: 0.02, gapSize: 0.015 })))
    scene.add(sight)

    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enablePan = false
    controls.enableDamping = true
    controls.dampingFactor = 0.08
    controls.rotateSpeed = 0.5
    controls.minDistance = 1.25
    controls.maxDistance = 12
    const o = propsRef.current.observer
    camera.position.set(...latLonToScene(o.lat, o.lon)).multiplyScalar(3.1)
    camera.position.y += 0.4

    // State tracked across frames
    let last = { satId: null, passId: null, sats: null, obsKey: '', ringAt: 0, groupAt: 0, sunAt: 0 }
    const selPos = new Vector3()
    const youPos = new Vector3()

    function rebuildArc(p) {
      if (arcMesh) { scene.remove(arcMesh); arcMesh.geometry.dispose(); arcMesh = null }
      const { sat: s } = p
      if (!s || !p.pass) return
      const pts = passArc(s.satrec, p.pass).map((v) => new Vector3(...v))
      if (pts.length < 2) return
      arcMesh = new Mesh(new TubeGeometry(new CatmullRomCurve3(pts), pts.length * 2, 0.0045, 6, false), arcMat)
      scene.add(arcMesh)
    }

    // Redraw on demand: right away while the globe is being moved, otherwise 4 times a second
    // (plenty for satellites at this scale, and much kinder to phone batteries than 60 fps).
    let dirty = true
    let lastDraw = 0
    controls.addEventListener('change', () => { dirty = true })
    const resize = () => { dirty = true }

    function frame() {
      const moved = controls.update()
      const p = propsRef.current
      const now = new Date()
      const ms = now.getTime()
      if (!moved && !dirty && !p.changed && !p.follow && ms - lastDraw < 250) return
      p.changed = false
      dirty = false
      lastDraw = ms
      if (ms - last.sunAt > 30000) {
        earthMat.uniforms.sunDir.value.set(...sunDirection(now))
        last.sunAt = ms
      }
      const obsKey = `${p.observer.lat},${p.observer.lon}`
      if (obsKey !== last.obsKey) {
        youPos.set(...latLonToScene(p.observer.lat, p.observer.lon, 0.5))
        you.position.copy(youPos)
        last.obsKey = obsKey
        last.passId = undefined
      }
      // Group dots: every 2 s (5 s for very large groups).
      const every = p.sats.length > 3000 ? 5000 : 2000
      if (p.sats !== last.sats || ms - last.groupAt > every) {
        const list = p.sats.length > MAX_DOTS ? p.sats.slice(0, MAX_DOTS) : p.sats
        const ids = []
        const n = groupPositions(list, now, groupPos, groupLit, ids)
        for (let i = 0; i < n; i++) {
          const c = ids[i] === p.sat?.id ? SHADOW : groupLit[i] ? LIT : SHADOW
          groupCol[i * 3] = c.r; groupCol[i * 3 + 1] = c.g; groupCol[i * 3 + 2] = c.b
        }
        groupIds = ids
        groupGeo.setDrawRange(0, n)
        groupGeo.attributes.position.needsUpdate = true
        groupGeo.attributes.color.needsUpdate = true
        last.sats = p.sats
        last.groupAt = ms
      }
      // Selected satellite, its orbit and the pass arc.
      const s = p.sat
      if (s?.id !== last.satId || ms - last.ringAt > 60000) {
        const pts = s ? orbitRing(s.satrec, now) : []
        ringGeo.setAttribute('position', new Float32BufferAttribute(pts.flat(), 3))
        ring.visible = pts.length > 1
        last.ringAt = ms
        if (s?.id !== last.satId) last.groupAt = 0
        last.satId = s?.id
      }
      if ((p.pass?.id ?? null) !== last.passId) {
        rebuildArc(p)
        last.passId = p.pass?.id ?? null
      }
      const sp = s ? satScene(s.satrec, now) : null
      selMesh.visible = !!sp
      if (sp) selPos.set(...sp)
      selMesh.position.copy(selPos)

      // Line of sight when the satellite is above your horizon.
      const up = sp && selPos.clone().sub(youPos).dot(youPos.clone().normalize()) > 0
      sight.visible = !!up
      if (up) {
        const a = sightGeo.attributes.position
        a.setXYZ(0, youPos.x, youPos.y, youPos.z)
        a.setXYZ(1, selPos.x, selPos.y, selPos.z)
        a.needsUpdate = true
        sight.computeLineDistances()
      }

      if (p.follow && sp) {
        const dist = camera.position.length()
        const target = selPos.clone().normalize().multiplyScalar(dist)
        camera.position.lerp(target, 0.05).setLength(dist)
      }
      renderer.render(scene, camera)

      // HTML labels follow their 3D points and hide behind the Earth.
      const place = (el, v, show) => {
        if (!el) return
        const vis = show && !hidden(camera.position, v)
        el.style.display = vis ? 'block' : 'none'
        if (!vis) return
        const q = v.clone().project(camera)
        el.style.transform = `translate(${((q.x + 1) / 2) * host.clientWidth}px, ${((1 - q.y) / 2) * host.clientHeight}px)`
      }
      place(satLabelRef.current, selPos, !!sp)
      place(youLabelRef.current, youPos, true)
    }

    // Run only while on screen and the tab is visible (saves battery on phones).
    let onScreen = true
    const setLoop = () => renderer.setAnimationLoop(onScreen && document.visibilityState === 'visible' ? frame : null)
    const io = new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; setLoop() })
    io.observe(host)
    document.addEventListener('visibilitychange', setLoop)
    const fit = () => {
      const w = host.clientWidth
      const h = host.clientHeight
      renderer.setSize(w, h)
      camera.aspect = w / Math.max(h, 1)
      // Keep a 40° view across the narrow side, so the whole globe fits on tall phone screens too.
      camera.fov = camera.aspect >= 1 ? 40 : (2 * Math.atan(Math.tan((20 * Math.PI) / 180) / camera.aspect) * 180) / Math.PI
      camera.updateProjectionMatrix()
      resize()
    }
    fit() // size it now: ResizeObserver only reports after the next paint
    const ro = new ResizeObserver(fit)
    ro.observe(host)
    setLoop()

    // Tap a dot to select that satellite.
    const ray = new Raycaster()
    let down = null
    const onDown = (e) => { down = [e.clientX, e.clientY] }
    const onUp = (e) => {
      if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return
      const r = renderer.domElement.getBoundingClientRect()
      const ndc = new Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
      ray.setFromCamera(ndc, camera)
      ray.params.Points.threshold = 0.012 * camera.position.length()
      const earthHit = ray.intersectObject(earth)[0]?.distance ?? Infinity
      const hit = ray.intersectObject(groupPts).filter((h) => h.distance < earthHit).sort((a, b) => a.distanceToRay - b.distanceToRay)[0]
      if (hit && groupIds[hit.index]) propsRef.current.onSelect(groupIds[hit.index])
    }
    renderer.domElement.addEventListener('pointerdown', onDown)
    renderer.domElement.addEventListener('pointerup', onUp)

    return () => {
      renderer.setAnimationLoop(null)
      io.disconnect()
      ro.disconnect()
      document.removeEventListener('visibilitychange', setLoop)
      renderer.domElement.removeEventListener('pointerdown', onDown)
      renderer.domElement.removeEventListener('pointerup', onUp)
      controls.dispose()
      if (arcMesh) arcMesh.geometry.dispose()
      for (const d of disposables) d.dispose()
      renderer.dispose()
      renderer.domElement.remove()
    }
  }, [supported, t])

  if (!supported) {
    return <div className="flex h-full items-center justify-center p-4 text-center text-sm text-slate-400">{t('globe.noWebgl')}</div>
  }
  return (
    <div ref={hostRef} className="relative h-full w-full overflow-hidden bg-space-950">
      <div ref={satLabelRef} className="pointer-events-none absolute left-0 top-0 hidden">
        <span className="ml-3 -mt-2 block whitespace-nowrap rounded bg-space-950/80 px-1.5 py-0.5 text-xs font-medium text-amber-200">{sat?.name}</span>
      </div>
      <div ref={youLabelRef} className="pointer-events-none absolute left-0 top-0 hidden">
        <span className="ml-2.5 -mt-2 block whitespace-nowrap rounded bg-space-950/80 px-1.5 py-0.5 text-xs text-amber-300">{t('globe.you')}</span>
      </div>
      <div className="pointer-events-none absolute bottom-2 left-2 flex flex-wrap gap-x-3 gap-y-1 rounded-lg bg-space-950/75 px-2 py-1 text-[11px] text-slate-300">
        <span className="flex items-center gap-1"><span className="size-2 rounded-full bg-cyan-200" />{t('globe.sunlit')}</span>
        <span className="flex items-center gap-1"><span className="size-2 rounded-full bg-slate-600" />{t('globe.shadow')}</span>
        <span className="flex items-center gap-1"><span className="h-0.5 w-3 bg-cyan-400" />{t('globe.orbit')}</span>
        {pass && <span className="flex items-center gap-1"><span className="h-1 w-3 rounded bg-amber-400" />{t('globe.pass')}</span>}
      </div>
      <p className="pointer-events-none absolute bottom-2 right-2 hidden rounded-lg bg-space-950/75 px-2 py-1 text-[11px] text-slate-400 sm:block">{t('globe.hint')}</p>
    </div>
  )
}
