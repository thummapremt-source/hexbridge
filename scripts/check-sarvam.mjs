// Sarvam Phase 0 checks: mocked Supabase + mock provider. No network,
// no real keys, nothing written to any database.
// Run: node scripts/check-sarvam.mjs
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { handleSpeak, handleStatus, handleTranscribe, handleTranslate } from '../lib/server/sarvam.js'
import { DAILY_CAPS, LIMITS, SARVAM_MODELS, estimateRs, readFlags } from '../lib/sarvam/config.js'
import { MockSarvamProvider, RealSarvamProvider, translationCacheKey } from '../lib/sarvam/providers.js'
import { createMemoryUsageStore, indiaDayKey } from '../lib/sarvam/usage.js'
import { makeToneWav, validateAudio } from '../lib/sarvam/audio.js'
import { PHONE_MASK, maskPhones } from '../lib/sarvam/phone.js'
import { SUGGESTION_FIELDS, sanitiseSuggestions } from '../lib/sarvam/suggestions.js'
import { prepareBriefText } from '../lib/sarvam/briefText.js'
import { TRANSLATION_FIXTURES, VOICE_FIXTURES } from '../lib/sarvam/fixtures.js'
import { suggestTier } from '../lib/pricing.js'

const root = new URL('..', import.meta.url).pathname
const read = (path) => readFileSync(join(root, path), 'utf8')
const tally = {}
let section = 'setup'
const ok = (name) => { tally[section] = (tally[section] || 0) + 1; console.log(`ok - [${section}] ${name}`) }

// ---- fake Supabase -------------------------------------------------------
const URL_BASE = 'https://example-ref.supabase.co'
const ANON = 'anon-key-TESTONLY'
const U = {
  home: '11111111-1111-4111-8111-111111111111',
  home2: '22222222-2222-4222-8222-222222222222',
  designer: '33333333-3333-4333-8333-333333333333',
  admin: '44444444-4444-4444-8444-444444444444',
  outsider: '55555555-5555-4555-8555-555555555555',
}
const TOKENS = { 'tok-home': U.home, 'tok-home2': U.home2, 'tok-designer': U.designer, 'tok-admin': U.admin, 'tok-outsider': U.outsider }
const ROLES = { [U.home]: 'homeowner', [U.home2]: 'homeowner', [U.designer]: 'designer', [U.admin]: 'admin', [U.outsider]: 'designer' }
const P = {
  brief: 'aaaaaaaa-0000-4000-8000-000000000001',
  phoneBrief: 'aaaaaaaa-0000-4000-8000-000000000002',
  hidden: 'aaaaaaaa-0000-4000-8000-000000000003',
}
const M = { visit: 'bbbbbbbb-0000-4000-8000-000000000001', other: 'bbbbbbbb-0000-4000-8000-000000000002' }
const EN_BRIEF = TRANSLATION_FIXTURES[0].texts['en-IN']
const PROJECTS = {
  [P.brief]: { id: P.brief, homeowner_id: U.home, description: EN_BRIEF },
  [P.phoneBrief]: { id: P.phoneBrief, homeowner_id: U.home, description: 'Typed brief: 1 BHK kitchen 9 ft x 7 ft. Call 9876543210 or +91 91234 56789.' },
  [P.hidden]: { id: P.hidden, homeowner_id: U.home2, description: 'Not visible to designers (RLS).' },
}
const MESSAGES = {
  [M.visit]: { id: M.visit, project_id: P.brief, sender_id: U.designer, receiver_id: U.home, message: TRANSLATION_FIXTURES[1].texts['en-IN'] },
  [M.other]: { id: M.other, project_id: P.brief, sender_id: U.home2, receiver_id: U.admin, message: 'Private' },
}

function fakeSupabase() {
  const calls = []
  const fetchImpl = async (url, init = {}) => {
    calls.push(url)
    assert.ok(init.signal, `every Supabase call has a time limit: ${url}`)
    assert.equal(init.headers.apikey, ANON, 'anon key only, never a service key')
    const token = String(init.headers.Authorization || '').replace(/^Bearer /, '')
    const uid = TOKENS[token]
    const json = (body, status = 200) => new Response(JSON.stringify(body), { status })
    if (url === `${URL_BASE}/auth/v1/user`) return uid ? json({ id: uid }) : json({ msg: 'bad jwt' }, 401)
    if (!uid) return json({ message: 'JWT invalid' }, 401)
    const id = decodeURIComponent((url.match(/id=eq\.([^&]+)/) || [])[1] || '')
    if (url.startsWith(`${URL_BASE}/rest/v1/profiles?`)) return json(ROLES[id] && id === uid ? [{ role: ROLES[id] }] : [])
    if (url.startsWith(`${URL_BASE}/rest/v1/projects?`)) {
      const row = PROJECTS[id]
      // RLS stand-in: owner, or designers for open projects (P.hidden is not open).
      const visible = row && (row.homeowner_id === uid || (ROLES[uid] === 'designer' && id !== P.hidden))
      return json(visible ? [row] : [])
    }
    if (url.startsWith(`${URL_BASE}/rest/v1/messages?`)) {
      const row = MESSAGES[id]
      // Simulate RLS failing open, to prove the server's own participant check.
      return json(row ? [row] : [])
    }
    return json({ message: 'unexpected' }, 404)
  }
  return { fetchImpl, calls }
}

