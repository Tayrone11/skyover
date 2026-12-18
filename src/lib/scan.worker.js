import { scanVisiblePasses } from './scan.js'

self.onmessage = (e) => {
  const { key, entries, observer, start, hours, group, now, trains } = e.data
  try {
    const results = scanVisiblePasses(entries, observer, { start, hours, group, now, trains })
    self.postMessage({ key, results })
  } catch (err) {
    self.postMessage({ key, error: String(err?.message ?? err) })
  }
}
