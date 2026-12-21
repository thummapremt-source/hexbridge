// Floor-plan checks with a mocked fetch: no network, no real keys.
// Run: node scripts/check-floor-plan-upload.mjs
import assert from 'node:assert/strict'
import { classifyKey, serviceHeaders } from '../lib/server/auth.js'
import {
  createFloorPlanSignedUrl,
  detectType,
  prepareDirectUpload,
  processFloorPlanUpload,
  verifyDirectUpload,
} from '../lib/server/floorPlanUpload.js'

const ANON = 'anon-key-TESTONLY'
const TOKEN = 'user-access-token-TESTONLY'
const SERVICE = 'sb_secret_TESTONLY-must-never-be-used'
const URL_BASE = 'https://example-ref.supabase.co'
const USER_ID = '11111111-1111-4111-8111-111111111111'
const OTHER_ID = '33333333-3333-4333-8333-333333333333'
const FILE_ID = '22222222-2222-4222-8222-222222222222'
const PROJECT_ID = '44444444-4444-4444-8444-444444444444'
const config = { supabaseUrl: URL_BASE, anonKey: ANON }

let passed = 0
const ok = (name) => { passed += 1; console.log(`ok - ${name}`) }

// --- key helpers (unchanged behaviour, still exported) -------------------
const fakeJwt = (role) => [
  Buffer.from('{"alg":"HS256"}').toString('base64url'),
  Buffer.from(JSON.stringify({ role })).toString('base64url'),
  'sig',
].join('.')
assert.equal(classifyKey(fakeJwt('service_role')).ok, true)
assert.equal(classifyKey(fakeJwt('anon')).ok, false)
assert.equal(classifyKey('sb_publishable_x').ok, false)
assert.deepEqual(serviceHeaders({}, 'sb_secret_x'), { apikey: 'sb_secret_x' })
ok('classifyKey / serviceHeaders still behave as before')

// --- magic bytes ----------------------------------------------------------
const PDF = Buffer.from('%PDF-1.7\n%test\n')
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0])
const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0])
const SVG = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>x</script></svg>')
const HTML = Buffer.from('<html><script>alert(1)</script></html>')
assert.equal(detectType(PDF).extension, 'pdf')
assert.equal(detectType(PNG).extension, 'png')
assert.equal(detectType(JPG).extension, 'jpg')
assert.equal(detectType(SVG), null)
assert.equal(detectType(HTML), null)
ok('detectType: PDF/PNG/JPG accepted, SVG and HTML rejected')

// --- mock Supabase --------------------------------------------------------
const timeoutError = () => Object.assign(new Error('timed out'), { name: 'TimeoutError' })
function mockSupabase(o = {}) {
  const s = {
    auth: 200, user: { id: USER_ID, app_metadata: {} },
    profileStatus: 200, profileRows: [{ id: USER_ID, role: 'homeowner', verification_status: 'unverified' }],
    storage: 200, storageBody: { Key: 'x' },
    objectStatus: 206, objectBytes: PDF,
    projectRows: [{ id: PROJECT_ID, homeowner_id: USER_ID, status: 'open', floor_plan_url: `${USER_ID}/${FILE_ID}.pdf` }],
    bidRows: [], signStatus: 200, signBody: { signedURL: `/object/sign/floor-plans/${USER_ID}/${FILE_ID}.pdf?token=t` },
    throwAt: null, ...o,
  }
  const calls = []
  const json = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body })
  const impl = async (url, init = {}) => {
    calls.push({ url, init })
    assert.ok(init.signal, `every upstream call has a timeout signal: ${url}`)
    const at = (name) => { if (s.throwAt === name) throw (s.throwKind === 'timeout' ? timeoutError() : new Error('network')) }
    if (url.endsWith('/auth/v1/user')) { at('auth'); return json(s.auth, s.auth === 200 ? s.user : { msg: 'bad jwt' }) }
    if (url.includes('/rest/v1/profiles')) { at('profile'); return json(s.profileStatus, s.profileStatus === 200 ? s.profileRows : { message: 'denied' }) }
    if (url.includes('/rest/v1/projects')) { at('project'); return json(200, s.projectRows) }
    if (url.includes('/rest/v1/bids')) { at('bids'); return json(200, s.bidRows) }
    if (url.includes('/storage/v1/object/sign/')) { at('sign'); return json(s.signStatus, s.signStatus === 200 ? s.signBody : { message: 'Object not found' }) }
    if (url.includes('/storage/v1/object/authenticated/')) {
      at('read')
      if (s.objectStatus >= 400) return json(s.objectStatus, { message: 'Object not found' })
      const bytes = s.objectBytes
      return {
        ok: true, status: s.objectStatus,
        body: new ReadableStream({ start(c) { c.enqueue(new Uint8Array(bytes)); c.close() } }),
      }
    }
    if (url.includes('/storage/v1/object/floor-plans/')) {
      if (init.method === 'DELETE') return json(200, {})
      at('storage'); return json(s.storage, s.storageBody)
    }
    throw new Error(`unexpected url ${url}`)
  }
  return { impl, calls }
}
function capture() {
  const lines = []
  return { lines, log: { error: (...a) => lines.push(a.join(' ')) } }
}
function assertNoSecrets(lines, calls) {
  const text = lines.join('\n')
  for (const secret of [TOKEN, ANON, SERVICE]) assert.ok(!text.includes(secret), 'secret in logs')
  for (const c of calls) {
    // The service key is never sent anywhere; every call is as the user.
    assert.ok(!JSON.stringify(c.init.headers || {}).includes(SERVICE), 'service key used')
    assert.equal(c.init.headers.apikey, ANON, `anon apikey on ${c.url}`)
    assert.equal(c.init.headers.Authorization, `Bearer ${TOKEN}`, `user token on ${c.url}`)
  }
}
const file = (bytes, name = 'plan.pdf') => new File([bytes], name)
const deps = (m, log) => ({ config, fetchImpl: m.impl, log, newId: () => FILE_ID })

