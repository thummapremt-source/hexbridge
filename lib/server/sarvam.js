// Sarvam Phase 0 server logic for /api/sarvam/*. SERVER ONLY.
//
// Every request: signed-in user (Supabase token checked with Supabase),
// role from the user's own profile, flags + kill switch, then ownership
// by fetching the text AS THE USER (row-level security decides), then
// idempotency + daily cap, provider call with a time limit, and a cost
// ledger row. No service key. Models and limits are fixed here, never
// taken from the request.
//
// Logs and ledger rows carry ids, counts, money, timing and codes only:
// never tokens, keys, transcripts, message text, audio or phone numbers.
//
// Kept free of Next.js imports so it can be tested with a mocked fetch.
import { createHash, randomUUID } from 'node:crypto'
import {
  CONSENT_TEXT, DEMO_TRANSCRIPT_BANNER, LANGUAGES, LIMITS, RATES_RS_EXCL_GST,
  SARVAM_MODELS, TARGET_LANGUAGES, TRANSCRIPT_LABEL, estimateRs, readFlags,
} from '../sarvam/config.js'
import { detectLanguage, getProvider, speechCacheKey, translationCacheKey } from '../sarvam/providers.js'
import { isIdempotencyKey, sharedUsageStore } from '../sarvam/usage.js'
import { validateAudio } from '../sarvam/audio.js'
import { maskPhones } from '../sarvam/phone.js'
import { sanitiseSuggestions } from '../sarvam/suggestions.js'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const MESSAGES = {
  server_not_configured: 'Voice and translation are not available right now.',
  session_invalid: 'Your session has expired. Please sign in again.',
  auth_unreachable: 'We could not verify your sign-in right now. Please try again.',
  auth_timeout: 'Signing in took too long to confirm. Please try again.',
  rate_limited: 'Too many requests. Please wait a minute.',
  profile_unavailable: 'We could not check your account right now. Please try again.',
  role_not_allowed: 'This feature is not available for your account.',
  sarvam_off: 'Voice and translation are not available right now. You can type instead.',
  ledger_not_ready: 'Voice and translation are not available right now. You can type instead.',
  provider_disabled: 'Voice and translation are not available right now. You can type instead.',
  bad_request: 'Something was missing from the request. Please try again.',
  idempotency_key_missing: 'Something was missing from the request. Please try again.',
  idempotency_key_reused: 'This request was already sent with different details. Please try again.',
  in_progress: 'This is still being processed. Please wait.',
  daily_cap: 'You have reached today\'s limit for this feature. You can type instead, or try again tomorrow.',
  consent_required: 'Please agree to the voice conversion note before sending a recording.',
  language_not_supported: 'Please choose a supported language.',
  audio_too_large: 'The recording must be 5 MB or smaller.',
  audio_too_small: 'The recording is too short or empty. Please record again.',
  audio_type_not_allowed: 'Please upload a WAV, WebM, OGG, MP3 or M4A recording.',
  audio_duration_missing: 'We could not read the length of the recording. Please record again.',
  audio_too_long: 'Recordings can be up to 3 minutes long.',
  audio_duration_implausible: 'The recording length does not match the file. Please record again.',
  audio_unreadable: 'We could not read this recording. Please record again.',
  text_missing: 'There is no text to translate yet.',
  text_too_long: 'This text is too long for one request. Please shorten it.',
  invalid_source: 'This text is not available.',
  not_found: 'This text is not available.',
  not_owner: 'This text is not available.',
  not_participant: 'This text is not available.',
  lookup_failed: 'We could not load this text right now. Please try again.',
  lookup_timeout: 'Loading this text took too long. Please try again.',
  translate_first: 'Please translate the text first, then listen.',
  provider_timeout: 'This took too long. Your typed text is safe. Please try again.',
  provider_failed: 'This did not work this time. Your typed text is safe. Please try again.',
  unexpected_error: 'Something went wrong. Please try again.',
}

export function sarvamMessage(code) {
  return MESSAGES[code] || MESSAGES.unexpected_error
}

const NO_STORE = { 'Cache-Control': 'no-store' }
const sha256 = (value) => createHash('sha256').update(value).digest('hex')
const isTimeout = (error) => error?.name === 'TimeoutError' || error?.name === 'AbortError'

