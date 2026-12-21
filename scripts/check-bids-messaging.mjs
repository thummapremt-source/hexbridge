// Repeat-bid and messaging client checks: no network, fake Supabase client.
// Run: node scripts/check-bids-messaging.mjs
// Database behaviour is tested separately against local Postgres:
//   supabase/local-tests/run-phase4.sh
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  bidCostSummary,
  bidErrorInfo,
  bidSuccessMessage,
  newBidRequestId,
  placeBid,
} from '../lib/bidClient.js'
import { buildConversations, messageLoadError, messageSendError } from '../lib/conversations.js'

let passed = 0
const ok = (name) => { passed += 1; console.log(`ok - ${name}`) }

const PROJECT = '44444444-4444-4444-8444-444444444444'
const ME = '11111111-1111-4111-8111-111111111111'
const OTHER = '22222222-2222-4222-8222-222222222222'
const THIRD = '33333333-3333-4333-8333-333333333333'

// --- fake rpc client --------------------------------------------------------
function fakeClient(reply, calls = []) {
  return {
    rpc(name, args) {
      const call = { name, args, signal: null }
      calls.push(call)
      return {
        abortSignal(signal) {
          call.signal = signal
          return typeof reply === 'function' ? reply(call) : Promise.resolve(reply)
        },
      }
    },
  }
}

// placeBid sends the request id, the tier cost and a time limit.
{
  const calls = []
  const requestId = newBidRequestId()
  assert.match(requestId, /^[0-9a-f-]{36}$/)
  const result = await placeBid(fakeClient({ data: { ok: true, bid_id: 'b1', credits_spent: 5, balance: 495, bid_count: 3 }, error: null }, calls), {
    projectId: PROJECT, bidAmount: 50000, timelineDays: 30, message: 'hi', creditCost: 5, requestId,
  })
  assert.equal(result.bid_id, 'b1')
  assert.equal(calls[0].name, 'place_bid_with_credits')
  assert.deepEqual(calls[0].args, {
    p_project_id: PROJECT, p_bid_amount: 50000, p_timeline_days: 30,
    p_message: 'hi', p_credit_cost: 5, p_client_request_id: requestId,
  })
  assert.ok(calls[0].signal instanceof AbortSignal)
  ok('placeBid: 6-argument call with request id, cost and time limit')
}

// Retrying a failed attempt with the same id is how double charges are avoided.
{
  const calls = []
  let attempt = 0
  const client = fakeClient(() => {
    attempt += 1
    if (attempt === 1) return Promise.reject(Object.assign(new Error('timed out'), { name: 'TimeoutError' }))
    return Promise.resolve({ data: { ok: true, replayed: true, bid_id: 'b1', credits_spent: 1, balance: 9, bid_count: 1 }, error: null })
  }, calls)
  const requestId = newBidRequestId()
  const args = { projectId: PROJECT, bidAmount: 1, timelineDays: 1, message: '', creditCost: 1, requestId }
  let info
  try { await placeBid(client, args) } catch (err) { info = bidErrorInfo(err) }
  assert.equal(info.code, 'client_timeout')
  assert.equal(info.retrySafe, true)
  const second = await placeBid(client, args)
  assert.equal(calls[0].args.p_client_request_id, calls[1].args.p_client_request_id)
  assert.match(bidSuccessMessage(second), /already placed\. No extra credits/)
  ok('timeout then retry: same request id reused, replay reported as no extra charge')
}