// --- 1. server upload as the user ----------------------------------------
{
  const m = mockSupabase(); const { lines, log } = capture()
  const r = await processFloorPlanUpload({ token: TOKEN, file: file(PDF), ...deps(m, log) })
  assert.equal(r.status, 200)
  assert.equal(r.body.path, `${USER_ID}/${FILE_ID}.pdf`)
  const up = m.calls.find((c) => c.init.method === 'POST' && c.url.includes('/object/floor-plans/'))
  assert.equal(up.url, `${URL_BASE}/storage/v1/object/floor-plans/${USER_ID}/${FILE_ID}.pdf`)
  assert.equal(up.init.headers['Content-Type'], 'application/pdf')
  assert.equal(up.init.headers['x-upsert'], 'false')
  assert.ok(m.calls.find((c) => c.url.includes('/rest/v1/profiles')).url.includes(`id=eq.${USER_ID}`))
  assertNoSecrets(lines, m.calls)
  ok('server upload: user token + anon key only, private path <user>/<uuid>.pdf, POST, Content-Type, x-upsert false')
}

// --- 2. server upload failures -------------------------------------------
const uploadCases = [
  ['no token', { }, { token: '' }, 401, 'session_invalid'],
  ['expired session', { auth: 401 }, {}, 401, 'session_invalid'],
  ['auth timeout', { throwAt: 'auth', throwKind: 'timeout' }, {}, 503, 'auth_timeout'],
  ['auth unreachable', { throwAt: 'auth' }, {}, 503, 'auth_unreachable'],
  ['profile 401', { profileStatus: 401 }, {}, 503, 'profile_not_authorised'],
  ['profile 500', { profileStatus: 500 }, {}, 503, 'profile_lookup_failed'],
  ['profile timeout', { throwAt: 'profile', throwKind: 'timeout' }, {}, 503, 'profile_timeout'],
  ['profile row hidden/missing', { profileRows: [] }, {}, 403, 'profile_not_found'],
  ['designer account', { profileRows: [{ id: USER_ID, role: 'designer' }] }, {}, 403, 'not_homeowner'],
  ['no file', {}, { file: null }, 400, 'no_file'],
  ['SVG', {}, { file: file(SVG, 'a.svg') }, 400, 'unsupported_file_type'],
  ['HTML renamed .pdf', {}, { file: file(HTML, 'a.pdf') }, 400, 'unsupported_file_type'],
  ['over 10 MB', {}, { file: file(Buffer.concat([PDF, Buffer.alloc(10 * 1024 * 1024)])) }, 413, 'file_too_large'],
  ['over 4 MB goes direct', {}, { file: file(Buffer.concat([PDF, Buffer.alloc(5 * 1024 * 1024)])) }, 413, 'use_direct_upload'],
  ['bucket missing', { storage: 400, storageBody: { statusCode: '404', message: 'Bucket not found' } }, {}, 503, 'storage_bucket_missing'],
  ['storage RLS denied', { storage: 403, storageBody: { message: 'new row violates row-level security policy' } }, {}, 502, 'storage_not_authorised'],
  ['storage RLS denied as 400', { storage: 400, storageBody: { statusCode: '403', message: 'new row violates row-level security policy' } }, {}, 502, 'storage_not_authorised'],
  ['storage 500', { storage: 500, storageBody: { message: 'x' } }, {}, 502, 'storage_failed'],
  ['storage timeout', { throwAt: 'storage', throwKind: 'timeout' }, {}, 502, 'storage_timeout'],
  ['storage unreachable', { throwAt: 'storage' }, {}, 502, 'storage_unreachable'],
]
for (const [name, o, args, status, code] of uploadCases) {
  const m = mockSupabase(o); const { lines, log } = capture()
  const r = await processFloorPlanUpload({ token: TOKEN, file: file(PDF), ...deps(m, log), ...args })
  assert.equal(r.status, status, `${name}: status ${r.status}`)
  assert.equal(r.body.code, code, `${name}: code ${r.body.code}`)
  assert.ok(lines.some((l) => l.includes(`"code":"${code}"`)), `${name}: logged`)
  if (args.token !== '') assertNoSecrets(lines, m.calls)
  ok(`upload failure: ${name} -> ${status} ${code}`)
}
{
  const m = mockSupabase(); const { log } = capture()
  const r = await processFloorPlanUpload({ token: TOKEN, file: file(PDF), ...deps(m, log), rateLimit: () => false })
  assert.equal(r.body.code, 'rate_limited')
  assert.ok(!m.calls.some((c) => c.url.includes('/storage/')))
  ok('upload: rate limit stops before storage')
}