function fail(log, stage, code, status, extra = {}) {
  log.error('[sarvam]', JSON.stringify({ stage, code, status, ...extra }))
  return { status, headers: NO_STORE, body: { error: sarvamMessage(code), code } }
}
const okResult = (body) => ({ status: 200, headers: NO_STORE, body })

function defaults(deps = {}) {
  return {
    env: deps.env || process.env,
    config: deps.config || {},
    fetchImpl: deps.fetchImpl || fetch,
    store: deps.store || sharedUsageStore(),
    provider: deps.provider || null,
    now: deps.now || (() => Date.now()),
    log: deps.log || console,
    rateLimit: deps.rateLimit || (() => true),
    timeoutMs: deps.timeoutMs || LIMITS.providerTimeoutMs,
  }
}

const userHeaders = (config, token) => ({ apikey: config.anonKey, Authorization: `Bearer ${token || ''}` })

// Auth + role + flags. Returns { ctx } or { error }.
async function prelude(token, d, { roles, needActive = true }) {
  const { supabaseUrl, anonKey } = d.config
  if (!supabaseUrl || !anonKey) return { error: fail(d.log, 'config', 'server_not_configured', 503) }
  if (!token) return { error: fail(d.log, 'auth', 'session_invalid', 401, { reason: 'no_token' }) }

  let user
  try {
    const response = await d.fetchImpl(`${supabaseUrl}/auth/v1/user`, {
      headers: userHeaders(d.config, token),
      cache: 'no-store',
      signal: AbortSignal.timeout(LIMITS.authTimeoutMs),
    })
    if (!response.ok) return { error: fail(d.log, 'auth', 'session_invalid', 401, { upstream: response.status }) }
    user = await response.json().catch(() => null)
  } catch (error) {
    return { error: isTimeout(error) ? fail(d.log, 'auth', 'auth_timeout', 504) : fail(d.log, 'auth', 'auth_unreachable', 502) }
  }
  if (!user?.id || !UUID.test(user.id)) return { error: fail(d.log, 'auth', 'session_invalid', 401, { reason: 'no_user' }) }
  if (!d.rateLimit(user.id)) return { error: fail(d.log, 'rate_limit', 'rate_limited', 429) }

  let role = null
  try {
    const response = await d.fetchImpl(
      `${supabaseUrl}/rest/v1/profiles?id=eq.${encodeURIComponent(user.id)}&select=role`,
      { headers: userHeaders(d.config, token), cache: 'no-store', signal: AbortSignal.timeout(LIMITS.authTimeoutMs) },
    )
    if (!response.ok) return { error: fail(d.log, 'role', 'profile_unavailable', 502, { upstream: response.status }) }
    const rows = await response.json().catch(() => [])
    role = Array.isArray(rows) && typeof rows[0]?.role === 'string' ? rows[0].role : null
  } catch (error) {
    return { error: fail(d.log, 'role', 'profile_unavailable', isTimeout(error) ? 504 : 502) }
  }
  if (!roles.includes(role)) return { error: fail(d.log, 'role', 'role_not_allowed', 403, { role: role || 'none' }) }

  const flags = readFlags(d.env)
  if (needActive && !flags.active) return { error: fail(d.log, 'flags', 'sarvam_off', 503, { reason: flags.reason }) }
  const provider = d.provider || getProvider(flags, d.env)
  if (needActive && provider.requiresDurableLedger && !d.store.durable) {
    return { error: fail(d.log, 'ledger', 'ledger_not_ready', 503) }
  }
  return { ctx: { user, role, token, flags, provider } }
}

function ledgerRow(d, ctx, { api, model, units, unitType, projectId, startedAt, status, idempotencyKey }) {
  const row = {
    request_id: randomUUID(),
    api,
    model,
    provider: ctx.provider.name,
    units,
    unit_type: unitType,
    // Billable outcomes only. A timeout may still be billed upstream.
    estimated_rs_excl_gst: ['ok', 'provider_timeout', 'provider_failed'].includes(status) ? estimateRs(api, units) : 0,
    estimate_label: RATES_RS_EXCL_GST.label,
    user_id: ctx.user.id,
    project_id: projectId || null,
    latency_ms: Math.max(0, d.now() - startedAt),
    status,
    idempotency_key: idempotencyKey || null,
    created_at: new Date(d.now()).toISOString(),
  }
  d.store.record(row)
  d.log.info('[sarvam-ledger]', JSON.stringify(row))
  return row
}

