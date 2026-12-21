// Phone-reveal checks with a mocked fetch: no network, no real keys.
// Run: node scripts/check-project-contact.mjs
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { getProjectContact } from '../lib/server/projectContact.js'

const ANON = 'anon-key-TESTONLY'
const TOKEN = 'designer-access-token-TESTONLY'
const URL_BASE = 'https://example-ref.supabase.co'
const DESIGNER_ID = '11111111-1111-4111-8111-111111111111'
const PROJECT_ID = '44444444-4444-4444-8444-444444444444'
const PHONE = '9876543210'
const config = { supabaseUrl: URL_BASE, anonKey: ANON }

let passed = 0
const ok = (name) => { passed += 1; console.log(`ok - ${name}`) }
const timeoutError = () => Object.assign(new Error('timed out'), { name: 'TimeoutError' })

function mock(o = {}) {
  const s = {
    auth: 200, user: { id: DESIGNER_ID },
    rpcStatus: 200, rpcBody: [{ full_name: 'Test Homeowner', phone: PHONE }],
    ...o,
  }
  const calls = []
  const logs = []
  const fetchImpl = async (url, init = {}) => {
    calls.push({ url, init })
    assert.ok(init.signal, `every call has a time limit: ${url}`)
    assert.equal(init.headers.apikey, ANON, 'anon key only, never a service key')
    assert.equal(init.headers.Authorization, `Bearer ${TOKEN}`, 'signed-in user token')
    if (url === `${URL_BASE}/auth/v1/user`) {
      if (s.auth === 'timeout') throw timeoutError()
      if (s.auth === 'network') throw new TypeError('fetch failed')
      return new Response(JSON.stringify(s.user), { status: s.auth })
    }
    if (url === `${URL_BASE}/rest/v1/rpc/get_homeowner_contact_after_acceptance`) {
      assert.equal(init.method, 'POST')
      assert.deepEqual(JSON.parse(init.body), { p_project_id: PROJECT_ID })
      if (s.rpcStatus === 'timeout') throw timeoutError()
      if (s.rpcStatus === 'network') throw new TypeError('fetch failed')
      return new Response(JSON.stringify(s.rpcBody), { status: s.rpcStatus })
    }
    throw new Error(`unexpected call ${url}`)
  }
  const log = { error: (...args) => logs.push(args.join(' ')) }
  return { fetchImpl, log, calls, logs }
}

async function run(o = {}, args = {}) {
  const m = mock(o)
  const result = await getProjectContact({
    token: TOKEN, projectId: PROJECT_ID, config,
    fetchImpl: m.fetchImpl, log: m.log, ...args,
  })
  for (const line of m.logs) {
    assert.ok(!line.includes(TOKEN), 'token never logged')
    assert.ok(!line.includes(ANON), 'anon key never logged')
    assert.ok(!line.includes(PHONE), 'phone never logged')
    assert.ok(!line.includes('Test Homeowner'), 'name never logged')
  }
  return { result, ...m }
}

// Accepted bid -> name + phone.
{
  const { result, calls } = await run()
  assert.equal(result.status, 200)
  assert.deepEqual(result.body, { fullName: 'Test Homeowner', phone: PHONE })
  assert.equal(calls.length, 2)
  ok('accepted bid: phone returned via user-token RPC')
}

// Not accepted (pending, rejected, other designer, other project): the
// function raises P0001 -> 403 not_accepted, no phone in the body.
{
  const { result } = await run({
    rpcStatus: 400,
    rpcBody: { code: 'P0001', message: 'Contact unlocks after the homeowner accepts your bid.' },
  })
  assert.equal(result.status, 403)
  assert.equal(result.body.code, 'not_accepted')
  assert.equal(result.body.phone, undefined)
  ok('no accepted bid: 403 not_accepted, no phone')
}