// Errors.
{
  const reject = (code, message) => placeBid(fakeClient({ data: null, error: { code, message } }), {
    projectId: PROJECT, bidAmount: 1, timelineDays: 1, message: '', creditCost: 1, requestId: newBidRequestId(),
  }).then(() => null, (err) => bidErrorInfo(err))
  const insufficient = await reject('P0001', 'Insufficient bid credits.')
  assert.deepEqual([insufficient.code, insufficient.retrySafe, insufficient.message], ['rejected', false, 'Insufficient bid credits.'])
  const closed = await reject('P0001', 'This project is no longer open for bids.')
  assert.equal(closed.message, 'This project is no longer open for bids.')
  const missing = await reject('PGRST202', 'Could not find the function')
  assert.equal(missing.code, 'bid_function_missing')
  assert.match(missing.message, /No credits were used/)
  const odd = await reject('P0001', 'some internal detail')
  assert.ok(!odd.message.includes('internal detail'), 'unknown database text is not shown')
  const network = bidErrorInfo(new TypeError('Failed to fetch'))
  assert.equal(network.code, 'network_error')
  assert.equal(network.retrySafe, true)
  const bad = await placeBid(fakeClient({ data: { ok: false }, error: null }), {
    projectId: PROJECT, bidAmount: 1, timelineDays: 1, message: '', creditCost: 1, requestId: newBidRequestId(),
  }).then(() => null, (err) => err)
  assert.equal(bad.code, 'bad_reply')
  ok('errors: known database messages shown, timeouts/network retry-safe, function missing explained')
}