function withTimeout(promise, ms) {
  let timer
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(Object.assign(new Error('provider timed out'), { name: 'TimeoutError' })), ms)
  })
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer))
}

// One billable job: idempotency + cap + time limit + ledger.
async function runJob(d, ctx, job) {
  const { api, idempotencyKey, fingerprint } = job
  const startedAt = d.now()
  const base = { api, model: job.model, units: job.units, unitType: job.unitType, projectId: job.projectId, startedAt, idempotencyKey }
  if (!isIdempotencyKey(idempotencyKey)) return fail(d.log, 'input', 'idempotency_key_missing', 400, { api })

  const begun = d.store.begin({ userId: ctx.user.id, api, idempotencyKey, fingerprint })
  if (begun.kind === 'key_reused') return fail(d.log, 'idempotency', 'idempotency_key_reused', 409, { api })
  if (begun.kind === 'in_flight') return fail(d.log, 'idempotency', 'in_progress', 409, { api })
  if (begun.kind === 'replay') {
    ledgerRow(d, ctx, { ...base, units: 0, status: 'replay' })
    return { status: begun.job.status, headers: NO_STORE, body: { ...begun.job.body, replay: true } }
  }
  if (begun.kind === 'cap_reached') {
    ledgerRow(d, ctx, { ...base, units: 0, status: 'cap_reached' })
    return fail(d.log, 'cap', 'daily_cap', 429, { api, cap: begun.cap })
  }

  try {
    const body = await withTimeout(Promise.resolve().then(job.call), d.timeoutMs)
    ledgerRow(d, ctx, { ...base, status: 'ok' })
    d.store.finish({ userId: ctx.user.id, api, idempotencyKey, ok: true, status: 200, body })
    return okResult(body)
  } catch (error) {
    let code = 'provider_failed'
    let status = 502
    if (error?.code === 'provider_disabled') { code = 'provider_disabled'; status = 503 }
    else if (isTimeout(error)) { code = 'provider_timeout'; status = 504 }
    ledgerRow(d, ctx, { ...base, status: code })
    const result = fail(d.log, 'provider', code, status, { api })
    // The same key returns this same failure: no blind retries. A new
    // attempt is a new user action with a new key and counts again.
    d.store.finish({ userId: ctx.user.id, api, idempotencyKey, ok: false, status, body: result.body })
    return result
  }
}

// ---- status ---------------------------------------------------------------

export async function handleStatus({ token, deps }) {
  const d = defaults(deps)
  const { ctx, error } = await prelude(token, d, { roles: ['homeowner', 'designer', 'admin'], needActive: false })
  if (error) return error
  const { flags } = ctx
  return okResult({
    active: flags.active,
    demo: flags.active && ctx.provider.demo,
    voice: flags.active && ctx.role === 'homeowner',
    translate: flags.active,
    showPoweredBy: flags.showPoweredBy,
    consentText: CONSENT_TEXT,
    transcriptLabel: TRANSCRIPT_LABEL,
    demoBanner: DEMO_TRANSCRIPT_BANNER,
    maxSeconds: LIMITS.voiceMaxSeconds,
    maxBytes: LIMITS.voiceMaxBytes,
    languages: LANGUAGES,
    targets: TARGET_LANGUAGES,
  })
}

// ---- voice brief ----------------------------------------------------------

// input may be a function so the upload is read only after sign-in,
// role and flags have passed.
export async function handleTranscribe({ token, input = {}, deps }) {
  const d = defaults(deps)
  const { ctx, error } = await prelude(token, d, { roles: ['homeowner'] })
  if (error) return error
  if (typeof input === 'function') {
    try {
      input = (await input()) || {}
    } catch (readError) {
      return fail(d.log, 'input', readError?.code === 'audio_too_large' ? 'audio_too_large' : 'bad_request', readError?.code === 'audio_too_large' ? 413 : 400)
    }
  }

  if (input.consent !== 'yes') return fail(d.log, 'input', 'consent_required', 400)
  if (!LANGUAGES.some((l) => l.code === input.languageCode)) return fail(d.log, 'input', 'language_not_supported', 400)
  const audio = input.audio || {}
  const check = validateAudio({ bytes: audio.bytes, size: audio.size, mimeType: audio.mimeType, durationSeconds: input.durationSeconds })
  if (!check.ok) return fail(d.log, 'input', check.code, check.code === 'audio_too_large' ? 413 : 400)

  const seconds = Math.ceil(check.seconds)
  const fingerprint = sha256(`stt|${input.languageCode}|${seconds}|${sha256(audio.bytes)}`)
  return runJob(d, ctx, {
    api: 'stt',
    model: SARVAM_MODELS.stt,
    units: seconds,
    unitType: 'seconds',
    projectId: null,
    idempotencyKey: input.idempotencyKey,
    fingerprint,
    call: async () => {
      const out = await ctx.provider.transcribe({ bytes: audio.bytes, format: check.format, seconds, languageCode: input.languageCode })
      // Audio is not kept: nothing here stores audio.bytes.
      const original = maskPhones(out.original)
      const english = maskPhones(out.english)
      return {
        original: original.text,
        english: english.text,
        languageCode: out.languageCode,
        suggestions: sanitiseSuggestions(out.suggestions),
        phonesHidden: original.count + english.count > 0,
        demo: Boolean(out.demo),
        seconds,
      }
    },
  })
}

