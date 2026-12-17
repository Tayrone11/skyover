# SkyOver

Ad-free, login-free, real-time satellite and night-sky tracker. React + Vite + Tailwind CSS v4 + Leaflet + satellite.js.

```bash
npm install
npm run dev      # http://localhost:5173 (CelesTrak requests go through the Vite dev proxy)
npm run build    # static site in dist/
npm run preview
```

## How it works

- **Orbital data** (`src/lib/tle.js`): CelesTrak GP data in TLE format for `stations`, `visual`, `weather`, `starlink`.
  Tried in order: Vite dev proxy (`/api/celestrak`, dev/preview only) → CelesTrak directly (it sends CORS headers) →
  public CORS proxy. Cached in `localStorage` for 6 hours; if every source fails, the last cached copy is shown with a warning.
- **Propagation and passes** (`src/lib/orbit.js`): SGP4 via satellite.js for live lat/lon, altitude, speed, azimuth and elevation;
  ground track 45 min back and 90 min ahead; 48-hour pass prediction (30 s scan, horizon crossings bisected to ~1 s).
  Passes with peak elevation above 15° are kept. A pass is **visible** when, above 15°, the Sun is below -6° for the observer
  (civil twilight or darker) and the satellite is sunlit (satellite.js `shadowFraction`).
- **Viewing conditions** (`src/lib/weather.js`): Open-Meteo hourly cloud cover (total/low/mid/high) and visibility.
  Sky Score weights low and mid clouds more than thin high cloud: Clear / Partly Cloudy / Obscured.
- **Landmark Mode** (`src/config/landmarks.json`, `src/lib/landmarks.js`): bearings from your exact spot to each landmark
  are computed live, and pass directions become phrases like "SSW, just right of Mount Ararat".

## More features

- **Brightness:** each visible pass gets an estimated peak magnitude (`src/lib/brightness.js`), computed from the
  satellite's standard magnitude, its distance, and the Sun–satellite–observer phase angle. Known values: ISS, Tiangong, Hubble;
  Starlink and the "Brightest" group get a marked estimate; others show none rather than guess.
- **Calendar reminders:** every pass can be added to a calendar as an `.ics` file (10-minute reminder) or through Google Calendar.
- **7 languages:** English, Armenian, Russian, French, Spanish, German, Japanese (`src/i18n/locales/`). The app picks the browser's language when it can. Non-English text is a first draft that needs native review.
- **Landmarks worldwide:** outside hand-checked cities, Landmark Mode loads well-known peaks (within 120 km) and towers, monuments, churches, castles, stadiums and bridges (within 15 km) from Wikidata, ranked by how many Wikipedia editions cover them, spread around the horizon, named in your language, and cached for 30 days.
- **Installable:** web app manifest, icons and a small service worker (`public/sw.js`) that keeps the app shell available offline.
  Live data is never cached by the service worker.

## Tests

`npm test` runs Vitest: pass prediction (horizon crossings, peak, darkness/sunlight rules), landmark directions,
data loading and caching fallbacks, Sky Score, brightness, calendar export and translations.

## Adding landmarks for another city

Append an entry to `cities` in `src/config/landmarks.json`:

```json
{
  "id": "gyumri",
  "name": "Gyumri",
  "center": { "lat": 40.7894, "lon": 43.8475 },
  "radiusKm": 25,
  "minDistanceKm": 0.4,
  "landmarks": [{ "name": "Mount Aragats", "lat": 40.5328, "lon": 44.2047 }]
}
```

Landmark Mode activates when the observer is inside `radiusKm` of `center`. Yerevan coordinates come from Wikipedia.

## Components

`MapView`, `SkyDome`, `PassList`, `ConditionsBadge`, `LandmarkHelper`, `LocationBar`, `SatelliteInfo` in `src/components/`.