const ON = { SARVAM_ENABLED: 'true', SARVAM_PROVIDER: 'mock' }
function setup({ env = ON, provider, store, now, timeoutMs } = {}) {
  const sb = fakeSupabase()
  const logs = []
  const log = { info: (...a) => logs.push(a.join(' ')), error: (...a) => logs.push(a.join(' ')) }
  const deps = {
    env, fetchImpl: sb.fetchImpl, config: { supabaseUrl: URL_BASE, anonKey: ANON },
    store: store || createMemoryUsageStore(now ? { now } : {}), provider, log, now, timeoutMs,
  }
  return { deps, logs, sb }
}

let keySeq = 0
const key = () => `test-key-${String(++keySeq).padStart(8, '0')}-SARVAM-MOCK-TEST`
const wav = (seconds = 5, hz = 300) => makeToneWav({ seconds, hz })
const voiceInput = (over = {}) => ({
  audio: { bytes: wav(5), size: wav(5).length, mimeType: 'audio/wav' },
  languageCode: 'te-IN', durationSeconds: 5, consent: 'yes', idempotencyKey: key(), ...over,
})
const tr = (token, source, target, deps, extra = {}) => handleTranslate({ token, input: { source, target, idempotencyKey: key(), ...extra }, deps })

// ===== 1. Auth / role / flag rejection ====================================
section = 'auth-rejection'
{
  const { deps } = setup()
  for (const [name, fn] of [['status', handleStatus], ['transcribe', handleTranscribe], ['translate', handleTranslate], ['listen', handleSpeak]]) {
    let r = await fn({ token: '', input: {}, deps })
    assert.equal(r.status, 401); assert.equal(r.body.code, 'session_invalid')
    r = await fn({ token: 'forged-token', input: {}, deps })
    assert.equal(r.status, 401)
    ok(`${name}: no token and forged token -> 401`)
  }
  let parsed = false
  let r = await handleTranscribe({ token: '', input: async () => { parsed = true; return voiceInput() }, deps })
  assert.equal(r.status, 401); assert.equal(parsed, false)
  r = await handleTranscribe({ token: 'tok-designer', input: async () => { parsed = true; return voiceInput() }, deps })
  assert.equal(r.status, 403); assert.equal(parsed, false)
  ok('upload body is never read before sign-in + role pass')

  r = await handleTranscribe({ token: 'tok-designer', input: voiceInput(), deps })
  assert.equal(r.status, 403); assert.equal(r.body.code, 'role_not_allowed')
  ok('designer cannot use voice brief (homeowners only)')
  r = await tr('tok-admin', { kind: 'project', id: P.brief }, 'hi-IN', deps)
  assert.equal(r.status, 403)
  r = await tr('tok-designer', { kind: 'draft', text: 'hello' }, 'hi-IN', deps)
  assert.equal(r.status, 403)
  ok('admin cannot translate; designer cannot send arbitrary draft text')

  r = await tr('tok-home', { kind: 'project', id: P.hidden }, 'hi-IN', deps)
  assert.equal(r.status, 404)
  r = await tr('tok-designer', { kind: 'project', id: P.hidden }, 'hi-IN', deps)
  assert.equal(r.status, 404)
  ok('another homeowner\'s / non-visible project -> not available')
  r = await tr('tok-outsider', { kind: 'message', id: M.visit }, 'hi-IN', deps)
  assert.equal(r.status, 403); assert.equal(r.body.code, 'not_participant')
  ok('message translate refused for non-participant even if a row leaks')
  r = await tr('tok-home', { kind: 'project', id: 'not-a-uuid' }, 'hi-IN', deps)
  assert.equal(r.status, 400)
  r = await tr('tok-home', { kind: 'url', id: 'https://evil.example' }, 'hi-IN', deps)
  assert.equal(r.status, 400)
  ok('only project/message ids or own draft accepted (no open proxy)')

  for (const env of [{}, { SARVAM_ENABLED: 'TRUE' }, { SARVAM_ENABLED: 'true', SARVAM_KILL_SWITCH: 'true' }, { SARVAM_ENABLED: 'true', SARVAM_KILL_SWITCH: '1' }, { SARVAM_ENABLED: 'true', VERCEL_ENV: 'production' }]) {
    const s = setup({ env })
    r = await handleTranscribe({ token: 'tok-home', input: voiceInput(), deps: s.deps })
    assert.equal(r.status, 503, JSON.stringify(env)); assert.equal(r.body.code, 'sarvam_off')
    r = await tr('tok-designer', { kind: 'project', id: P.brief }, 'hi-IN', s.deps)
    assert.equal(r.status, 503)
  }
  ok('flag off / not exactly "true" / kill switch / mock on Production -> 503')

  const real = setup({ env: { ...ON, SARVAM_PROVIDER: 'real', SARVAM_API_KEY: 'sk-TESTONLY-never-logged' } })
  r = await tr('tok-home', { kind: 'draft', text: 'hello' }, 'hi-IN', real.deps)
  assert.equal(r.status, 503); assert.equal(r.body.code, 'ledger_not_ready')
  ok('real provider refuses without a durable ledger table')
  const durable = { ...createMemoryUsageStore(), durable: true }
  const real2 = setup({ env: { ...ON, SARVAM_PROVIDER: 'real', SARVAM_API_KEY: 'sk-TESTONLY-never-logged' }, store: durable })
  r = await tr('tok-home', { kind: 'draft', text: 'hello' }, 'hi-IN', real2.deps)
  assert.equal(r.status, 503); assert.equal(r.body.code, 'provider_disabled')
  assert.ok(!real.logs.concat(real2.logs).join('\n').includes('sk-TESTONLY'))
  const stub = new RealSarvamProvider({ SARVAM_API_KEY: 'sk-TESTONLY-never-logged' })
  assert.equal(stub.configured, true)
  assert.ok(!JSON.stringify(stub).includes('sk-TESTONLY') && !Object.keys(stub).some((k) => /key/i.test(k)))
  await assert.rejects(stub.transcribe(), { code: 'provider_disabled' })
  ok('real stub always refuses; key never logged, serialised or exposed')

  r = await handleStatus({ token: 'tok-home', deps: setup({ env: {} }).deps })
  assert.equal(r.status, 200); assert.equal(r.body.active, false); assert.equal(r.body.voice, false)
  r = await handleStatus({ token: 'tok-designer', deps })
  assert.equal(r.body.voice, false); assert.equal(r.body.translate, true)
  ok('status: signed-in only; voice only for homeowners')
}

