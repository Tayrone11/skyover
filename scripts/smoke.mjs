// End-to-end smoke test: serves the production build, loads it in headless Chrome with
// every outside service answered from fixtures, and fails on any console error, page error,
// missing core UI or untranslated key, in every language.
//
//   npm run build && npm run smoke        (CHROME_PATH=/path/to/chrome to override)
import fs from 'node:fs'
import { preview } from 'vite'
import puppeteer from 'puppeteer-core'

const FAKE_NOW = Date.parse('2026-12-17T15:30:00Z') // fixture TLE epoch is 2026-12-17
const tle = fs.readFileSync(new URL('./fixtures/tle.txt', import.meta.url), 'utf8')
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64')
const hour0 = Math.floor(FAKE_NOW / 3600000) * 3600
const hours = [...Array(72)].map((_, i) => hour0 - 12 * 3600 + i * 3600)
const meteo = {
  timezone: 'Asia/Yerevan',
  hourly: { time: hours, cloud_cover: hours.map(() => 10), cloud_cover_low: hours.map(() => 0), cloud_cover_mid: hours.map(() => 5), cloud_cover_high: hours.map(() => 10), visibility: hours.map(() => 30000) },
}
const LANGS = ['en', 'hy', 'ru', 'fr', 'es', 'de', 'ja']
const RAW_KEY = /\b(tonight|pass|dome|look|loc|sat|header|tle|wx|share|find|about|moon|group|map|footer|dir|cal|mag|src|globe|view|up)\.[a-zA-Z_]{2,}\b/

const chrome = process.env.CHROME_PATH
  ?? ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/opt/pw-browsers/chromium'].find((p) => fs.existsSync(p))
if (!chrome) throw new Error('No Chrome found; set CHROME_PATH')

const server = await preview({ preview: { port: 4317, strictPort: false }, logLevel: 'warn' })
const base = server.resolvedUrls.local[0]
const browser = await puppeteer.launch({ executablePath: chrome, args: ['--no-sandbox', '--enable-unsafe-swiftshader'] })
const failures = []

async function openPage(lang, query = '', { outage = false } = {}) {
  // A fresh profile for the outage check, so nothing cached by earlier pages hides the failure.
  const page = outage ? await (await browser.createBrowserContext()).newPage() : await browser.newPage()
  const problems = []
  // GL driver performance notes come from headless Chrome's software renderer, not from the app.
  page.on('console', (m) => { if ((m.type() === 'error' || m.type() === 'warn') && !m.text().includes('GL Driver Message')) problems.push(`${m.type()}: ${m.text()}`) })
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`))
  await page.setRequestInterception(true)
  page.on('request', (r) => {
    const u = r.url()
    const cors = { 'Access-Control-Allow-Origin': '*' }
    if (u.startsWith(base) || u.startsWith('data:')) return r.continue()
    if (outage) return r.respond({ status: 503, contentType: 'text/plain', headers: cors, body: 'Service Unavailable' })
    if (u.includes('gp.php')) return r.respond({ status: 200, contentType: 'text/plain', headers: cors, body: tle })
    if (u.includes('api.open-meteo.com')) return r.respond({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(meteo) })
    if (u.includes('arcgisonline')) return r.respond({ status: 200, contentType: 'image/png', headers: cors, body: png })
    if (u.includes('query.wikidata.org')) return r.respond({ status: 200, contentType: 'application/json', headers: cors, body: '{"results":{"bindings":[]}}' })
    problems.push(`unexpected request: ${u}`)
    return r.respond({ status: 204, headers: cors, body: '' })
  })
  await page.evaluateOnNewDocument((l, fake) => {
    localStorage.setItem('skyover:lang', l)
    const offset = fake - Date.now()
    const RealDate = Date
    globalThis.Date = class extends RealDate {
      constructor(...a) { if (a.length === 0) super(RealDate.now() + offset); else super(...a) }
      static now() { return RealDate.now() + offset }
    }
  }, lang, FAKE_NOW)
  await page.setViewport({ width: 390, height: 844 })
  await page.goto(base + query, { waitUntil: 'networkidle0' })
  await new Promise((r) => setTimeout(r, 1500))
  return { page, problems }
}

function check(name, cond, detail = '') {
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`)
  if (!cond) failures.push(name)
}

