// Floor-plan upload checks: key handling, request shape and error mapping,
// with a mocked fetch. No network, no real keys. Run: node scripts/check-floor-plan-upload.mjs
import assert from 'node:assert/strict'
import { classifyKey, serviceHeaders } from '../lib/server/auth.js'
import { processFloorPlanUpload, detectType } from '../lib/server/floorPlanUpload.js'

const fakeJwt = (role) => [
  Buffer.from('{"alg":"HS256","typ":"JWT"}').toString('base64url'),
  Buffer.from(JSON.stringify({ role, iss: 'supabase' })).toString('base64url'),
  'signature-not-real',
].join('.')

const LEGACY_SERVICE = fakeJwt('service_role')
const LEGACY_ANON = fakeJwt('anon')
const SB_SECRET = 'sb_secret_TESTONLYnotarealkey123'
const SB_PUBLISHABLE = 'sb_publishable_TESTONLYnotarealkey'
const ANON = 'anon-key-TESTONLY'
const TOKEN = 'user-access-token-TESTONLY'
const URL_BASE = 'https://example-ref.supabase.co'
const USER_ID = '11111111-1111-4111-8111-111111111111'

let passed = 0
const ok = (name) => { passed += 1; console.log(`ok - ${name}`) }

// 1. Key classification never exposes the key.
assert.deepEqual(classifyKey(LEGACY_SERVICE), { kind: 'legacy_jwt', role: 'service_role', ok: true })
assert.deepEqual(classifyKey(LEGACY_ANON), { kind: 'legacy_jwt', role: 'anon', ok: false })
assert.deepEqual(classifyKey(SB_SECRET), { kind: 'sb_secret', ok: true })
assert.deepEqual(classifyKey(SB_PUBLISHABLE), { kind: 'sb_publishable', ok: false })
assert.deepEqual(classifyKey(''), { kind: 'missing', ok: false })
assert.deepEqual(classifyKey('random'), { kind: 'unrecognised', ok: false })
ok('classifyKey: legacy service_role / anon, sb_secret, sb_publishable, missing, unrecognised')

// 2. serviceHeaders: legacy JWT -> apikey + Bearer; sb_secret -> apikey only.
assert.deepEqual(serviceHeaders({ X: '1' }, LEGACY_SERVICE), { apikey: LEGACY_SERVICE, X: '1', Authorization: `Bearer ${LEGACY_SERVICE}` })
assert.deepEqual(serviceHeaders({ X: '1' }, SB_SECRET), { apikey: SB_SECRET, X: '1' })
ok('serviceHeaders: legacy JWT sends apikey + Bearer, sb_secret sends apikey only')

// 3. Magic-byte detection.
const PDF = Buffer.from('%PDF-1.7\n%test\n')
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0])
const SVG = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>')
assert.equal(detectType(PDF).mime, 'application/pdf')
assert.equal(detectType(PNG).mime, 'image/png')
assert.equal(detectType(SVG), null)
ok('detectType: PDF and PNG accepted, SVG rejected')

// Mock fetch: responds per stage, records calls.
function mockFetch({ auth = 200, profileStatus = 200, profileRows = [{ id: USER_ID, role: 'homeowner' }], storage = 200, storageBody = { Key: 'x' }, throwAt } = {}) {
  const calls = []
  const json = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body })
  const impl = async (url, init = {}) => {
    calls.push({ url, init })
    if (url.includes('/auth/v1/user')) {
      if (throwAt === 'auth') throw new Error('network')
      return json(auth, auth === 200 ? { id: USER_ID } : { msg: 'bad jwt' })
    }
    if (url.includes('/rest/v1/profiles')) {
      if (throwAt === 'profile') throw new Error('network')
      return json(profileStatus, profileStatus === 200 ? profileRows : { message: 'permission denied' })
    }
    if (url.includes('/storage/v1/object/')) {
      if (throwAt === 'storage') throw new Error('network')
      return json(storage, storageBody)
    }
    throw new Error(`unexpected url ${url}`)
  }
  return { impl, calls }
}

function captureLog() {
  const lines = []
  return { lines, log: { error: (...args) => lines.push(args.join(' ')) } }
}

const file = (bytes, name = 'plan.pdf') => new File([bytes], name)

async function run(opts = {}, { serviceKey = LEGACY_SERVICE, fileArg = file(PDF), mock = mockFetch(opts) } = {}) {
  const { lines, log } = captureLog()
  const result = await processFloorPlanUpload({
    token: TOKEN,
    file: fileArg,
    config: { supabaseUrl: URL_BASE, anonKey: ANON, serviceKey },
    fetchImpl: mock.impl,
    log,
    newId: () => '22222222-2222-4222-8222-222222222222',
  })
  // No secret ever appears in logs.
  for (const secret of [TOKEN, ANON, LEGACY_SERVICE, SB_SECRET, SB_PUBLISHABLE, LEGACY_ANON]) {
    assert.ok(!lines.join('\n').includes(secret), 'secret leaked into logs')
  }
  return { result, calls: mock.calls, lines }
}