// ===== 2. Caps, idempotency, ledger =======================================
section = 'caps'
{
  let clock = Date.parse('2026-12-29T10:00:00Z')
  const now = () => clock
  const { deps, logs } = setup({ now })
  for (let i = 1; i <= DAILY_CAPS.voice; i += 1) {
    const r = await handleTranscribe({ token: 'tok-home', input: voiceInput(), deps })
    assert.equal(r.status, 200, `voice job ${i}`)
  }
  let r = await handleTranscribe({ token: 'tok-home', input: voiceInput(), deps })
  assert.equal(r.status, 429); assert.equal(r.body.code, 'daily_cap')
  ok(`voice: ${DAILY_CAPS.voice} per day, then 429`)
  r = await handleTranscribe({ token: 'tok-home2', input: voiceInput(), deps })
  assert.equal(r.status, 200)
  ok('caps are per user')

  for (let i = 1; i <= DAILY_CAPS.translate; i += 1) {
    r = await tr('tok-home', { kind: 'draft', text: `Draft number ${i}: kitchen 10 ft × 8 ft.` }, 'hi-IN', deps)
    assert.equal(r.status, 200, `translate ${i}`)
  }
  r = await tr('tok-home', { kind: 'draft', text: 'One more draft.' }, 'hi-IN', deps)
  assert.equal(r.status, 429)
  ok(`translation: ${DAILY_CAPS.translate} per day, then 429`)
  r = await tr('tok-home', { kind: 'draft', text: 'Draft number 3: kitchen 10 ft × 8 ft.' }, 'hi-IN', deps)
  assert.equal(r.status, 200); assert.equal(r.body.cached, true)
  ok('cache hit (same text + language pair) costs nothing and is not capped')

  for (let i = 1; i <= DAILY_CAPS.tts; i += 1) {
    r = await handleSpeak({ token: 'tok-home', input: { source: { kind: 'draft', text: `Listen draft ${i}` }, idempotencyKey: key() }, deps })
    assert.equal(r.status, 200, `tts ${i}`)
  }
  r = await handleSpeak({ token: 'tok-home', input: { source: { kind: 'draft', text: 'Listen once more' }, idempotencyKey: key() }, deps })
  assert.equal(r.status, 429)
  ok(`listen: ${DAILY_CAPS.tts} per day, then 429`)
  assert.equal(DAILY_CAPS.documents, 5)
  assert.ok(!readdirSync(join(root, 'app/api/sarvam')).some((name) => /doc/i.test(name)))
  ok('documents: cap setting 5, no documents route in Phase 0')

  clock += 24 * 60 * 60 * 1000
  r = await handleTranscribe({ token: 'tok-home', input: voiceInput(), deps })
  assert.equal(r.status, 200)
  assert.equal(indiaDayKey(Date.parse('2026-12-29T18:29:00Z')), '2026-12-29')
  assert.equal(indiaDayKey(Date.parse('2026-12-29T18:31:00Z')), '2026-12-30')
  ok('caps reset at midnight India time')

  const fixed = key()
  const input = voiceInput({ idempotencyKey: fixed })
  const first = await handleTranscribe({ token: 'tok-home2', input, deps })
  const again = await handleTranscribe({ token: 'tok-home2', input, deps })
  assert.equal(first.status, 200); assert.equal(again.status, 200); assert.equal(again.body.replay, true)
  assert.equal(again.body.english, first.body.english)
  assert.equal(deps.store.usedToday(U.home2, 'stt'), 1) // day 2: one job, replay not counted
  ok('same idempotency key replays the same result and is not billed twice')
  r = await handleTranscribe({ token: 'tok-home2', input: { ...voiceInput({ idempotencyKey: fixed }), languageCode: 'hi-IN' }, deps })
  assert.equal(r.status, 409); assert.equal(r.body.code, 'idempotency_key_reused')
  r = await handleTranscribe({ token: 'tok-home2', input: voiceInput({ idempotencyKey: 'short' }), deps })
  assert.equal(r.status, 400)
  ok('key reused with different details -> 409; missing/short key -> 400')

  const ledger = deps.store.ledgerSnapshot()
  const row = ledger.find((entry) => entry.api === 'stt' && entry.status === 'ok')
  for (const field of ['request_id', 'api', 'model', 'units', 'unit_type', 'estimated_rs_excl_gst', 'user_id', 'project_id', 'latency_ms', 'status']) {
    assert.ok(field in row, `ledger has ${field}`)
  }
  assert.equal(row.model, SARVAM_MODELS.stt); assert.equal(row.unit_type, 'seconds'); assert.equal(row.units, 5)
  assert.equal(row.estimated_rs_excl_gst, estimateRs('stt', 5))
  assert.equal(estimateRs('stt', 60), 0.49); assert.equal(estimateRs('translate', 1000), 2); assert.equal(estimateRs('tts', 500), 1)
  assert.ok(ledger.some((entry) => entry.status === 'cap_reached' && entry.estimated_rs_excl_gst === 0))
  assert.ok(ledger.some((entry) => entry.status === 'replay' && entry.units === 0))
  assert.ok(ledger.some((entry) => entry.status === 'cache_hit' && entry.estimated_rs_excl_gst === 0))
  ok('ledger rows: request_id/api/units/estimated Rs (excl. GST)/user/project/latency/status')

  const all = logs.join('\n') + JSON.stringify(ledger)
  for (const secret of ['98765', '43210', 'Kondapur', 'కొండాపూర్', 'modular kitchen', 'Draft number', 'RIFF', 'tok-home']) {
    assert.ok(!all.includes(secret), `logs/ledger must not contain "${secret}"`)
  }
  ok('no transcript, text, audio, phone number or token in logs or ledger')

  // Failures count, and the same key never silently re-runs.
  let calls = 0
  const slow = new MockSarvamProvider({ delayMs: 200 })
  const original = slow.transcribe.bind(slow)
  slow.transcribe = (...a) => { calls += 1; return original(...a) }
  const s = setup({ provider: slow, timeoutMs: 50 })
  const k = key()
  r = await handleTranscribe({ token: 'tok-home', input: voiceInput({ idempotencyKey: k }), deps: s.deps })
  assert.equal(r.status, 504); assert.equal(r.body.code, 'provider_timeout')
  r = await handleTranscribe({ token: 'tok-home', input: voiceInput({ idempotencyKey: k }), deps: s.deps })
  assert.equal(r.status, 504); assert.equal(calls, 1)
  assert.equal(s.deps.store.usedToday(U.home, 'stt'), 1)
  assert.ok(s.deps.store.ledgerSnapshot().some((entry) => entry.status === 'provider_timeout'))
  ok('provider timeout -> 504 with time limit; same key not retried; failure counts')
}