// ---- text lookups (ownership) --------------------------------------------

async function lookup(d, ctx, path) {
  try {
    const response = await d.fetchImpl(`${d.config.supabaseUrl}/rest/v1/${path}`, {
      headers: userHeaders(d.config, ctx.token),
      cache: 'no-store',
      signal: AbortSignal.timeout(LIMITS.authTimeoutMs),
    })
    if (!response.ok) return { code: 'lookup_failed', status: 502, upstream: response.status }
    const rows = await response.json().catch(() => null)
    return { row: Array.isArray(rows) ? rows[0] || null : null }
  } catch (error) {
    return isTimeout(error) ? { code: 'lookup_timeout', status: 504 } : { code: 'lookup_failed', status: 502 }
  }
}

// Brief / message by id only (fetched as the user, so RLS decides), or a
// homeowner's own unposted draft text.
async function resolveText(d, ctx, source) {
  const kind = source?.kind
  if (kind === 'draft') {
    if (ctx.role !== 'homeowner') return { error: fail(d.log, 'source', 'role_not_allowed', 403, { kind }) }
    const text = typeof source.text === 'string' ? source.text.trim() : ''
    if (!text) return { error: fail(d.log, 'source', 'text_missing', 400, { kind }) }
    if (text.length > LIMITS.textMaxChars) return { error: fail(d.log, 'source', 'text_too_long', 413, { kind }) }
    return { text, projectId: null, kind }
  }
  if (kind !== 'project' && kind !== 'message') return { error: fail(d.log, 'source', 'invalid_source', 400) }
  if (ctx.role !== 'homeowner' && ctx.role !== 'designer') return { error: fail(d.log, 'source', 'role_not_allowed', 403, { kind }) }
  if (typeof source.id !== 'string' || !UUID.test(source.id)) return { error: fail(d.log, 'source', 'invalid_source', 400, { kind }) }

  const id = encodeURIComponent(source.id)
  if (kind === 'project') {
    const found = await lookup(d, ctx, `projects?id=eq.${id}&select=id,homeowner_id,description`)
    if (found.code) return { error: fail(d.log, 'source', found.code, found.status, { kind, upstream: found.upstream }) }
    if (!found.row) return { error: fail(d.log, 'source', 'not_found', 404, { kind }) }
    if (ctx.role === 'homeowner' && found.row.homeowner_id !== ctx.user.id) {
      return { error: fail(d.log, 'source', 'not_owner', 403, { kind }) }
    }
    return { text: String(found.row.description || '').trim(), projectId: found.row.id, kind }
  }
  const found = await lookup(d, ctx, `messages?id=eq.${id}&select=id,project_id,sender_id,receiver_id,message`)
  if (found.code) return { error: fail(d.log, 'source', found.code, found.status, { kind, upstream: found.upstream }) }
  if (!found.row) return { error: fail(d.log, 'source', 'not_found', 404, { kind }) }
  if (found.row.sender_id !== ctx.user.id && found.row.receiver_id !== ctx.user.id) {
    return { error: fail(d.log, 'source', 'not_participant', 403, { kind }) }
  }
  return { text: String(found.row.message || '').trim(), projectId: found.row.project_id, kind }
}