// 4. Happy path with a legacy service-role key.
{
  const { result, calls } = await run()
  assert.equal(result.status, 200)
  assert.equal(result.body.path, `${USER_ID}/22222222-2222-4222-8222-222222222222.pdf`)
  const storageCall = calls.find((c) => c.url.includes('/storage/'))
  assert.equal(storageCall.url, `${URL_BASE}/storage/v1/object/floor-plans/${USER_ID}/22222222-2222-4222-8222-222222222222.pdf`)
  assert.equal(storageCall.init.method, 'POST')
  assert.equal(storageCall.init.headers['Content-Type'], 'application/pdf')
  assert.equal(storageCall.init.headers['x-upsert'], 'false')
  assert.equal(storageCall.init.headers.Authorization, `Bearer ${LEGACY_SERVICE}`)
  const authCall = calls.find((c) => c.url.includes('/auth/v1/user'))
  assert.equal(authCall.init.headers.Authorization, `Bearer ${TOKEN}`)
  assert.equal(authCall.init.headers.apikey, ANON)
  ok('happy path (legacy key): private path, endpoint, POST, Content-Type, x-upsert, Bearer')
}

// 5. Happy path with an sb_secret key: no Authorization header to storage/rest.
{
  const { result, calls } = await run({}, { serviceKey: SB_SECRET, fileArg: file(PNG, 'plan.png') })
  assert.equal(result.status, 200)
  assert.ok(result.body.path.endsWith('.png'))
  for (const c of calls.filter((x) => !x.url.includes('/auth/'))) {
    assert.equal(c.init.headers.apikey, SB_SECRET)
    assert.equal(c.init.headers.Authorization, undefined)
  }
  assert.equal(calls.find((c) => c.url.includes('/storage/')).init.headers['Content-Type'], 'image/png')
  ok('happy path (sb_secret key): apikey only, image/png content type')
}

// 6. Failure mapping: each step returns its own code and status.
const cases = [
  ['wrong key: anon JWT as service key', {}, { serviceKey: LEGACY_ANON }, 503, 'service_key_wrong_role'],
  ['wrong key: publishable as service key', {}, { serviceKey: SB_PUBLISHABLE }, 503, 'service_key_wrong_role'],
  ['missing service key', {}, { serviceKey: '' }, 503, 'server_not_configured'],
  ['expired session', { auth: 401 }, {}, 401, 'session_invalid'],
  ['auth unreachable', { throwAt: 'auth' }, {}, 503, 'auth_unreachable'],
  ['profile 401 (key rejected)', { profileStatus: 401 }, {}, 503, 'profile_not_authorised'],
  ['profile 500', { profileStatus: 500 }, {}, 503, 'profile_lookup_failed'],
  ['profile missing', { profileRows: [] }, {}, 403, 'profile_not_found'],
  ['designer account', { profileRows: [{ id: USER_ID, role: 'designer' }] }, {}, 403, 'not_homeowner'],
  ['no file', {}, { fileArg: null }, 400, 'no_file'],
  ['SVG file', {}, { fileArg: file(SVG, 'plan.svg') }, 400, 'unsupported_file_type'],
  ['file over 10 MB', {}, { fileArg: file(Buffer.concat([PDF, Buffer.alloc(10 * 1024 * 1024)])) }, 413, 'file_too_large'],
  ['bucket missing', { storage: 400, storageBody: { statusCode: '404', error: 'Bucket not found', message: 'Bucket not found' } }, {}, 503, 'storage_bucket_missing'],
  ['storage 404', { storage: 404, storageBody: { message: 'not found' } }, {}, 503, 'storage_bucket_missing'],
  ['storage 403', { storage: 403, storageBody: { message: 'new row violates row-level security policy' } }, {}, 502, 'storage_not_authorised'],
  ['storage 500', { storage: 500, storageBody: { message: 'internal' } }, {}, 502, 'storage_failed'],
  ['storage unreachable', { throwAt: 'storage' }, {}, 502, 'storage_unreachable'],
]
for (const [name, opts, extra, status, code] of cases) {
  const mock = mockFetch(opts)
  const { result, lines } = await run(opts, { ...extra, mock })
  assert.equal(result.status, status, `${name}: status`)
  assert.equal(result.body.code, code, `${name}: code`)
  assert.ok(result.body.error && !result.body.error.includes('Bearer'), `${name}: user message`)
  assert.ok(lines.some((l) => l.includes(`"code":"${code}"`)), `${name}: logged code`)
  ok(`failure: ${name} -> ${status} ${code}`)
}

// 7. An unrecognised key format is allowed through (logged, not blocked).
{
  const { result, lines } = await run({}, { serviceKey: 'some-future-key-format' })
  assert.equal(result.status, 200)
  assert.ok(lines.some((l) => l.includes('service_key_format_unrecognised')))
  ok('unrecognised key format: logged and allowed, not blocked')
}

// 8. Wrong-key and missing-config cases make no network call at all.
{
  const mock = mockFetch()
  await run({}, { serviceKey: LEGACY_ANON, mock })
  assert.equal(mock.calls.length, 0)
  ok('wrong service key is caught before any network call')
}

console.log(`floor-plan upload checks passed (${passed})`)