// ===== 3. Phone masking ====================================================
section = 'phone-masking'
{
  const positives = ['98765 43210', '9876543210', '+91 98765 43210', '+919876543210', '987-654-3210', '091234 56789', '040 2345 6789', '(040) 2345 6789', '९८७६५ ४३२१०', '౯౮౭౬౫ ౪౩౨౧౦']
  for (const value of positives) {
    const out = maskPhones(`Call me on ${value} please`)
    assert.equal(out.count, 1, value)
    assert.ok(!/[0-9\u0966-\u096F\u0C66-\u0C6F]{4}/.test(out.text), `${value} -> ${out.text}`)
  }
  ok(`${positives.length} phone shapes masked (incl. +91, dashes, Hindi/Telugu digits)`)
  const negatives = ['₹6,50,000', '₹1,85,000', '10 ft × 8 ft', '16 ft by 11 ft', '2 BHK', '60 days', '29/12/2026', '1200 sq ft', '10 8 7 9 16 11', 'Rs 650000']
  for (const value of negatives) assert.equal(maskPhones(value).text, value, value)
  ok(`${negatives.length} money/size/date values left untouched`)

  const { deps } = setup()
  for (const code of ['te-IN', 'hi-IN', 'en-IN', 'mixed']) {
    const r = await handleTranscribe({ token: 'tok-home', input: voiceInput({ languageCode: code }), deps })
    assert.equal(r.status, 200)
    assert.ok(VOICE_FIXTURES[code].original.includes('98765 43210'))
    assert.ok(!r.body.original.includes('98765') && !r.body.english.includes('98765'), code)
    assert.ok(r.body.original.includes(PHONE_MASK) && r.body.english.includes(PHONE_MASK))
    assert.equal(r.body.phonesHidden, true); assert.equal(r.body.demo, true)
  }
  ok('voice transcripts (te/hi/en/mixed): phone masked before reaching the browser')

  const seen = []
  const spy = new MockSarvamProvider()
  const realTranslate = spy.translate.bind(spy)
  spy.translate = (args) => { seen.push(args.text); return realTranslate(args) }
  const s = setup({ provider: spy })
  const r = await tr('tok-designer', { kind: 'project', id: P.phoneBrief }, 'hi-IN', s.deps)
  assert.equal(r.status, 200)
  assert.ok(!/9876543210|91234/.test(r.body.text + r.body.original))
  assert.ok(seen.length === 1 && !/9876543210|91234/.test(seen[0]))
  ok('designer-visible translation: phone masked, and never sent to the provider')

  const form = { title: ' 2 BHK ', description: 'Call 98765 43210', measurements: 'Kitchen 10 ft × 8 ft' }
  assert.deepEqual(prepareBriefText(form, { voiceUsed: false }), { title: '2 BHK', description: 'Call 98765 43210', measurements: 'Kitchen 10 ft × 8 ft' })
  assert.deepEqual(prepareBriefText(form, { voiceUsed: true }), { title: '2 BHK', description: `Call ${PHONE_MASK}`, measurements: 'Kitchen 10 ft × 8 ft' })
  ok('voice-derived brief masked before saving; typed brief unchanged (follow-up)')

  const contact = read('lib/server/projectContact.js')
  assert.ok(contact.includes('get_homeowner_contact_after_acceptance'))
  assert.ok(!/phone/.test(read('app/dashboard/browse/page.js').match(/select\('([^']+)'\)/)[1]))
  ok('phone still only via accepted-bid function; browse never selects phone')
}

// ===== 4. Numbers / units / names / ₹ preserved ===========================
section = 'numbers-units'
{
  for (const fixture of TRANSLATION_FIXTURES) {
    for (const [code, text] of Object.entries(fixture.texts)) {
      for (const token of fixture.preserve) assert.ok(text.includes(token), `${fixture.id} ${code} keeps "${token}"`)
      for (const name of fixture.names[code]) assert.ok(text.includes(name), `${fixture.id} ${code} keeps name "${name}"`)
    }
  }
  ok(`${TRANSLATION_FIXTURES.length} fixtures x 3 languages keep digits, units, ₹ and names`)
  for (const [code, fixture] of Object.entries(VOICE_FIXTURES)) {
    for (const token of TRANSLATION_FIXTURES[0].preserve) {
      assert.ok(fixture.original.includes(token) && fixture.english.includes(token), `${code} voice keeps ${token}`)
    }
  }
  ok('voice fixtures (te/hi/en/mixed) keep every number, unit and ₹ amount')

  const { deps } = setup()
  for (const target of ['hi-IN', 'te-IN']) {
    const r = await tr('tok-designer', { kind: 'project', id: P.brief }, target, deps)
    assert.equal(r.status, 200); assert.equal(r.body.sample, true)
    for (const token of TRANSLATION_FIXTURES[0].preserve) assert.ok(r.body.text.includes(token), `${target} ${token}`)
    for (const name of TRANSLATION_FIXTURES[0].names[target]) assert.ok(r.body.text.includes(name))
    assert.ok(r.body.text.includes(PHONE_MASK) && !r.body.text.includes('98765'))
  }
  const msg = await tr('tok-home', { kind: 'message', id: M.visit }, 'te-IN', deps)
  assert.equal(msg.status, 200)
  for (const token of TRANSLATION_FIXTURES[1].preserve) assert.ok(msg.body.text.includes(token))
  assert.equal(msg.body.original, TRANSLATION_FIXTURES[1].texts['en-IN'])
  ok('brief + message translation via routes keep numbers; original returned alongside')

  const k1 = translationCacheKey({ text: 'Kitchen 10 ft', source: 'en-IN', target: 'hi-IN' })
  assert.equal(k1, translationCacheKey({ text: '  Kitchen   10 ft ', source: 'en-IN', target: 'hi-IN' }))
  assert.notEqual(k1, translationCacheKey({ text: 'Kitchen 10 ft', source: 'en-IN', target: 'te-IN' }))
  assert.match(k1, /^tr:mayura:v1:en-IN>hi-IN:[0-9a-f]{64}$/)
  ok('cache key = model + language pair + content hash (no raw text)')

  let r = await handleSpeak({ token: 'tok-designer', input: { source: { kind: 'project', id: P.brief }, language: 'te-IN', idempotencyKey: key() }, deps })
  assert.equal(r.status, 200); assert.equal(r.body.languageCode, 'te-IN')
  r = await handleSpeak({ token: 'tok-designer', input: { source: { kind: 'project', id: P.brief }, language: 'hi-IN', idempotencyKey: key() }, deps: setup().deps })
  assert.equal(r.status, 409); assert.equal(r.body.code, 'translate_first')
  assert.ok(Buffer.from((await handleSpeak({ token: 'tok-home', input: { source: { kind: 'draft', text: 'hi' }, idempotencyKey: key() }, deps })).body.audioBase64, 'base64').subarray(0, 4).toString() === 'RIFF')
  ok('listen reads original or an already-made translation, never a hidden one')
}

// ===== 5. Budget / tier / suggestions =====================================
section = 'no-budget'
{
  const dirty = sanitiseSuggestions({ ...VOICE_FIXTURES['te-IN'].suggestions, budget: 650000, budget_rupees: 650000, project_tier: 'luxury', credits: 5, finish_level: 'gold', state: 'Atlantis' })
  assert.ok(!('budget' in dirty) && !('budget_rupees' in dirty) && !('project_tier' in dirty) && !('credits' in dirty))
  assert.ok(!('finish_level' in dirty) && !('state' in dirty))
  assert.ok(Object.keys(dirty).every((k) => SUGGESTION_FIELDS.some((f) => f.key === k)))
  ok('budget/tier/credits and invalid values dropped from suggestions')
  assert.ok(!SUGGESTION_FIELDS.some((f) => /budget|tier|credit/i.test(f.key + f.formField)))
  const voice = read('components/sarvam/VoiceBrief.js')
  assert.ok(!/budget|tier|credit/i.test(voice))
  const post = read('app/dashboard/post-project/page.js')
  assert.ok(post.includes('budget_rupees: null'))
  assert.ok(post.includes('suggestTier({') && post.includes('scopeType: form.scope_type') && post.includes('finishLevel: form.finish_level'))
  ok('no budget field; tier still from scope + finish; voice UI shows no tier/credits')
  const t = suggestTier({ scopeType: 'full_home', finishLevel: 'premium' })
  assert.ok(t.tierId)
  assert.ok(!/projects'\)\.insert/.test(voice) && !/\.insert\(/.test(read('components/sarvam/AiTextTools.js')))
  assert.ok(voice.includes("decide(field.key, 'use')") && voice.includes("decide(field.key, 'skip')"))
  ok('nothing auto-posted; each suggestion needs Use this / Skip')
}

// ===== 6. Audio validation =================================================
section = 'audio'
{
  const five = wav(5)
  assert.equal(validateAudio({ bytes: five, size: five.length, mimeType: 'audio/wav', durationSeconds: 5 }).ok, true)
  assert.equal(validateAudio({ bytes: five, size: five.length, mimeType: '', durationSeconds: 5 }).ok, true)
  const cases = [
    [{ bytes: five, size: LIMITS.voiceMaxBytes + 1, mimeType: 'audio/wav', durationSeconds: 5 }, 'audio_too_large'],
    [{ bytes: five, size: five.length, mimeType: 'audio/webm', durationSeconds: 5 }, 'audio_type_not_allowed'],
    [{ bytes: new TextEncoder().encode('<html>'.repeat(400)), size: 2400, mimeType: 'audio/wav', durationSeconds: 2 }, 'audio_type_not_allowed'],
    [{ bytes: five, size: five.length, mimeType: 'audio/wav', durationSeconds: 181 }, 'audio_too_long'],
    [{ bytes: five, size: five.length, mimeType: 'audio/wav', durationSeconds: 0 }, 'audio_duration_missing'],
    [{ bytes: five, size: five.length, mimeType: 'audio/wav', durationSeconds: 60 }, 'audio_duration_implausible'],
    [{ bytes: five.slice(0, 500), size: 500, mimeType: 'audio/wav', durationSeconds: 1 }, 'audio_too_small'],
  ]
  for (const [input, code] of cases) assert.equal(validateAudio(input).code, code, code)
  const long = makeToneWav({ seconds: 182, sampleRate: 4000 })
  assert.equal(validateAudio({ bytes: long, size: long.length, mimeType: 'audio/wav', durationSeconds: 179 }).code, 'audio_too_long')
  ok('type by content, 5 MB cap, 180 s cap, size-for-length, WAV header length')
  const webm = new Uint8Array(40_000); webm.set([0x1a, 0x45, 0xdf, 0xa3])
  assert.equal(validateAudio({ bytes: webm, size: webm.length, mimeType: 'audio/webm;codecs=opus', durationSeconds: 10 }).ok, true)
  ok('browser recording type (audio/webm;codecs=opus) accepted')
  const { deps } = setup()
  let r = await handleTranscribe({ token: 'tok-home', input: voiceInput({ consent: 'no' }), deps })
  assert.equal(r.body.code, 'consent_required')
  r = await handleTranscribe({ token: 'tok-home', input: voiceInput({ languageCode: 'fr-FR' }), deps })
  assert.equal(r.body.code, 'language_not_supported')
  r = await handleTranscribe({ token: 'tok-home', input: voiceInput({ audio: { bytes: five, size: LIMITS.voiceMaxBytes + 1, mimeType: 'audio/wav' } }), deps })
  assert.equal(r.status, 413)
  ok('consent required; language allowlist; 413 for oversize')
}

// ===== 7. Flag-off typed flow + security wiring ===========================
section = 'flag-off'
{
  const flags = readFlags({})
  assert.deepEqual([flags.enabled, flags.active, flags.killSwitch, flags.showPoweredBy, flags.provider], [false, false, false, false, 'mock'])
  ok('defaults: SARVAM_ENABLED off, provider mock, kill switch off, Powered-by off')
  assert.equal(readFlags({ SARVAM_ENABLED: 'true', SARVAM_SHOW_POWERED_BY: 'true', SARVAM_KILL_SWITCH: 'on' }).showPoweredBy, false)
  ok('kill switch hides Powered-by too')

  const post = read('app/dashboard/post-project/page.js')
  for (const needle of ['id="title"', 'id="description"', 'id="scope_type"', 'id="finish_level"', 'id="floor-plan"', 'id="timeline_days"', 'A floor plan is required to post a project on HexBridge', "'Post project'"]) {
    assert.ok(post.includes(needle), needle)
  }
  assert.ok(/if \(!floorPlan\) \{/.test(post))
  assert.ok(post.indexOf('<VoiceBrief') < post.indexOf('id="title"'))
  assert.ok(!/\{status|voice\s*&&\s*\(/.test(post.slice(post.indexOf('id="title"'))))
  ok('typed fields and mandatory floor plan always rendered, not behind the flag')
  const voice = read('components/sarvam/VoiceBrief.js')
  assert.ok(voice.includes('if (!status?.voice) return null'))
  assert.ok(read('components/sarvam/AiTextTools.js').includes('if (!status?.translate || !source?.id) return null'))
  ok('voice brief and Translate/Listen render nothing unless the server says on')
  assert.ok(voice.includes('CONSENT_TEXT') && voice.includes('TRANSCRIPT_LABEL') && voice.includes('DEMO_TRANSCRIPT_BANNER'))
  const cfg = read('lib/sarvam/config.js')
  assert.ok(cfg.includes("'Your voice will be converted to text by Sarvam AI. You can review and edit before posting.'"))
  assert.ok(cfg.includes("'AI transcription — please check names, numbers and measurements.'"))
  assert.ok(cfg.includes("'Demo mode: sample transcript, not your recording.'"))
  assert.ok(read('components/sarvam/AiTextTools.js').includes('AI translation — view original'))
  ok('exact consent, transcript label, demo banner and translation label')

  // Security headers with the flag off are byte-identical to main.
  const dir = mkdtempSync(join(tmpdir(), 'sarvam-hdr-'))
  const mainConfig = join(dir, 'main-next.config.ts')
  writeFileSync(mainConfig, execFileSync('git', ['show', 'origin/main:next.config.ts'], { cwd: root }))
  const headersOf = (file, env) => execFileSync(process.execPath, ['--no-warnings', '--input-type=module', '-e',
    `const m = await import(${JSON.stringify(file)}); console.log(JSON.stringify(await m.default.headers()))`],
  { env: { PATH: process.env.PATH, ...env }, cwd: root }).toString()
  const branchConfig = join(root, 'next.config.ts')
  assert.equal(headersOf(branchConfig, {}), headersOf(mainConfig, {}))
  assert.equal(headersOf(branchConfig, { SARVAM_ENABLED: 'true', SARVAM_KILL_SWITCH: 'true' }), headersOf(mainConfig, {}))
  const on = headersOf(branchConfig, { SARVAM_ENABLED: 'true' })
  assert.ok(on.includes('microphone=(self)') && on.includes("media-src 'self' blob:"))
  assert.ok(!on.includes('camera=(self)') && on.includes('camera=()'))
  ok('flag off: security headers identical to main; flag on: only mic=self + media blob')

  const files = (dir) => readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (name === 'node_modules' || name.startsWith('.')) return []
    return statSync(path).isDirectory() ? files(path) : /\.(m?js|ts|tsx)$/.test(name) ? [path] : []
  })
  const code = [...files(join(root, 'app')), ...files(join(root, 'components')), ...files(join(root, 'lib'))]
  for (const path of code) {
    const text = readFileSync(path, 'utf8')
    assert.ok(!/NEXT_PUBLIC_SARVAM/.test(text), `NEXT_PUBLIC_SARVAM in ${path}`)
    if (/SARVAM_API_KEY/.test(text)) assert.ok(path.endsWith('lib/sarvam/providers.js'), `key read in ${path}`)
    if (/^['"]use client['"]/.test(text)) {
      assert.ok(!/sarvam\/providers|lib\/server\/|\.\.\/server\//.test(text), `client file imports server code: ${path}`)
    }
  }
  const clientLib = read('lib/sarvam/client.js')
  assert.ok(!/providers|server\//.test(clientLib))
  ok('API key read only in the server stub; never NEXT_PUBLIC; no client imports of server code')
  const providers = read('lib/sarvam/providers.js')
  const realClass = providers.slice(providers.indexOf('class RealSarvamProvider'), providers.indexOf('export function getProvider'))
  assert.ok(!/fetch|http|https|XMLHttpRequest|axios/.test(realClass))
  ok('real stub has no network code')
  for (const route of ['translate', 'listen']) {
    const text = read(`app/api/sarvam/${route}/route.js`)
    assert.ok(!/body\??\.model|body\??\.limit|body\??\.cap|maxTokens/i.test(text))
  }
  const { deps } = setup()
  await tr('tok-home', { kind: 'draft', text: 'model test' }, 'hi-IN', deps, { model: 'evil-model', limit: 99999 })
  assert.equal(deps.store.ledgerSnapshot().at(-1).model, 'mayura:v1')
  assert.deepEqual(SARVAM_MODELS, { stt: 'saaras:v4', translate: 'mayura:v1', tts: 'bulbul:v4-flash' })
  ok('models fixed server-side (saaras:v4, mayura:v1, bulbul:v4-flash); client values ignored')

  const sql = read('supabase/sarvam-phase0-usage.sql')
  assert.ok(/NOT APPLIED/.test(sql))
  const caps = Object.fromEntries([...sql.matchAll(/when '(\w+)' then (\d+)/g)].map((m) => [m[1], Number(m[2])]))
  assert.deepEqual(caps, { stt: DAILY_CAPS.voice, translate: DAILY_CAPS.translate, tts: DAILY_CAPS.tts, document: DAILY_CAPS.documents })
  assert.ok(sql.includes('0.49') && sql.includes('2.00') && !/transcript\s+text|message\s+text\s+not|audio\s+bytea/i.test(sql.replace(/--.*$/gm, '')))
  ok('draft migration marked NOT APPLIED; caps and rates match config; no content columns')
}

console.log('\nSummary:')
let total = 0
for (const [name, count] of Object.entries(tally)) { console.log(`  ${name}: ${count} passed`); total += count }
console.log(`\n${total} Sarvam checks passed`)
