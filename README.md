# SkyOver

**See the ISS tonight, and exactly which landmark to look toward.**

[![Test and deploy](https://github.com/Tayrone11/skyover/actions/workflows/deploy.yml/badge.svg)](https://github.com/Tayrone11/skyover/actions/workflows/deploy.yml)
**Live app: [tayrone11.github.io/skyover](https://tayrone11.github.io/skyover/)** · free · no ads · no login · works on phones

![SkyOver](public/og-image.png)

## Why

Most satellite-tracking apps are full of ads, locked behind paywalls, or only say things like "rises at 145° SE",
which most people can't turn into a direction in the real world. SkyOver answers three questions at a glance:

1. **When** can I see it? The next pass that is actually visible to the naked eye.
2. **Is it worth going outside?** Cloud forecast and predicted brightness for that exact moment.
3. **Where do I look?** "Appears north, just right of the Cascade, about 2 fists above the horizon."

| Tonight card (phone) | Sky dome, passes and landmarks |
|---|---|
| <img src="docs/mobile-tonight-en.png" width="320" alt="Tonight card showing the next visible ISS pass"> | <img src="docs/desktop-dome-passes-en.png" width="520" alt="Sky dome, pass list and landmark bearings"> |

## Features

- **Live tracking** of space stations, the brightest satellites, weather satellites and Starlink (CelesTrak data),
  or **any satellite** by name or NORAD catalog number,
  with position, altitude, speed, and a 45-minute-back / 90-minute-ahead ground track on a dark map.
- **Visible-pass prediction** for the next 48 hours: only passes above 15° where *you* are in darkness
  (Sun below −6°) while the satellite is still in sunlight. Every number describes the part you can actually see.
- **Landmark directions** instead of bare compass degrees. Yerevan uses a hand-checked list (TV Tower, Cascade,
  Mother Armenia, Mount Ararat…). Everywhere else, well-known landmarks come from Wikidata automatically
  (tested in Paris, Tokyo and Toronto: Eiffel Tower, Mount Fuji, CN Tower…).
- **Sky Score** (Clear / Partly Cloudy / Obscured) from Open-Meteo's hourly low/mid/high cloud and visibility forecast.
- **Brightness** estimate (magnitude) for each visible pass.
- **Sky dome**: a radar-style view of the sky with the pass arc, its visible part, start/peak/end times, the Moon and bright planets (checked against a full ephemeris to within 0.5°), and landmark ticks on the horizon.
- **Best passes in the next 24 hours** across every satellite in the group, computed in a Web Worker and ranked by brightness.
- **Tonight strip**: sunset, the dark-sky window, sunrise and the Moon's phase for your location.
- **Day/night map** with the satellite's visibility circle (where on Earth it is above the horizon right now).
- **3D globe** (three.js, loaded only when opened): spin and zoom the Earth with real day and night, every satellite in the group (bright when sunlit, grey in Earth's shadow), the selected satellite's orbit, the arc of the chosen pass and your line of sight to it. Tap a dot to pick a satellite; full screen on phones.
- **Up right now**: the satellites you could see this minute, brightest first.
- **Share links** that open the same place and satellite (rounded to ~1 km, and a GPS fix is never named).
- **Point your phone**: on phones, the compass and tilt sensors guide you ("turn right 40°, raise 20°") until the back camera faces the satellite or where it will appear.
- **Heads-up banner and reminders**: a banner when the satellite is about to appear, and an optional notification 5 minutes before.
- **First-time guide**: five short steps for people who have never looked for a satellite.
- **Calendar reminders** (.ics file or Google Calendar) with a 10-minute alert.
- **7 languages**: English, Armenian, Russian, French, Spanish, German and Japanese.
- **Installable** on phones as an app, with an offline app shell.
- **Private by design**: no accounts, no ads, no analytics. Location and settings stay in your browser.

## How it works

```
CelesTrak TLEs ──► satellite.js (SGP4) ──► position, look angles, ground track
                                       └─► pass search: 30 s scan + 1 s bisection of horizon crossings
                                           └─► per-point checks: Sun altitude (observer dark?) + Earth shadow (satellite lit?)
Open-Meteo hourly clouds ──► Sky Score at each pass's best moment
Hand-checked JSON / Wikidata SPARQL ──► landmark bearings ──► "just left of Mount Ararat"
```

Everything is computed in the browser; there is no backend. Data is cached locally (orbits 6 h, landmarks 30 days)
so the app is fast and polite to the free services it uses. If a source fails, the app falls back to its last saved copy
and says so instead of breaking.

## Testing

`npm test` runs 50+ automated tests (Vitest): horizon crossings are within seconds of a brute-force scan, peaks match a
1-second scan, "visible" is never claimed in daylight or Earth's shadow, landmark bearings (e.g. Mount Ararat is SSW of
Yerevan, ~57 km), cache and fallback behaviour, cloud scoring, brightness, calendar export, and that every language has
every string.

`npm run smoke` serves the production build, opens it in headless Chrome in all 7 languages with every outside
service answered from fixtures, and fails on any console error, missing core UI or untranslated text.
GitHub Actions runs lint, tests, build and the smoke test on every push before deploying.

## Run it locally

```bash
npm install
npm run dev     # http://localhost:5173
npm test
npm run build   # static site in dist/
npm run smoke   # end-to-end check of dist/ (needs Chrome; set CHROME_PATH if it isn't found)
```

## Project structure

```
src/
  components/   MapView, SkyDome, PassList, TonightCard, ConditionsBadge, LandmarkHelper, …
  lib/          tle (fetch + cache), orbit (SGP4, passes), brightness, weather, landmarks, worldLandmarks, calendar
  i18n/         translations (locales/*.js) and formatting helpers
  config/       landmarks.json (hand-checked city landmarks)
  test/         Vitest suites
```

### Add landmarks for your city

Append a city to `src/config/landmarks.json` (name, center, radius, and landmarks with lat/lon; optional `name_<lang>`
translations). Hand-checked lists take priority over Wikidata inside their radius.

### Help translate

Non-English translations are first drafts. Corrections from native speakers are very welcome:
edit `src/i18n/locales/<lang>.js` and open a pull request.

## Credits

Orbital data [CelesTrak](https://celestrak.org) · propagation [satellite.js](https://github.com/shashwatak/satellite-js) ·
weather [Open-Meteo](https://open-meteo.com) · landmarks [Wikidata](https://www.wikidata.org) ·
map tiles Esri, © OpenStreetMap contributors · icons [Lucide](https://lucide.dev).

## License

[MIT](LICENSE) © 2026 Tayrone11