// --- 3. direct upload: prepare -------------------------------------------
{
  const m = mockSupabase(); const { lines, log } = capture()
  const r = await prepareDirectUpload({ token: TOKEN, declaredType: 'application/pdf', size: 8 * 1024 * 1024, ...deps(m, log) })
  assert.equal(r.status, 200)
  assert.deepEqual(r.body, { path: `${USER_ID}/${FILE_ID}.pdf`, contentType: 'application/pdf' })
  assertNoSecrets(lines, m.calls)
  ok('prepare: 8 MB PDF -> own-folder path and allowed content type')
}
for (const [name, args, code] of [
  ['SVG declared', { declaredType: 'image/svg+xml', size: 1000 }, 'unsupported_file_type'],
  ['HTML declared', { declaredType: 'text/html', size: 1000 }, 'unsupported_file_type'],
  ['over 10 MB', { declaredType: 'application/pdf', size: 10 * 1024 * 1024 + 1 }, 'file_too_large'],
  ['size missing', { declaredType: 'application/pdf', size: NaN }, 'file_too_large'],
]) {
  const m = mockSupabase(); const { log } = capture()
  const r = await prepareDirectUpload({ token: TOKEN, ...deps(m, log), ...args })
  assert.equal(r.body.code, code, name)
  ok(`prepare rejects: ${name} -> ${code}`)
}
{
  const m = mockSupabase({ profileRows: [{ id: USER_ID, role: 'designer' }] }); const { log } = capture()
  const r = await prepareDirectUpload({ token: TOKEN, declaredType: 'application/pdf', size: 5e6, ...deps(m, log) })
  assert.equal(r.body.code, 'not_homeowner')
  ok('prepare: designer refused')
}

// --- 4. direct upload: verify --------------------------------------------
{
  const m = mockSupabase({ objectBytes: PDF }); const { lines, log } = capture()
  const r = await verifyDirectUpload({ token: TOKEN, path: `${USER_ID}/${FILE_ID}.pdf`, ...deps(m, log) })
  assert.equal(r.status, 200)
  const read = m.calls.find((c) => c.url.includes('/object/authenticated/'))
  assert.equal(read.init.headers.Range, 'bytes=0-15')
  assert.ok(!m.calls.some((c) => c.init.method === 'DELETE'))
  assertNoSecrets(lines, m.calls)
  ok('verify: real PDF accepted, reads first 16 bytes only as the user, nothing deleted')
}
for (const [name, bytes, ext] of [['HTML saved as .pdf', HTML, 'pdf'], ['SVG saved as .png', SVG, 'png'], ['PNG saved as .pdf', PNG, 'pdf']]) {
  const m = mockSupabase({ objectBytes: bytes }); const { log } = capture()
  const r = await verifyDirectUpload({ token: TOKEN, path: `${USER_ID}/${FILE_ID}.${ext}`, ...deps(m, log) })
  assert.equal(r.body.code, 'uploaded_file_invalid', name)
  const del = m.calls.find((c) => c.init.method === 'DELETE')
  assert.ok(del, `${name}: deleted`)
  assert.equal(del.url, `${URL_BASE}/storage/v1/object/floor-plans/${USER_ID}/${FILE_ID}.${ext}`)
  assert.equal(del.init.headers.Authorization, `Bearer ${TOKEN}`)
  ok(`verify: ${name} -> rejected and deleted as the user`)
}
for (const [name, path] of [
  ['another user folder', `${OTHER_ID}/${FILE_ID}.pdf`],
  ['path traversal', `${USER_ID}/../${OTHER_ID}/${FILE_ID}.pdf`],
  ['svg extension', `${USER_ID}/${FILE_ID}.svg`],
  ['not a string', null],
]) {
  const m = mockSupabase(); const { log } = capture()
  const r = await verifyDirectUpload({ token: TOKEN, path, ...deps(m, log) })
  assert.equal(r.body.code, 'invalid_path', name)
  assert.ok(!m.calls.some((c) => c.url.includes('/storage/')), `${name}: no storage call`)
  ok(`verify: ${name} -> invalid_path, no storage call`)
}
{
  const m = mockSupabase({ objectStatus: 400 }); const { log } = capture()
  const r = await verifyDirectUpload({ token: TOKEN, path: `${USER_ID}/${FILE_ID}.pdf`, ...deps(m, log) })
  assert.equal(r.body.code, 'uploaded_file_missing')
  const m2 = mockSupabase({ throwAt: 'read', throwKind: 'timeout' })
  const r2 = await verifyDirectUpload({ token: TOKEN, path: `${USER_ID}/${FILE_ID}.pdf`, ...deps(m2, log) })
  assert.equal(r2.body.code, 'storage_timeout')
  ok('verify: missing object -> uploaded_file_missing; read timeout -> storage_timeout')
}

