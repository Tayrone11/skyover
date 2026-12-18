import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import { RefreshCw, Landmark, LocateFixed, AlertTriangle, Loader2, Download, Languages, Info, WifiOff, Globe, Map as MapIcon, Maximize2, Minimize2 } from 'lucide-react'
import AboutDialog from './components/AboutDialog.jsx'
import TonightStrip from './components/TonightStrip.jsx'
import ShareButton from './components/ShareButton.jsx'
import BestPasses from './components/BestPasses.jsx'
import UpNow from './components/UpNow.jsx'
import { upNow, UP_NOW_LIMIT } from './lib/upNow.js'
import PassAlert from './components/PassAlert.jsx'
import Guide from './components/Guide.jsx'
import { enableNotifications, notify, nextVisiblePass } from './lib/alerts.js'
import { parseShareParams, clearShareParams } from './lib/share.js'
import LocationBar from './components/LocationBar.jsx'
import { DEFAULT_LOCATION } from './config/defaults.js'
import SkyDome from './components/SkyDome.jsx'
import PassList from './components/PassList.jsx'
import ConditionsBadge from './components/ConditionsBadge.jsx'
import TonightCard from './components/TonightCard.jsx'
import LandmarkHelper from './components/LandmarkHelper.jsx'
import SatelliteInfo, { SatellitePicker } from './components/SatelliteInfo.jsx'
import { GROUPS, parseSearchGroup } from './lib/tle.js'
import { useNow, useTleGroup, useConditions, useOnline, useGroupScan } from './lib/hooks.js'
import { satState, toGeodetic, predictPasses, sunElevation } from './lib/orbit.js'
import { visibleBodies } from './lib/planets.js'
import { standardMagnitude } from './lib/brightness.js'
import { useInstallPrompt } from './lib/install.js'
import { useI18n } from './i18n/core.js'
import { cityFor, landmarkBearings } from './lib/landmarks.js'
import { selectLandmarks } from './lib/worldLandmarks.js'
import { useWorldLandmarks } from './lib/hooks.js'
import { LANGUAGES } from './i18n/strings.js'

// Leaflet is the biggest dependency; load it after the first paint so the Tonight card shows sooner.
const MapView = lazy(() => import('./components/MapView.jsx'))
const Globe3D = lazy(() => import('./components/Globe3D.jsx'))
const VIEW_KEY = 'skyover:view'

const PREFS_KEY = 'skyover:prefs'
const GUIDE_KEY = 'skyover:guideSeen'
const ISS_ID = '25544'

function loadPrefs() {
  let saved = {}
  try {
    saved = JSON.parse(localStorage.getItem(PREFS_KEY)) ?? {}
  } catch { /* ignore */ }
  // A shared link (?lat=&lon=&g=&sat=) wins over saved settings for this visit.
  const shared = parseShareParams(window.location.search)
  return { ...saved, ...shared, saved, shared }
}