// No client-side "already bid" block remains, and the old one-bid text is gone.
{
  const page = readFileSync(new URL('../app/dashboard/bid/page.js', import.meta.url), 'utf8')
  assert.ok(!/already placed a bid/i.test(page))
  assert.ok(!/maybeSingle\(\)/.test(page), 'no existing-bid lookup that blocks')
  assert.ok(/placeBid\(/.test(page) && /requestId/.test(page))
  assert.ok(page.includes('You may place another bid on this project with a different quotation. Offering multiple options may increase your chances of acceptance. Bid Credits will be deducted for each bid submitted.'), 'approved repeat-bid copy present')
  assert.ok(page.indexOf('You may place another bid') > page.indexOf("'Buy Credits to Bid'"), 'copy sits below the submit button')
  ok('bid page: duplicate block removed, uses placeBid with a request id')
}

// Cost / balance confirmation text.
{
  const first = bidCostSummary({ cost: 5, balance: 500, existingBids: 0 })
  assert.deepEqual(first, ['This bid uses 5 credits. Balance now 500, after this bid 495.'])
  const repeat = bidCostSummary({ cost: 1, balance: 3, existingBids: 2 })
  assert.equal(repeat[0], 'This bid uses 1 credit. Balance now 3, after this bid 2.')
  assert.equal(repeat[1], 'You have already placed 2 bids on this project. This will be bid 3, charged separately.')
  assert.equal(bidSuccessMessage({ credits_spent: 2, balance: 8, bid_count: 4 }),
    'Bid placed (your bid 4 on this project). 2 credits used. Balance: 8 credits.')
  ok('confirmation shows cost, balance before/after and repeat-bid count')
}

// --- conversations -----------------------------------------------------------
const P1 = 'aaaaaaaa-0000-4000-8000-000000000001'
const P2 = 'aaaaaaaa-0000-4000-8000-000000000002'
const P3 = 'aaaaaaaa-0000-4000-8000-000000000003'
{
  // Homeowner ME: P1 accepted with no messages yet; P2 accepted with messages.
  const list = buildConversations({
    userId: ME,
    acceptedBids: [
      { designer_id: OTHER, created_at: '2026-12-20T10:00:00Z', projects: { id: P1, title: 'Kitchen', homeowner_id: ME } },
      { designer_id: OTHER, created_at: '2026-12-01T10:00:00Z', projects: { id: P2, title: 'Bedroom', homeowner_id: ME } },
      // Admin-visible bid between two other people: must not be listed.
      { designer_id: OTHER, created_at: '2026-12-21T10:00:00Z', projects: { id: P3, title: 'Not mine', homeowner_id: THIRD } },
    ],
    messages: [
      { project_id: P2, sender_id: OTHER, receiver_id: ME, message: 'old', is_read: true, created_at: '2026-12-21T08:00:00Z' },
      { project_id: P2, sender_id: OTHER, receiver_id: ME, message: 'new', is_read: false, created_at: '2026-12-21T09:00:00Z' },
      { project_id: P2, sender_id: ME, receiver_id: OTHER, message: 'mine', is_read: false, created_at: '2026-12-21T07:00:00Z' },
    ],
    counterparts: [{ project_id: P1, display_name: 'Studio A' }, { project_id: P2, display_name: 'Studio A' }],
  })
  assert.deepEqual(list.map((c) => c.projectId), [P2, P1])
  assert.equal(list[0].latestMessage.message, 'new')
  assert.equal(list[0].unreadCount, 1)
  assert.equal(list[1].latestMessage, null, 'accepted with no messages still listed')
  assert.equal(list[1].counterpartName, 'Studio A')
  assert.equal(list[1].counterpartRole, 'designer')
  ok('conversations: accepted bid listed before any message; non-participant project hidden')
}
{
  // Designer ME with an accepted bid: one entry per project even if repeated.
  const list = buildConversations({
    userId: ME,
    acceptedBids: [
      { designer_id: ME, projects: { id: P1, title: 'Kitchen', homeowner_id: OTHER } },
      { designer_id: ME, projects: { id: P1, title: 'Kitchen', homeowner_id: OTHER } },
    ],
  })
  assert.equal(list.length, 1)
  assert.equal(list[0].counterpartRole, 'homeowner')
  assert.equal(list[0].counterpartName, 'Homeowner')
  ok('conversations: designer side, one entry per project, fallback name')
}
{
  assert.equal(messageSendError({ code: '42501', message: 'new row violates row-level security policy' }).code, 'not_allowed')
  assert.equal(messageSendError({ name: 'TimeoutError' }).code, 'client_timeout')
  assert.equal(messageSendError({ code: 'XX000', message: 'boom' }).code, 'db_XX000')
  ok('message send errors: not allowed / timeout / database code')
}
{
  assert.equal(messageLoadError({ code: '42501', message: 'permission denied for table messages' }).code, 'load_not_allowed')
  assert.equal(messageLoadError({ name: 'TimeoutError' }).code, 'load_timeout')
  assert.equal(messageLoadError(new TypeError('Failed to fetch')).code, 'network_error')
  assert.equal(messageLoadError({ code: 'XX000' }).code, 'db_XX000')
  const list = buildConversations({
    userId: ME,
    messagesUnavailable: true,
    acceptedBids: [{ designer_id: ME, projects: { id: P1, title: 'Kitchen', homeowner_id: OTHER } }],
  })
  assert.equal(list[0].messagesUnavailable, true, 'list knows previews are missing (no false "No messages yet")')
  const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
  assert.match(read('app/dashboard/messages/page.js'), /message_load\/\$\{info\.code\}/)
  assert.match(read('app/dashboard/messages/[projectId]/page.js'), /message_load\/\$\{info\.code\}/)
  assert.match(read('app/dashboard/messages/[projectId]/page.js'), /if \(!project\)/)
  ok('message load errors: reference codes on list and chat; no crash without a project')
}

// Message buttons are present on every page that shows an accepted bid.
{
  const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
  assert.match(read('app/dashboard/my-bids/page.js'), /Message homeowner/)
  assert.match(read('app/dashboard/project-bids/[projectId]/page.js'), /Message designer/)
  assert.match(read('app/dashboard/my-projects/page.js'), /Message designer/)
  assert.match(read('app/dashboard/messages/page.js'), /buildConversations/)
  ok('Message actions on My Bids, project bids and My Projects; list uses accepted bids')
}

// SQL file: repeat bids allowed, idempotency key, ledger once per bid.
{
  const sql = readFileSync(new URL('../supabase/phase4-repeat-bids.sql', import.meta.url), 'utf8')
  assert.match(sql, /drop index if exists public\.bids_project_designer_unique;/)
  assert.match(sql, /bids_designer_request_unique[\s\S]*\(designer_id, client_request_id\)/)
  assert.ok(!/raise exception 'You have already placed a bid/i.test(sql), 'no duplicate-bid raise')
  assert.match(sql, /values \(v_uid, -v_cost, 'bid_spend', 'bid:' \|\| v_bid_id::text\);/)
  assert.ok(/^begin;$/m.test(sql) && /^commit;$/m.test(sql))
  ok('SQL: unique index dropped, request-id index added, one ledger row per bid, single transaction')
}

console.log(`\n${passed} bid/messaging checks passed`)
