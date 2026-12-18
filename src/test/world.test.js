import { describe, it, expect } from 'vitest'
import { parseRows, selectLandmarks } from '../lib/worldLandmarks.js'

const row = (id, name, lon, lat, links, peak) => ({
  item: { value: `http://www.wikidata.org/entity/${id}` },
  label: { value: name },
  coord: { value: `Point(${lon} ${lat})` },
  links: { value: String(links) },
  ...(peak ? { peak: { value: '1' } } : {}),
})
const paris = { lat: 48.8566, lon: 2.3522 }

describe('Wikidata landmarks', () => {
  const rows = [
    row('Q243', 'Eiffel Tower', 2.2945, 48.8584, 180),
    row('Q243', 'Eiffel Tower', 2.2946, 48.8585, 180), // duplicate coordinate
    row('Q19675', 'Louvre', 2.3376, 48.8611, 170),
    row('Q1', 'Venus de Milo', 2.3377, 48.8610, 90), // inside the Louvre: same spot
    row('Q2', 'Next door', 2.3523, 48.8567, 50), // 10 m away: useless as a direction
    row('Q191', 'Sacré-Cœur', 2.3431, 48.8867, 120),
    row('Q3', 'Far peak', 2.9, 48.0, 40, true),
    { item: { value: 'x/Q4' }, coord: { value: 'Point(2 48)' }, links: { value: '5' } }, // no label
  ]

  it('dedupes items and skips unlabeled ones', () => {
    const list = parseRows(rows)
    expect(list.map((l) => l.id)).toEqual(['Q243', 'Q19675', 'Q1', 'Q2', 'Q191', 'Q3'])
    expect(list.find((l) => l.id === 'Q3').kind).toBe('mountain')
  })

  it('keeps well-known, distinct directions only', () => {
    const chosen = selectLandmarks(parseRows(rows), paris).map((l) => l.name)
    expect(chosen).toContain('Eiffel Tower')
    expect(chosen).toContain('Louvre')
    expect(chosen).toContain('Sacré-Cœur')
    expect(chosen).toContain('Far peak')
    expect(chosen).not.toContain('Venus de Milo')
    expect(chosen).not.toContain('Next door')
  })
})

describe('towns as fallback landmarks', () => {
  const at = { lat: 40.3, lon: 44.36 } // countryside north-west of Yerevan
  const row = (id, name, lat, lon, links, extra = {}) => ({
    item: { value: `http://www.wikidata.org/entity/${id}` }, label: { value: name }, coord: { value: `Point(${lon} ${lat})` }, links: { value: String(links) }, ...extra,
  })
  const town = { town: { value: '1' } }
  const rows = [
    row('Q1', 'Ashtarak', 40.299, 44.362, 60, town), // the town you are in: too close to be a reference
    row('Q2', 'Yerevan', 40.18, 44.51, 300, town),
    row('Q3', 'Vagharshapat', 40.17, 44.29, 80, town),
    row('Q4', 'Aparan', 40.59, 44.36, 40, town),
    row('Q5', 'Saghmosavank', 40.38, 44.4, 20),
    row('Q6', 'Talin', 40.39, 43.87, 30, town),
    row('Q7', 'Byurakan', 40.34, 44.27, 25, town),
  ]
  it('marks towns and uses them to fill gaps', () => {
    const list = parseRows(rows)
    expect(list.find((l) => l.name === 'Aparan').kind).toBe('town')
    const chosen = selectLandmarks(list, at)
    expect(chosen[0].name).toBe('Saghmosavank') // sights first
    expect(chosen.map((l) => l.name)).toContain('Yerevan')
    expect(chosen.map((l) => l.name)).not.toContain('Ashtarak')
  })
  it('adds only a couple of towns where sights are plentiful', () => {
    const sights = Array.from({ length: 10 }, (_, i) => row(`S${i}`, `Sight ${i}`, at.lat + 0.05 * Math.cos(i * 0.6), at.lon + 0.05 * Math.sin(i * 0.6), 50))
    const chosen = selectLandmarks(parseRows([...sights, ...rows]), at)
    expect(chosen.filter((l) => l.kind === 'town').length).toBeLessThanOrEqual(2)
  })
})