try {
  for (const lang of LANGS) {
    const { page, problems } = await openPage(lang)
    const info = await page.evaluate(() => ({
      text: document.body.innerText,
      htmlLang: document.documentElement.lang,
      dome: !!document.querySelector('svg[role=img]'),
      map: !!document.querySelector('.leaflet-container'),
      passes: document.querySelectorAll('ul.divide-y > li').length,
      best: document.querySelectorAll('#best-passes li').length,
      upNow: !!document.querySelector('#up-now h2'),
    }))
    check(`[${lang}] html lang set`, info.htmlLang.startsWith(lang), info.htmlLang)
    check(`[${lang}] satellite loaded`, info.text.includes('ISS (ZARYA)'))
    check(`[${lang}] sky dome and map render`, info.dome && info.map)
    check(`[${lang}] passes listed`, info.passes > 0, `${info.passes} passes`)
    check(`[${lang}] "up right now" section renders`, info.upNow)
    check(`[${lang}] group scan (web worker) lists best passes`, info.best > 0, `${info.best} rows`)
    const raw = info.text.match(RAW_KEY)
    check(`[${lang}] no untranslated keys`, !raw, raw?.[0])
    check(`[${lang}] no console errors`, problems.length === 0, problems.slice(0, 3).join(' | '))
    await page.close()
  }

  {
    const { page, problems } = await openPage('en')
    const before = await page.$eval('#sat-info h2', (e) => e.innerText)
    const target = await page.$$eval('#best-passes li button', (bs) => {
      const b = bs.find((x) => !x.innerText.includes('ISS'))
      return b ? b.innerText.split('\n')[0] : null
    })
    if (target) {
      await page.evaluate((name) => [...document.querySelectorAll('#best-passes li button')].find((x) => x.innerText.startsWith(name)).click(), target)
      await new Promise((r) => setTimeout(r, 500))
      const after = await page.$eval('#sat-info h2', (e) => e.innerText)
      check('picking a best pass selects that satellite', after.includes(target), `${before} -> ${after}`)
    }
    check('best passes: no console errors', problems.length === 0, problems.slice(0, 3).join(' | '))
    await page.close()
  }

  {
    const { page, problems } = await openPage('en')
    const click = (label) => page.evaluate((l) => [...document.querySelectorAll('button')].find((b) => b.innerText.trim() === l).click(), label)
    await click('3D')
    await page.waitForSelector('canvas[role="img"]', { timeout: 15000 }).catch(() => {})
    await new Promise((r) => setTimeout(r, 1500))
    const globe = await page.evaluate(() => {
      const c = document.querySelector('canvas[role="img"]')
      return { canvas: !!c && c.width > 0, legend: /Orbit/.test(document.body.innerText), label: c?.getAttribute('aria-label') ?? '' }
    })
    check('3D globe opens and draws', globe.canvas, globe.label)
    check('3D globe shows its legend', globe.legend)
    await click('Map')
    await new Promise((r) => setTimeout(r, 1000))
    check('switching back to the map works', await page.$('.leaflet-container') !== null)
    check('3D globe: no console errors', problems.length === 0, problems.slice(0, 3).join(' | '))
    await page.close()
  }

  {
    // Every outside service down: the app must explain, not crash.
    const { page, problems } = await openPage('en', '', { outage: true })
    await new Promise((r) => setTimeout(r, 6000)) // let retries finish
    const text = await page.evaluate(() => document.body.innerText)
    check('outage: explains that orbital data could not load', /Could not load orbital data/.test(text))
    check('outage: offers a retry', /Try again/.test(text))
    check('outage: still shows Tonight sun/moon times', /Sunset/.test(text))
    const real = problems.filter((m) => !/Failed to load resource|503/.test(m))
    check('outage: no page errors', real.length === 0, real.slice(0, 3).join(' | '))
    await page.close()
  }

  const { page, problems } = await openPage('en', '?lat=48.86&lon=2.35&place=Paris%2C+France&sat=48274')
  const shared = await page.evaluate(() => ({ text: document.body.innerText, search: location.search }))
  check('share link opens the shared place', shared.text.includes('Paris, France'))
  check('share link selects the shared satellite', shared.text.includes('CSS (TIANHE)'))
  check('share params are cleared from the address bar', shared.search === '', shared.search)
  const savedAfter = await page.evaluate(() => JSON.parse(localStorage.getItem('skyover:prefs') || '{}'))
  check("a shared link does not overwrite the visitor's saved place", !savedAfter.location || !/Paris/.test(savedAfter.location.name), savedAfter.location?.name)
  check('share link: no console errors', problems.length === 0, problems.slice(0, 3).join(' | '))
} finally {
  await browser.close()
  await new Promise((r) => server.httpServer.close(r))
}

if (failures.length) {
  console.error(`\n${failures.length} smoke check(s) failed`)
  process.exit(1)
}
console.log('\nAll smoke checks passed')
