// Browser helpers for /api/sarvam/*. Safe for client components: no
// secrets, no provider code. Every call has a time limit, sends the
// signed-in user's token, uses a fresh idempotency key per user action
// and is never retried automatically.
import { supabase } from '../supabaseClient'

export const CLIENT_TIMEOUT_MS = 30_000

export function newActionKey() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID()
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`
}

async function accessToken() {
  if (!supabase) return ''
  const { data } = await supabase.auth.getSession()
  return data?.session?.access_token || ''
}

const FRIENDLY = {
  timeout: 'This took too long. Your typed text is safe. Please try again.',
  network: 'We could not connect. Please check your internet connection and try again.',
  too_large: 'The recording must be 5 MB or smaller.',
}

async function call(path, { method = 'POST', body, json } = {}) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), CLIENT_TIMEOUT_MS)
  try {
    const token = await accessToken()
    const headers = { Authorization: `Bearer ${token}` }
    if (json !== undefined) headers['Content-Type'] = 'application/json'
    const response = await fetch(path, {
      method,
      headers,
      body: json !== undefined ? JSON.stringify(json) : body,
      cache: 'no-store',
      signal: controller.signal,
    })
    const data = await response.json().catch(() => ({}))
    if (!response.ok) {
      if (response.status === 413) return { ok: false, code: 'audio_too_large', error: FRIENDLY.too_large }
      return { ok: false, code: data?.code || `http_${response.status}`, error: data?.error || FRIENDLY.network }
    }
    return { ok: true, data }
  } catch (error) {
    if (error?.name === 'AbortError') return { ok: false, code: 'client_timeout', error: FRIENDLY.timeout }
    return { ok: false, code: 'network_error', error: FRIENDLY.network }
  } finally {
    clearTimeout(timer)
  }
}

let statusPromise
export function getSarvamStatus() {
  if (!statusPromise) {
    statusPromise = call('/api/sarvam/status', { method: 'GET' }).then((result) => {
      if (!result.ok) statusPromise = undefined
      return result.ok ? result.data : { active: false }
    })
  }
  return statusPromise
}

export function transcribeVoice({ blob, fileName, languageCode, durationSeconds, consent }) {
  const form = new FormData()
  form.append('audio', blob, fileName || 'voice-brief')
  form.append('languageCode', languageCode)
  form.append('durationSeconds', String(durationSeconds))
  form.append('consent', consent ? 'yes' : 'no')
  form.append('idempotencyKey', newActionKey())
  return call('/api/sarvam/transcribe', { body: form })
}

export function translateText({ source, target }) {
  return call('/api/sarvam/translate', { json: { source, target, idempotencyKey: newActionKey() } })
}

export function listenText({ source, language = 'original' }) {
  return call('/api/sarvam/listen', { json: { source, language, idempotencyKey: newActionKey() } })
}