// --- 5. signed read path --------------------------------------------------
const readCase = async (o, projectId = PROJECT_ID) => {
  const m = mockSupabase(o); const { lines, log } = capture()
  const r = await createFloorPlanSignedUrl({ token: TOKEN, projectId, ...deps(m, log) })
  assertNoSecrets(lines, m.calls)
  return { r, m }
}
{
  const { r, m } = await readCase({})
  assert.equal(r.status, 200)
  assert.equal(r.body.signedUrl, `${URL_BASE}/storage/v1/object/sign/floor-plans/${USER_ID}/${FILE_ID}.pdf?token=t`)
  assert.equal(r.body.expiresInSeconds, 300)
  const sign = m.calls.find((c) => c.url.includes('/object/sign/'))
  assert.equal(JSON.parse(sign.init.body).expiresIn, 300)
  ok('read: owner gets a 5-minute signed URL, signed as the user')
}
function designer(status) {
  return {
    user: { id: OTHER_ID, app_metadata: {} },
    profileRows: [{ id: OTHER_ID, role: 'designer', verification_status: status }],
  }
}
{
  const { r } = await readCase({ ...designer('verified') })
  assert.equal(r.status, 200)
  ok('read: verified designer on open project allowed')
}
{
  const { r, m } = await readCase({ ...designer('unverified') })
  assert.equal(r.body.code, 'access_denied')
  assert.ok(!m.calls.some((c) => c.url.includes('/object/sign/')))
  ok('read: unverified designer denied before signing')
}
{
  const assigned = [{ id: PROJECT_ID, homeowner_id: USER_ID, status: 'assigned', floor_plan_url: `${USER_ID}/${FILE_ID}.pdf` }]
  const { r } = await readCase({ ...designer('verified'), projectRows: assigned, bidRows: [{ id: 'b' }] })
  assert.equal(r.status, 200)
  const { r: r2 } = await readCase({ ...designer('verified'), projectRows: assigned, bidRows: [] })
  assert.equal(r2.body.code, 'access_denied')
  ok('read: assigned project -> accepted designer allowed, other verified designer denied')
}
{
  const { r } = await readCase({ user: { id: OTHER_ID, app_metadata: { role: 'admin' } }, profileRows: [] })
  assert.equal(r.status, 200)
  ok('read: admin (app_metadata) allowed')
}
{
  const { r } = await readCase({ user: { id: OTHER_ID, app_metadata: {} }, profileRows: [{ id: OTHER_ID, role: 'homeowner' }] })
  assert.equal(r.body.code, 'access_denied')
  ok('read: another homeowner denied')
}
{
  const { r } = await readCase({ projectRows: [] })
  assert.equal(r.body.code, 'project_not_found')
  const { r: r2 } = await readCase({ signStatus: 400 })
  assert.equal(r2.body.code, 'access_denied')
  const { r: r3 } = await readCase({}, 'not-a-uuid')
  assert.equal(r3.body.code, 'project_not_found')
  ok('read: project hidden by RLS -> not found; storage RLS refusal -> denied; bad id -> not found')
}

console.log(`floor-plan checks passed (${passed})`)