// Empty result set is treated as not found, never as success.
{
  const { result } = await run({ rpcBody: [] })
  assert.equal(result.status, 404)
  assert.equal(result.body.code, 'contact_not_found')
  ok('empty RPC result: 404, no phone')
}

// Function missing on the database.
{
  const { result } = await run({ rpcStatus: 404, rpcBody: { code: 'PGRST202', message: 'Could not find the function' } })
  assert.equal(result.status, 503)
  assert.equal(result.body.code, 'contact_function_missing')
  ok('function missing: contact_function_missing')
}

// Permission refused (execute grant missing / bad token at PostgREST).
{
  const { result } = await run({ rpcStatus: 403, rpcBody: { code: '42501', message: 'permission denied for function' } })
  assert.equal(result.body.code, 'contact_not_authorised')
  const r2 = await run({ rpcStatus: 401, rpcBody: { code: 'PGRST301', message: 'JWT expired' } })
  assert.equal(r2.result.body.code, 'contact_not_authorised')
  ok('permission refused / JWT rejected: contact_not_authorised')
}

// A different P0001 message is not mistaken for "not accepted".
{
  const { result } = await run({ rpcStatus: 400, rpcBody: { code: 'P0001', message: 'something else' } })
  assert.equal(result.body.code, 'contact_lookup_failed')
  const r2 = await run({ rpcStatus: 500, rpcBody: 'oops' })
  assert.equal(r2.result.body.code, 'contact_lookup_failed')
  ok('other database errors: contact_lookup_failed')
}

// Timeouts and network failures.
{
  assert.equal((await run({ rpcStatus: 'timeout' })).result.body.code, 'contact_timeout')
  assert.equal((await run({ rpcStatus: 'network' })).result.body.code, 'contact_unreachable')
  assert.equal((await run({ auth: 'timeout' })).result.body.code, 'auth_timeout')
  assert.equal((await run({ auth: 'network' })).result.body.code, 'auth_unreachable')
  ok('timeouts and network failures have specific codes')
}

// Session problems: no RPC call is made.
{
  const noToken = await run({}, { token: '' })
  assert.equal(noToken.result.status, 401)
  assert.equal(noToken.calls.length, 0)
  const badSession = await run({ auth: 401 })
  assert.equal(badSession.result.body.code, 'session_invalid')
  assert.equal(badSession.calls.length, 1)
  ok('missing or expired session: 401, no contact lookup')
}

// Bad project id: no RPC call.
{
  for (const projectId of ['', 'x', `${PROJECT_ID}'`, null, 42, '../profiles']) {
    const { result, calls } = await run({}, { projectId })
    assert.equal(result.body.code, 'invalid_project')
    assert.equal(calls.length, 1, 'only the sign-in check ran')
  }
  ok('invalid project id: rejected before any lookup')
}

// Rate limit applied per signed-in user, before the lookup.
{
  let seen = null
  const { result, calls } = await run({}, { rateLimit: (id) => { seen = id; return false } })
  assert.equal(seen, DESIGNER_ID)
  assert.equal(result.status, 429)
  assert.equal(calls.length, 1)
  ok('rate limit: 429 before lookup')
}

// Not configured.
{
  const m = mock()
  const result = await getProjectContact({
    token: TOKEN, projectId: PROJECT_ID, config: { supabaseUrl: URL_BASE },
    fetchImpl: m.fetchImpl, log: m.log,
  })
  assert.equal(result.body.code, 'server_not_configured')
  assert.equal(m.calls.length, 0)
  ok('missing anon key: server_not_configured, no calls')
}

// Source check: the route and module never use the service key.
{
  for (const file of ['lib/server/projectContact.js', 'app/api/project-contact/route.js']) {
    const text = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8')
    assert.ok(!/serviceRest|serviceHeaders|serviceRoleKey|SERVICE_ROLE/.test(text), `${file} has no service-key use`)
  }
  ok('route and module contain no service-key use')
}

console.log(`\n${passed} project-contact checks passed`)
