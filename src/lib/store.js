/**
 * Tiny async key-value store on IndexedDB, for data too big for localStorage
 * (the Starlink list is ~1.8 MB of text, ~3.6 MB in localStorage's UTF-16, near its 5 MB cap).
 * Falls back to localStorage where IndexedDB is missing or blocked (some private modes).
 */
const DB = 'skyover'
const STORE = 'kv'
let dbPromise = null

function openDb() {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null)
  if (!dbPromise) {
    dbPromise = new Promise((resolve) => {
      try {
        const req = indexedDB.open(DB, 1)
        req.onupgradeneeded = () => req.result.createObjectStore(STORE)
        req.onsuccess = () => resolve(req.result)
        req.onerror = () => resolve(null)
        req.onblocked = () => resolve(null)
      } catch {
        resolve(null)
      }
    })
  }
  return dbPromise
}

function run(db, mode, fn) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode)
    const req = fn(tx.objectStore(STORE))
    tx.oncomplete = () => resolve(req?.result)
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error)
  })
}

const ls = {
  get(key) {
    try {
      const raw = localStorage.getItem(key)
      return raw == null ? undefined : JSON.parse(raw)
    } catch {
      return undefined
    }
  },
  set(key, value) {
    localStorage.setItem(key, JSON.stringify(value))
  },
  del(key) {
    try { localStorage.removeItem(key) } catch { /* ignore */ }
  },
}

export async function getItem(key) {
  const db = await openDb()
  if (db) {
    try {
      const v = await run(db, 'readonly', (s) => s.get(key))
      if (v !== undefined) return v
    } catch { /* fall through */ }
  }
  return ls.get(key) // also picks up entries saved by older versions of the app
}

export async function setItem(key, value) {
  const db = await openDb()
  if (db) {
    try {
      await run(db, 'readwrite', (s) => s.put(value, key))
      ls.del(key) // one copy is enough
      return true
    } catch { /* fall through */ }
  }
  try {
    ls.set(key, value)
    return true
  } catch {
    return false
  }
}

export async function removeItem(key) {
  const db = await openDb()
  if (db) {
    try { await run(db, 'readwrite', (s) => s.delete(key)) } catch { /* ignore */ }
  }
  ls.del(key)
}

/** For tests: forget the open connection. */
export function _reset() {
  dbPromise = null
}
