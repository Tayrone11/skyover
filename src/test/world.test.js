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