// Phone numbers are masked before any text reaches the provider, so they
// are never sent to Sarvam and never appear in a translation.
async function preparedText(d, ctx, source) {
  const resolved = await resolveText(d, ctx, source)
  if (resolved.error) return resolved
  const text = maskPhones(resolved.text).text
  if (!text) return { error: fail(d.log, 'source', 'text_missing', 400, { kind: resolved.kind }) }
  if (text.length > LIMITS.textMaxChars) return { error: fail(d.log, 'source', 'text_too_long', 413, { kind: resolved.kind }) }
  return { ...resolved, text }
}

// ---- translate ------------------------------------------------------------

export async function handleTranslate({ token, input = {}, deps }) {
  const d = defaults(deps)
  const { ctx, error } = await prelude(token, d, { roles: ['homeowner', 'designer'] })
  if (error) return error
  if (!TARGET_LANGUAGES.includes(input.target)) return fail(d.log, 'input', 'language_not_supported', 400)

  const prepared = await preparedText(d, ctx, input.source)
  if (prepared.error) return prepared.error
  const { text, projectId } = prepared
  const source = detectLanguage(text)
  const model = SARVAM_MODELS.translate
  const cacheKey = translationCacheKey({ text, source, target: input.target, model })

  const cached = d.store.cacheGet(cacheKey)
  if (cached) {
    ledgerRow(d, ctx, { api: 'translate', model, units: 0, unitType: 'characters', projectId, startedAt: d.now(), status: 'cache_hit', idempotencyKey: input.idempotencyKey })
    return okResult({ ...cached, original: text, cached: true })
  }

  return runJob(d, ctx, {
    api: 'translate',
    model,
    units: text.length,
    unitType: 'characters',
    projectId,
    idempotencyKey: input.idempotencyKey,
    fingerprint: sha256(`translate|${input.source?.kind}|${input.source?.id || ''}|${input.target}|${sha256(text)}`),
    call: async () => {
      const out = await ctx.provider.translate({ text, source, target: input.target })
      const body = {
        text: maskPhones(out.text).text,
        source: out.source,
        target: input.target,
        demo: Boolean(out.demo),
        sample: Boolean(out.fixture),
      }
      d.store.cacheSet(cacheKey, body)
      return { ...body, original: text, cached: false }
    },
  })
}

// ---- listen (text to speech) ---------------------------------------------

const toBase64 = (bytes) => Buffer.from(bytes).toString('base64')

export async function handleSpeak({ token, input = {}, deps }) {
  const d = defaults(deps)
  const { ctx, error } = await prelude(token, d, { roles: ['homeowner', 'designer'] })
  if (error) return error
  const language = input.language || 'original'
  if (language !== 'original' && !TARGET_LANGUAGES.includes(language)) return fail(d.log, 'input', 'language_not_supported', 400)

  const prepared = await preparedText(d, ctx, input.source)
  if (prepared.error) return prepared.error
  const { projectId } = prepared
  const detected = detectLanguage(prepared.text)
  let text = prepared.text
  let languageCode = detected
  if (language !== 'original' && language !== detected) {
    // Listen never triggers a hidden translation: it reads a translation
    // the user already asked for (cached), or asks them to translate.
    const cached = d.store.cacheGet(translationCacheKey({ text, source: detected, target: language }))
    if (!cached) return fail(d.log, 'input', 'translate_first', 409)
    text = cached.text
    languageCode = language
  }

  const model = SARVAM_MODELS.tts
  const cacheKey = speechCacheKey({ text, languageCode, model })
  const cached = d.store.cacheGet(cacheKey)
  if (cached) {
    ledgerRow(d, ctx, { api: 'tts', model, units: 0, unitType: 'characters', projectId, startedAt: d.now(), status: 'cache_hit', idempotencyKey: input.idempotencyKey })
    return okResult({ ...cached, cached: true })
  }

  return runJob(d, ctx, {
    api: 'tts',
    model,
    units: text.length,
    unitType: 'characters',
    projectId,
    idempotencyKey: input.idempotencyKey,
    fingerprint: sha256(`tts|${input.source?.kind}|${input.source?.id || ''}|${languageCode}|${sha256(text)}`),
    call: async () => {
      const out = await ctx.provider.speak({ text, languageCode })
      const body = { audioBase64: toBase64(out.audio), mimeType: out.mimeType, languageCode, demo: Boolean(out.demo) }
      d.store.cacheSet(cacheKey, body)
      return { ...body, cached: false }
    },
  })
}
