// Daily caps, idempotency, translation/speech cache and cost ledger.
//
// PHASE 0 LIMITATION (mock only): this store lives in server memory. On
// Vercel each serverless instance has its own memory and it is wiped on
// cold start, so caps, idempotency and the ledger reset and are not
// shared between instances. That is acceptable only because every call
// is mocked and costs nothing. The durable version is the migration in
// supabase/sarvam-phase0-usage.sql (written, NOT applied). The real
// provider refuses to run unless the store is durable.
import { DAILY_CAPS } from './config.js'

const DAY_MS = 24 * 60 * 60 * 1000
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000

// Caps reset at midnight India time.
export function indiaDayKey(nowMs) {
  return new Date(nowMs + IST_OFFSET_MS).toISOString().slice(0, 10)
}

// One idempotency key per user action: [A-Za-z0-9-], 16-64 chars.
export function isIdempotencyKey(value) {
  return typeof value === 'string' && /^[A-Za-z0-9-]{16,64}$/.test(value)
}

// cap name per api
export const CAP_FOR_API = Object.freeze({ stt: 'voice', translate: 'translate', tts: 'tts', document: 'documents' })

export function createMemoryUsageStore({ now = () => Date.now(), caps = DAILY_CAPS, maxLedger = 2000, maxCache = 500 } = {}) {
  const counts = new Map()
  const jobs = new Map()
  const cache = new Map()
  const ledger = []

  const prune = () => {
    const cutoff = now() - DAY_MS
    for (const [key, job] of jobs) if (job.at < cutoff) jobs.delete(key)
    const today = indiaDayKey(now())
    for (const key of counts.keys()) if (!key.endsWith(today)) counts.delete(key)
  }

  return {
    durable: false,
    kind: 'memory',

    // Decides what to do with one user action, atomically for this
    // instance. Never counts a replay; always counts a new job, success
    // or failure, so forced failures cannot be used to dodge the cap.
    begin({ userId, api, idempotencyKey, fingerprint }) {
      prune()
      const jobKey = `${userId}:${api}:${idempotencyKey}`
      const job = jobs.get(jobKey)
      if (job) {
        if (job.fingerprint !== fingerprint) return { kind: 'key_reused' }
        if (job.state === 'pending') return { kind: 'in_flight' }
        return { kind: 'replay', job }
      }
      const cap = caps[CAP_FOR_API[api]]
      const countKey = `${userId}:${api}:${indiaDayKey(now())}`
      const used = counts.get(countKey) || 0
      if (!(cap > 0) || used >= cap) return { kind: 'cap_reached', used, cap: cap || 0 }
      counts.set(countKey, used + 1)
      jobs.set(jobKey, { fingerprint, state: 'pending', at: now() })
      return { kind: 'started', used: used + 1, cap }
    },

    finish({ userId, api, idempotencyKey, ok, status, body }) {
      const jobKey = `${userId}:${api}:${idempotencyKey}`
      const job = jobs.get(jobKey)
      if (!job) return
      job.state = ok ? 'done' : 'failed'
      job.status = status
      job.body = body
    },

    usedToday(userId, api) {
      return counts.get(`${userId}:${api}:${indiaDayKey(now())}`) || 0
    },

    cacheGet(key) {
      if (!cache.has(key)) return undefined
      const value = cache.get(key)
      cache.delete(key)
      cache.set(key, value)
      return value
    },

    cacheSet(key, value) {
      cache.set(key, value)
      while (cache.size > maxCache) cache.delete(cache.keys().next().value)
    },

    // Ledger rows carry ids, counts, money and timing only: never text,
    // audio, transcripts or phone numbers.
    record(entry) {
      ledger.push(entry)
      if (ledger.length > maxLedger) ledger.splice(0, ledger.length - maxLedger)
    },

    ledgerSnapshot() {
      return ledger.map((row) => ({ ...row }))
    },
  }
}

let shared
export function sharedUsageStore() {
  if (!shared) shared = createMemoryUsageStore()
  return shared
}