export default function App() {
  const { t, time, dir, lang, setLang } = useI18n()
  const install = useInstallPrompt()
  const [initial] = useState(loadPrefs)
  const [location, setLocation] = useState(initial.location ?? DEFAULT_LOCATION)
  const [group, setGroup] = useState(initial.group ?? 'stations')
  const [landmarkMode, setLandmarkMode] = useState(initial.landmarkMode ?? true)
  const [visibleOnly, setVisibleOnly] = useState(initial.visibleOnly ?? true)
  const [follow, setFollow] = useState(false)
  const [view, setView] = useState(() => { try { return localStorage.getItem(VIEW_KEY) === 'globe' ? 'globe' : 'map' } catch { return 'map' } })
  const chooseView = (v) => { setView(v); setExpanded(false); try { localStorage.setItem(VIEW_KEY, v) } catch { /* private mode */ } }
  const [expanded, setExpanded] = useState(false)
  useEffect(() => {
    if (!expanded) return
    const onKey = (e) => { if (e.key === 'Escape') setExpanded(false) }
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = '' }
  }, [expanded])
  const [selectedSatId, setSelectedSatId] = useState(initial.satId ?? ISS_ID)
  const [selectedPassId, setSelectedPassId] = useState(null)
  const [aboutOpen, setAboutOpen] = useState(false)
  const [guideOpen, setGuideOpen] = useState(() => {
    try { return !localStorage.getItem(GUIDE_KEY) } catch { return true }
  })
  const closeGuide = () => {
    setGuideOpen(false)
    try { localStorage.setItem(GUIDE_KEY, '1') } catch { /* ignore */ }
  }
  const openGuide = () => {
    setGuideOpen(true)
    requestAnimationFrame(() => document.getElementById('guide')?.scrollIntoView({ behavior: 'smooth', block: 'center' }))
  }

  useEffect(clearShareParams, [])

  useEffect(() => {
    try {
      // Opening a friend's link must not replace your own saved place: values that still
      // come straight from the link are saved as they were before it.
      const own = (key, value) => (initial.shared[key] !== undefined && value === initial.shared[key] ? initial.saved[key] : value)
      localStorage.setItem(PREFS_KEY, JSON.stringify({
        location: own('location', location), group: own('group', group), landmarkMode, visibleOnly, satId: own('satId', selectedSatId),
      }))
    } catch { /* ignore */ }
  }, [location, group, landmarkMode, visibleOnly, selectedSatId, initial])

  const now = useNow(1000)
  const online = useOnline()
  const [tle, refreshTle] = useTleGroup(group)
  const conditions = useConditions(location)
  // Coming back online after a failed load: try again without making the user press Retry.
  const tleFailed = tle.status === 'error' || !!tle.warning
  useEffect(() => {
    if (online && tleFailed) refreshTle()
  }, [online]) // eslint-disable-line react-hooks/exhaustive-deps
  const timeZone = conditions.status === 'ready' ? conditions.data.timezone : undefined

  const sat = useMemo(() => {
    if (!tle.sats.length) return null
    return tle.sats.find((s) => s.id === selectedSatId) ?? tle.sats.find((s) => s.id === ISS_ID) ?? tle.sats[0]
  }, [tle.sats, selectedSatId])

  const observerGd = useMemo(() => toGeodetic(location), [location])
  const state = useMemo(() => (sat ? satState(sat.satrec, now, observerGd) : null), [sat, now, observerGd])
  // Everything visible this minute; every 10 s is plenty (satellites move ~1° in that time).
  const upTick = Math.floor(now.getTime() / 10000)
  const up = useMemo(() => upNow(tle.sats, observerGd, new Date(upTick * 10000), group), [tle.sats, observerGd, upTick, group])
  // Moon and bright planets on the dome help people find their bearings; they move slowly, so once a minute is enough.
  const minuteTick = Math.floor(now.getTime() / 60000)
  const bodies = useMemo(() => {
    const at = new Date(minuteTick * 60000)
    return visibleBodies(at, location, sunElevation(at, observerGd))
  }, [minuteTick, location, observerGd])

  // Recompute passes every 10 minutes (and on satellite/location change).
  const passTick = Math.floor(now.getTime() / 600000)
  const stdMag = useMemo(() => (sat ? standardMagnitude(sat, group) : null), [sat, group])
  const passStartMs = passTick * 600000 - 15 * 60000
  const scan = useGroupScan(tle.sats, group, location, passStartMs, passTick * 600000)
  const passes = useMemo(() => {
    if (!sat) return []
    const start = new Date(passStartMs)
    return predictPasses(sat.satrec, location, { start, hours: 48, standardMag: stdMag?.mag ?? null }).filter((p) => p.setTime.getTime() > passTick * 600000)
  }, [sat, location, passTick, passStartMs, stdMag])

  const domePass = useMemo(() => {
    const t = now.getTime()
    return passes.find((p) => p.id === selectedPassId)
      ?? passes.find((p) => p.riseTime <= t && p.setTime >= t)
      ?? passes.find((p) => p.visible)
      ?? passes[0]
      ?? null
  }, [passes, selectedPassId, now])

  // Reminders: remembered by satellite + start time (pass ids can shift by a second between recomputes).
  const [reminder, setReminder] = useState(null) // { satId, start, fired, blocked }
  const remindPass = async (pass) => {
    if (reminder && reminder.satId === sat?.id && Math.abs(reminder.start - pass.visibleStart) < 60000) {
      setReminder(null)
      return
    }
    const allowed = await enableNotifications()
    setReminder({ satId: sat?.id, start: pass.visibleStart.getTime(), fired: false, blocked: !allowed })
  }
  const remindedPass = reminder && reminder.satId === sat?.id
    ? passes.find((p) => p.visible && Math.abs(p.visibleStart - reminder.start) < 60000) ?? null
    : null
  const nextPass = nextVisiblePass(passes, now)

  const city = useMemo(() => cityFor(location), [location])
  // Hand-checked city lists win; everywhere else, landmarks come from Wikidata.
  const world = useWorldLandmarks(location, lang, landmarkMode && !city)
  const landmarks = useMemo(
    () => (city ? landmarkBearings(location, city) : selectLandmarks(world.list, location)),
    [location, city, world.list],
  )
  const landmarkSource = city ? 'curated' : world.status

  useEffect(() => {
    if (!reminder || reminder.fired || !remindedPass) return
    if (remindedPass.visibleStart.getTime() - now.getTime() > 5 * 60000) return
    setReminder((r) => ({ ...r, fired: true }))
    notify(t('alert.notifTitle', { sat: sat?.name ?? '' }), t('alert.notifBody', { dir: dir(remindedPass.visibleStartAz, landmarks, landmarkMode) }))
  }, [reminder, remindedPass, now, sat, t, dir, landmarks, landmarkMode])

  // What the phone pointer aims at: the satellite itself if it is up, else where the next pass appears.
  const pointerTarget = useMemo(() => {
    const name = sat?.name ?? ''
    if (state && state.el > 0) return { az: state.az, el: state.el, label: t('point.now', { sat: name }) }
    if (!domePass) return null
    const first = domePass.visible ? domePass.path.find((p) => p.visible) : null
    if (first) return { az: first.az, el: first.el, label: t('point.appears', { sat: name, time: time(domePass.visibleStart, timeZone) }) }
    return { az: domePass.riseAz, el: 0, label: t('point.rises', { sat: name, time: time(domePass.riseTime, timeZone) }) }
  }, [state, domePass, sat, t, time, timeZone])

  const selectSat = useCallback((id) => { setSelectedSatId(id); setSelectedPassId(null) }, [])
  const pickPass = (satId, passId) => {
    setSelectedSatId(satId)
    setSelectedPassId(passId)
    document.getElementById('sky-dome')?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' })
  }
  const search = parseSearchGroup(group)
  const groupName = search ? t('group.search', { q: `${search.kind === 'cat' ? '#' : ''}${search.value}` }) : t(`group.${group}`)
  const changeGroup = (g) => { setGroup(g); setSelectedPassId(null) }

  const dataAge = tle.fetchedAt ? Math.round((now.getTime() - tle.fetchedAt) / 60000) : null

  return (
    <div className="mx-auto flex min-h-full max-w-6xl flex-col gap-3 p-3 sm:p-4">
      <header className="flex flex-wrap items-center gap-2">
        <h1 className="mr-auto flex items-center gap-2 text-xl font-bold tracking-tight">
          <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" className="size-7" />
          <span>Sky<span className="text-cyan-400">Over</span></span>
        </h1>
        <select value={group} onChange={(e) => changeGroup(e.target.value)} aria-label={t('header.group')}
          className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-sm focus:border-cyan-500 focus:outline-none">
          {GROUPS.map((g) => <option key={g.id} value={g.id}>{t(`group.${g.id}`)}</option>)}
          {search && <option value={group}>{groupName}</option>}
        </select>
        <button onClick={refreshTle} title={t('header.refresh')} aria-label={t('header.refresh')}
          className="rounded-lg border border-slate-700 p-2 text-slate-300 hover:bg-slate-800">
          <RefreshCw className={`size-4 ${tle.status === 'loading' ? 'animate-spin' : ''}`} />
        </button>
        <button onClick={() => setLandmarkMode((m) => !m)} title={t('header.landmarks')} aria-pressed={landmarkMode}
          className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-sm ${landmarkMode ? 'border-amber-500/50 text-amber-300' : 'border-slate-700 text-slate-400'}`}>
          <Landmark className="size-4" /> <span className="hidden sm:inline">{t('header.landmarks')}</span>
        </button>
        <label className="relative inline-flex items-center rounded-lg border border-slate-700 text-sm text-slate-300 hover:bg-slate-800" title={t('header.language')}>
          <Languages className="pointer-events-none absolute left-2 size-4" />
          <select value={lang} onChange={(e) => setLang(e.target.value)} aria-label={t('header.language')}
            className="appearance-none bg-transparent py-1.5 pl-8 pr-2 focus:outline-none">
            {LANGUAGES.map((l) => <option key={l.id} value={l.id} lang={l.id} className="bg-slate-900">{l.name}</option>)}
          </select>
        </label>
        <ShareButton location={location} group={group} satId={sat?.id} satName={sat?.name}
          placeName={location.nameKey === 'loc.mine' ? `${location.lat.toFixed(2)}, ${location.lon.toFixed(2)}` : location.nameKey ? t(location.nameKey) : location.name} />
        <button onClick={() => setAboutOpen(true)} title={t('about.open')} aria-label={t('about.open')}
          className="rounded-lg border border-slate-700 p-2 text-slate-300 hover:bg-slate-800">
          <Info className="size-4" />
        </button>
        {install.available && (
          <button onClick={install.prompt} aria-label={t('header.install')} title={t('header.install')}
            className="inline-flex items-center gap-1 rounded-lg bg-cyan-600 px-2 py-1.5 text-sm font-medium text-white hover:bg-cyan-500">
            <Download className="size-4" /> <span className="hidden sm:inline">{t('header.install')}</span>
          </button>
        )}
      </header>

      <PassAlert pass={nextPass} now={now} satName={sat?.name} landmarks={landmarks} landmarkMode={landmarkMode}
        onShow={() => { setSelectedPassId(nextPass.id); document.getElementById('sky-dome')?.scrollIntoView({ behavior: 'smooth', block: 'center' }) }} />
      <LocationBar location={location} onChange={(l) => { setLocation(l); setSelectedPassId(null) }} />
      <TonightStrip location={location} now={now} timeZone={timeZone} />

      {!online && (
        <div role="status" className="flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 p-2 text-xs text-slate-300">
          <WifiOff className="size-4 shrink-0 text-slate-400" /> {t('net.offline')}
        </div>
      )}
      {tle.status === 'loading' && !tle.sats.length && (
        <div className="flex items-center gap-2 rounded-xl border border-slate-800 p-3 text-sm text-slate-400">
          <Loader2 className="size-4 animate-spin" /> {t('tle.loading')}
        </div>
      )}
      {tle.status === 'error' && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-200">
          <div className="flex items-center gap-2 font-medium"><AlertTriangle className="size-4" /> {t(tle.error)}</div>
          {tle.details?.length > 0 && <div className="mt-1 text-xs text-amber-200/70">{tle.details.join(' · ')}</div>}
          {tle.error === 'tle.notFound'
            ? <button onClick={() => changeGroup('stations')} className="mt-2 rounded-lg border border-amber-500/40 px-3 py-1 text-xs hover:bg-amber-500/10">{t('group.stations')}</button>
            : <button onClick={refreshTle} className="mt-2 rounded-lg border border-amber-500/40 px-3 py-1 text-xs hover:bg-amber-500/10">{t('tle.retry')}</button>}
        </div>
      )}
      {tle.info && (
        <div role="status" className="flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 p-2 text-xs text-slate-300">
          <Info className="size-4 shrink-0 text-cyan-400" /> {t(tle.info, { n: Math.max(1, Math.round((now.getTime() - tle.fetchedAt) / 60000)) })}
        </div>
      )}
      {tle.warning && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-2 text-xs text-amber-200">
          <AlertTriangle className="size-4" /> {t(tle.warning)}
        </div>
      )}

      <SatellitePicker sats={tle.sats} selectedId={sat?.id} onSelect={selectSat}
        onFind={(g) => { setGroup(g); setSelectedSatId(null); setSelectedPassId(null) }} />
      {tle.sats.length > 0 && (
        <>
          <TonightCard passes={passes} conditions={conditions} now={now} timeZone={timeZone} satName={sat?.name}
            landmarks={landmarks} landmarkMode={landmarkMode} onSelect={setSelectedPassId}
            magEstimated={stdMag?.estimated} location={location} reminder={reminder} onRemind={remindPass}
            alternative={scan.results.find((r) => r.satId !== sat?.id && !r.docked.includes(sat?.name))} onPickAlternative={pickPass} />
          {guideOpen && <Guide onClose={closeGuide} />}
          <SatelliteInfo sat={sat} state={state} />
        </>
      )}

      <div className={expanded ? 'fixed inset-0 z-[2000] overflow-hidden bg-space-950' : 'relative h-[45vh] min-h-72 overflow-hidden rounded-xl border border-slate-800'}>
        <Suspense fallback={<div className="flex h-full items-center justify-center text-slate-500"><Loader2 className="size-5 animate-spin" /></div>}>
          {view === 'globe'
            ? <Globe3D sats={tle.sats} sat={sat} pass={domePass} observer={location} follow={follow} onSelect={selectSat} />
            : <MapView observer={location} sat={sat} state={state} sats={tle.sats} now={now} follow={follow} onSelect={selectSat} />}
        </Suspense>
        <div role="group" aria-label={`${t('view.map')} / ${t('view.globe')}`} className="absolute left-1/2 top-2 z-[1000] flex -translate-x-1/2 overflow-hidden rounded-lg border border-slate-700 bg-slate-900/80 text-xs backdrop-blur">
          {[['map', MapIcon, t('view.map')], ['globe', Globe, t('view.globe')]].map(([v, Icon, label]) => (
            <button key={v} onClick={() => chooseView(v)} aria-pressed={view === v}
              className={`inline-flex items-center gap-1 px-2.5 py-1 font-medium ${view === v ? 'bg-cyan-500/25 text-cyan-100' : 'text-slate-300 hover:bg-slate-800'}`}>
              <Icon className="size-3.5" /> {label}
            </button>
          ))}
        </div>
        <button onClick={() => setFollow((f) => !f)} title={t('map.follow')}
          className={`absolute right-2 top-2 z-[1000] inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs backdrop-blur ${follow ? 'border-cyan-500/50 bg-cyan-500/20 text-cyan-200' : 'border-slate-700 bg-slate-900/80 text-slate-300'}`}>
          <LocateFixed className="size-3.5" /> {t('map.follow')}
        </button>
        {view === 'globe' && (
          <button onClick={() => setExpanded((x) => !x)} title={expanded ? t('globe.shrink') : t('globe.expand')} aria-label={expanded ? t('globe.shrink') : t('globe.expand')}
            className="absolute right-2 top-11 z-[1000] rounded-lg border border-slate-700 bg-slate-900/80 p-1.5 text-slate-300 backdrop-blur hover:bg-slate-800">
            {expanded ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
          </button>
        )}
      </div>

      <div className="grid items-start gap-3 lg:grid-cols-[22rem_1fr]">
        <div className="flex flex-col gap-3">
          <section id="sky-dome" className="rounded-xl border border-slate-800 bg-space-900/80 p-3">
            <div className="mb-1 flex items-center justify-between">
              <h2 className="text-sm font-semibold">{t('dome.title')}</h2>
              <span className="flex items-center gap-1 text-xs text-slate-400">{t('dome.now')} <ConditionsBadge conditions={conditions} date={now} /></span>
            </div>
            <SkyDome state={state} pass={domePass} landmarks={landmarks} landmarkMode={landmarkMode} timeZone={timeZone} satName={sat?.name} bodies={bodies} />
          </section>
          <LandmarkHelper source={landmarkSource} landmarks={landmarks} landmarkMode={landmarkMode} state={state} satName={sat?.name} pointerTarget={pointerTarget} />
        </div>
        <div className="flex flex-col gap-3">
          {tle.sats.length > 0 && (
            <UpNow result={up} tooMany={tle.sats.length > UP_NOW_LIMIT} selectedId={sat?.id} landmarks={landmarks} landmarkMode={landmarkMode}
              onPick={(id) => { selectSat(id); document.getElementById('sky-dome')?.scrollIntoView({ behavior: 'smooth', block: 'center' }) }} />
          )}
          <PassList passes={passes} now={now} conditions={conditions} timeZone={timeZone}
            selectedId={domePass?.id} onSelect={setSelectedPassId}
            visibleOnly={visibleOnly} onToggleVisible={() => setVisibleOnly((v) => !v)}
            landmarks={landmarks} landmarkMode={landmarkMode} computing={tle.status === 'loading' && !tle.sats.length}
            satName={sat?.name} magEstimated={stdMag?.estimated} location={location} />
          <BestPasses scan={scan} groupName={groupName} now={now} timeZone={timeZone} conditions={conditions}
            selectedPassId={domePass?.id} onPick={pickPass} />
        </div>
      </div>

      <footer className="pb-4 pt-2 text-center text-xs text-slate-500">
        {t('footer.data')}{tle.source ? ` (${t('footer.age', { src: t(`src.${tle.source}`), n: dataAge ?? 0 })})` : ''} · {t('footer.weather')}
        {conditions.status === 'error' && <span className="text-amber-400/80"> · {t(conditions.error)}</span>}
        {conditions.status === 'ready' && conditions.data.stale && <span className="text-amber-400/80"> · {t('wx.stale')}</span>}
        {' '}· {t('footer.free')}
        {' '}· <button onClick={openGuide} className="underline hover:text-slate-400">{t('guide.open')}</button>
        {' '}· <button onClick={() => setAboutOpen(true)} className="underline hover:text-slate-400">{t('about.open')}</button>
      </footer>
      <AboutDialog open={aboutOpen} onClose={() => setAboutOpen(false)} />
    </div>
  )
}
