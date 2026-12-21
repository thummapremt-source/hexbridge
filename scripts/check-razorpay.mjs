// Razorpay / paid-credit checks: no network, no real keys, no charges.
// Run: node scripts/check-razorpay.mjs
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { CREDIT_PACKAGES } from '../lib/pricing.js'
import {
  PAYMENT_ERRORS,
  PaymentError,
  allowedAmountsPaise,
  checkPaymentAgainstOrder,
  connectGrantPath,
  deriveGrantSecret,
  fetchVerifiedPayment,
  grantCredits,
  grantErrorCode,
  grantMessage,
  grantPathReady,
  paymentErrorBody,
  readinessProbe,
  signGrant,
  verifyCheckoutSignature,
  verifyWebhookSignature,
  withTimeout,
} from '../lib/server/razorpayCredits.js'

const ROOT = new URL('..', import.meta.url).pathname
const read = (p) => readFileSync(join(ROOT, p), 'utf8')
let passed = 0
const ok = (name) => { passed += 1; console.log(`ok - ${name}`) }
const code = (fn) => { try { fn(); return 'no error' } catch (e) { return e instanceof PaymentError ? e.code : `other:${e.message}` } }
const acode = async (fn) => { try { await fn(); return 'no error' } catch (e) { return e instanceof PaymentError ? e.code : `other:${e.message}` } }

const SECRET = deriveGrantSecret('rzp-secret-TESTONLY')
const RZP_SECRET = 'rzp-secret-TESTONLY'
const DESIGNER = '11111111-1111-4111-8111-111111111111'
const OTHER = '22222222-2222-4222-8222-222222222222'
function payment(over = {}) {
  return { id: 'pay_TEST00000001', order_id: 'order_TEST0000001', status: 'captured', currency: 'INR', amount: 49900, ...over }
}
function order(over = {}) {
  return {
    id: 'order_TEST0000001', currency: 'INR', amount: 49900,
    notes: { designerId: DESIGNER, packageId: 'starter', credits: '10', launchPrice: 'true' }, ...over,
  }
}

// --- payment/order binding -----------------------------------------------
{
  const g = checkPaymentAgainstOrder({ payment: payment(), order: order(), expectedDesignerId: DESIGNER, expectedPackageId: 'starter', expectedOrderId: 'order_TEST0000001' })
  assert.deepEqual(
    { d: g.designerId, p: g.paymentId, o: g.orderId, k: g.packageId, c: g.credits, a: g.amountPaise },
    { d: DESIGNER, p: 'pay_TEST00000001', o: 'order_TEST0000001', k: 'starter', c: 10, a: 49900 })
  const regular = checkPaymentAgainstOrder({ payment: payment({ amount: 100000 }), order: order({ amount: 100000 }) })
  assert.equal(regular.amountPaise, 100000)
  ok('captured INR payment at the launch or regular price of its own pack is accepted')
}
{
  const cases = [
    [{ payment: payment({ status: 'authorized' }), order: order() }, 'payment_pending'],
    [{ payment: payment({ status: 'failed' }), order: order() }, 'payment_failed'],
    [{ payment: payment({ status: 'refunded' }), order: order() }, 'payment_failed'],
    [{ payment: payment({ currency: 'USD' }), order: order() }, 'bad_currency'],
    [{ payment: payment({ amount: 100 }), order: order() }, 'bad_amount'],
    [{ payment: payment({ amount: 179900 }), order: order({ amount: 179900 }) }, 'bad_amount'],
    [{ payment: payment(), order: order({ notes: { ...order().notes, credits: '50' } }) }, 'bad_credits'],
    [{ payment: payment(), order: order({ notes: {} }) }, 'not_credit_order'],
    [{ payment: payment(), order: order({ notes: { ...order().notes, packageId: 'gold' } }) }, 'not_credit_order'],
    [{ payment: payment(), order: order(), expectedDesignerId: OTHER }, 'wrong_designer'],
    [{ payment: payment(), order: order(), expectedPackageId: 'premium' }, 'wrong_package'],
    [{ payment: payment(), order: order(), expectedOrderId: 'order_OTHER000001' }, 'order_mismatch'],
    [{ payment: payment({ order_id: 'order_OTHER000001' }), order: order() }, 'order_mismatch'],
    [{ payment: null, order: order() }, 'payment_not_found'],
  ]
  for (const [input, expected] of cases) assert.equal(code(() => checkPaymentAgainstOrder(input)), expected, expected)
  ok(`payment rejected for ${cases.length} mismatches (pending, failed, currency, amount, credits, notes, designer, pack, order)`)
}
{
  for (const pack of CREDIT_PACKAGES) {
    assert.deepEqual([...allowedAmountsPaise(pack.id)].sort(), [pack.launchPrice * 100, pack.regularPrice * 100].sort())
  }
  assert.equal(allowedAmountsPaise('nope').size, 0)
  ok('allowed amounts come only from lib/pricing.js (pricing unchanged)')
}

// --- Razorpay signatures -------------------------------------------------
{
  const sig = crypto.createHmac('sha256', RZP_SECRET).update('order_TEST0000001|pay_TEST00000001').digest('hex')
  assert.equal(verifyCheckoutSignature({ orderId: 'order_TEST0000001', paymentId: 'pay_TEST00000001', signature: sig }, RZP_SECRET), true)
  assert.equal(verifyCheckoutSignature({ orderId: 'order_TEST0000001', paymentId: 'pay_TEST00000002', signature: sig }, RZP_SECRET), false)
  assert.equal(verifyCheckoutSignature({ orderId: 'order_TEST0000001', paymentId: 'pay_TEST00000001', signature: sig.slice(1) }, RZP_SECRET), false)
  assert.equal(verifyCheckoutSignature({ orderId: 'order_TEST0000001', paymentId: 'pay_TEST00000001', signature: 'z'.repeat(64) }, RZP_SECRET), false)
  assert.equal(verifyCheckoutSignature({ orderId: 'order_TEST0000001', paymentId: 'pay_TEST00000001', signature: sig }, undefined), false)
  assert.equal(verifyCheckoutSignature({ orderId: 'bad', paymentId: 'pay_TEST00000001', signature: sig }, RZP_SECRET), false)
  const body = '{"event":"payment.captured"}'
  const wsig = crypto.createHmac('sha256', 'wh-TESTONLY').update(body).digest('hex')
  assert.equal(verifyWebhookSignature(body, wsig, 'wh-TESTONLY'), true)
  assert.equal(verifyWebhookSignature(body + ' ', wsig, 'wh-TESTONLY'), false)
  assert.equal(verifyWebhookSignature(body, wsig, ''), false)
  ok('checkout and webhook signatures: valid accepted; tampered, short, non-hex, missing secret rejected')
}

// --- grant voucher ---------------------------------------------------------
const grant = { designerId: DESIGNER, paymentId: 'pay_TEST00000001', orderId: 'order_TEST0000001', packageId: 'starter', credits: 10, amountPaise: 49900 }
{
  assert.equal(grantMessage(grant, 1766300000), `hexbridge-grant-v1|${DESIGNER}|pay_TEST00000001|order_TEST0000001|starter|10|49900|INR|1766300000`)
  const sig = signGrant(grant, 1766300000, SECRET)
  assert.match(sig, /^[0-9a-f]{64}$/)
  assert.notEqual(signGrant({ ...grant, credits: 50 }, 1766300000, SECRET), sig)
  assert.notEqual(signGrant(grant, 1766300000, SECRET + 'x'), sig)
  ok('voucher message format matches the SQL function; any field change alters the signature')
}
{
  let call
  const fake = async (name, args, token) => { call = { name, args, token }; return { ok: true, json: async () => ({ granted: true, already_granted: false, balance: 22 }) } }
  const res = await grantCredits(grant, { accessToken: 'user-token-TESTONLY', now: 1766300000_000, fetchImpl: fake, secret: SECRET })
  assert.deepEqual(res, { granted: true, alreadyGranted: false, balance: 22 })
  assert.equal(call.name, 'grant_paid_credits_signed')
  assert.equal(call.token, 'user-token-TESTONLY')
  assert.equal(call.args.p_issued_at, 1766300000)
  assert.equal(call.args.p_signature, signGrant(grant, 1766300000, SECRET))
  assert.ok(!JSON.stringify(call.args).includes(SECRET), 'secret never sent')
  ok('grant call: runs as the signed-in designer, sends the signed voucher, never the secret')
}
{
  const reply = (status, body) => async () => ({ ok: status < 300, status, json: async () => body })
  assert.equal(await acode(() => grantCredits(grant, { fetchImpl: reply(400, { code: 'P0001', message: 'grant_order_already_paid' }), secret: SECRET })), 'order_already_paid')
  assert.equal(await acode(() => grantCredits(grant, { fetchImpl: reply(400, { code: 'P0001', message: 'grant_not_configured' }), secret: SECRET })), 'grant_not_configured')
  assert.equal(await acode(() => grantCredits(grant, { fetchImpl: reply(400, { code: 'P0001', message: 'grant_bad_signature' }), secret: SECRET })), 'grant_failed')
  assert.equal(await acode(() => grantCredits(grant, { fetchImpl: reply(404, { code: 'PGRST202' }), secret: SECRET })), 'grant_failed')
  assert.equal(await acode(() => grantCredits(grant, { fetchImpl: reply(200, null), secret: SECRET })), 'grant_failed')
  const timeout = async () => { const e = new Error('t'); e.name = 'TimeoutError'; throw e }
  assert.equal(await acode(() => grantCredits(grant, { fetchImpl: timeout, secret: SECRET })), 'grant_timeout')
  assert.equal(await acode(() => grantCredits(grant, { fetchImpl: reply(200, {}), secret: 'short' })), 'grant_not_configured')
  assert.equal(grantErrorCode('grant_wrong_designer'), 'wrong_designer')
  ok('grant failures map to specific codes (already paid, not configured, timeout, missing function, bad reply)')
}
{
  const probe = readinessProbe(SECRET)
  assert.equal(probe, crypto.createHmac('sha256', SECRET).update('hexbridge-grant-ready-v1').digest('hex'))
  let seen
  const yes = async (name, args) => { seen = { name, args }; return { ok: true, json: async () => true } }
  assert.equal(await grantPathReady('t', { fetchImpl: yes, secret: SECRET, now: 1 }), true)
  assert.equal(seen.name, 'payment_grant_ready')
  assert.equal(seen.args.p_probe, probe)
  const no = async () => ({ ok: true, json: async () => false })
  assert.equal(await grantPathReady('t', { fetchImpl: no, secret: SECRET, now: 10 * 60_000 + 2 }), false)
  assert.equal(await grantPathReady('t', { fetchImpl: async () => { throw new Error('down') }, secret: SECRET, now: 99 * 60_000 }), false)
  assert.equal(await grantPathReady('t', { fetchImpl: yes, secret: undefined }), false)
  ok('readiness check: true only when the database confirms the same secret; down or missing -> false')
}

// --- derived key and admin setup ---------------------------------------------
{
  assert.equal(SECRET, crypto.createHmac('sha256', 'rzp-secret-TESTONLY').update('hexbridge-payment-grant-key-v1').digest('hex'))
  assert.equal(SECRET.length, 64)
  assert.notEqual(deriveGrantSecret('other-secret'), SECRET)
  assert.equal(deriveGrantSecret(''), undefined)
  assert.ok(!SECRET.includes('rzp-secret-TESTONLY'), 'derived key does not contain the Razorpay secret')
  const sent = []
  const fake = async (name, args, token) => {
    sent.push({ name, args, token })
    if (name === 'set_payment_grant_secret') return { ok: true, json: async () => null }
    return { ok: true, json: async () => true }
  }
  assert.equal(await connectGrantPath('admin-token-TESTONLY', { fetchImpl: fake, secret: SECRET }), true)
  assert.equal(sent[0].name, 'set_payment_grant_secret')
  assert.equal(sent[0].args.p_secret, SECRET)
  assert.equal(sent[0].token, 'admin-token-TESTONLY')
  assert.equal(sent[1].name, 'payment_grant_ready')
  const denied = async () => ({ ok: false, json: async () => ({ message: 'grant_admin_only' }) })
  assert.equal(await acode(() => connectGrantPath('t', { fetchImpl: denied, secret: SECRET })), 'not_admin')
  assert.equal(await acode(() => connectGrantPath('t', { fetchImpl: fake, secret: undefined })), 'payments_not_configured')
  const down = async () => { const e = new Error('x'); e.name = 'TimeoutError'; throw e }
  assert.equal(await acode(() => connectGrantPath('t', { fetchImpl: down, secret: SECRET })), 'grant_timeout')
  const mismatch = async (name) => ({ ok: true, json: async () => (name === 'set_payment_grant_secret' ? null : false) })
  assert.equal(await connectGrantPath('t', { fetchImpl: mismatch, secret: SECRET }), false)
  ok('admin setup: derived key (no new secret), sent only to the admin-only function with the admin token; not-admin, timeout and mismatch handled')
}
{
  const route = read('app/api/admin/payment-setup/route.js')
  assert.match(route, /isAdminUser\(user\)/)
  assert.ok(!/NextResponse\.json\(\{[^}]*secret/i.test(route), 'route never returns the key')
  assert.ok(!/console\./.test(route), 'route does not log')
  const admin = read('app/dashboard/admin/page.js')
  assert.match(admin, /Connect payments/)
  assert.ok(!/HEXBRIDGE_PAYMENT_GRANT_SECRET/.test(read('lib/server/razorpayCredits.js') + route + admin + read('supabase/phase7-payment-grant-signed.sql')),
    'no manual secret variable anywhere')
  ok('admin route: admin only, returns status only, no logging; admin page has the button; no manual secret variable')
}

// --- Razorpay fetch, timeouts ----------------------------------------------
{
  const client = (p, o, fail) => ({
    payments: { fetch: async () => { if (fail) throw fail; return p } },
    orders: { fetch: async () => o },
  })
  const g = await fetchVerifiedPayment({ paymentId: 'pay_TEST00000001', expectedDesignerId: DESIGNER }, client(payment(), order()))
  assert.equal(g.credits, 10)
  let called = false
  const spy = { payments: { fetch: async () => { called = true } }, orders: { fetch: async () => null } }
  assert.equal(await acode(() => fetchVerifiedPayment({ paymentId: 'pay_x' }, spy)), 'bad_payment_id')
  assert.equal(called, false)
  assert.equal(await acode(() => fetchVerifiedPayment({ paymentId: 'pay_TEST00000001' }, client(payment({ order_id: null }), order()))), 'not_credit_order')
  assert.equal(await acode(() => fetchVerifiedPayment({ paymentId: 'pay_TEST00000001' }, client(null, null, { statusCode: 400 }))), 'payment_not_found')
  assert.equal(await acode(() => fetchVerifiedPayment({ paymentId: 'pay_TEST00000001' }, client(null, null, { statusCode: 500 }))), 'razorpay_unavailable')
  assert.equal(await acode(() => withTimeout(new Promise(() => {}), 20, 'razorpay_timeout')), 'razorpay_timeout')
  ok('Razorpay lookups: bad ID never sent; not found / unavailable / timeout give specific codes')
}

// --- error bodies ------------------------------------------------------------
{
  for (const key of Object.keys(PAYMENT_ERRORS)) {
    const { status, body } = paymentErrorBody(key, 'verify')
    assert.equal(body.reference, `payment_verify/${key}`)
    assert.ok(status >= 200 && status < 600)
    assert.ok(!/secret|service.?role|api key|token|signature:/i.test(body.error), `${key} message stays plain`)
  }
  assert.equal(paymentErrorBody('weird', 'order').body.reference, 'payment_order/server_error')
  assert.equal(paymentErrorBody('payment_pending', 'verify').status, 202)
  assert.equal(paymentErrorBody('payments_not_configured', 'order').status, 503)
  ok(`every payment error (${Object.keys(PAYMENT_ERRORS).length}) has a reference code and a plain message`)
}

// --- SQL and source guards ---------------------------------------------------
{
  const sql = read('supabase/phase7-payment-grant-signed.sql')
  const sqlPacks = Object.fromEntries([...sql.matchAll(/when '([a-z]+)' then (\d+)/g)].map((m) => [m[1], Number(m[2])]))
  assert.deepEqual(sqlPacks, Object.fromEntries(CREDIT_PACKAGES.map((p) => [p.id, p.credits])))
  assert.match(sql, /grant execute on function public\.grant_paid_credits_signed\([^)]*\) to anon, authenticated;/)
  assert.match(sql, /revoke all on function public\.payment_grant_secret\(\) from public, anon, authenticated;/)
  assert.match(sql, /'hexbridge-grant-v1', p_designer_id::text, p_payment_id, p_order_id,\s*p_package_id, p_credits::text, p_amount_paise::text, 'INR', p_issued_at::text/)
  ok('SQL pack credits match lib/pricing.js; grant secret not callable by API roles; voucher format identical')
}
{
  const files = []
  const walk = (dir) => {
    for (const name of readdirSync(join(ROOT, dir))) {
      const rel = join(dir, name)
      if (statSync(join(ROOT, rel)).isDirectory()) walk(rel)
      else if (/\.(m?js|jsx|ts|tsx)$/.test(name)) files.push(rel)
    }
  }
  walk('app'); walk('lib')
  const offenders = files.filter((f) => /SUPABASE_SERVICE_ROLE_KEY|service_role|serviceRoleKey|serviceHeaders|serviceRest/.test(read(f)))
  assert.deepEqual(offenders, [], 'no service key use in app/ or lib/')
  ok(`no Supabase service key use anywhere in app/ or lib/ (${files.length} files scanned)`)
}
{
  const route = read('app/api/razorpay/route.js')
  const hook = read('app/api/razorpay/webhook/route.js')
  for (const [name, text] of [['route', route], ['webhook', hook]]) {
    assert.ok(!/console\.(log|error|warn)\(/.test(text), `${name}: logs only through logPaymentIssue`)
  }
  const post = route.slice(route.indexOf('export async function POST'), route.indexOf('export async function PUT'))
  assert.ok(post.indexOf('paymentsConfigured') < post.indexOf('grantPathReady(') && post.indexOf('grantPathReady(') < post.indexOf('createRazorpayOrder('),
    'order creation checks configuration and the grant path before creating an order')
  assert.match(post, /if \(!mockPaymentsAllowed\) return fail\('payments_not_configured'/)
  assert.match(read('lib/server/razorpayCredits.js'), /process\.env\.NODE_ENV !== 'production' \|\| process\.env\.VERCEL_ENV === 'preview'/)
  assert.match(hook, /fetchVerifiedPayment\(\{ paymentId \}\)/)
  ok('routes: production fails closed without keys; no order unless the grant path is ready; no raw logging')
}
{
  const page = read('app/dashboard/buy-bids/page.js')
  assert.match(page, /payment_pending/)
  assert.match(page, /\(Reference: \$\{data\.reference\}\)/)
  assert.ok(!/supabase\.rpc\('grant_paid_credits/.test(page) && !/bid_credits:\s*\w+\s*\+/.test(page), 'browser never grants credits')
  ok('Buy Bids page: shows reference codes, handles "bank not confirmed yet", never grants from the browser')
}
{
  const bid = read('app/dashboard/bid/page.js')
  const copy = 'You may place another bid on this project with a different quotation. Offering multiple options may increase your chances of acceptance. Bid Credits will be deducted for each bid submitted.'
  assert.ok(bid.includes(copy))
  assert.ok(bid.indexOf('type="submit"') < bid.indexOf(copy), 'note sits below the submit button')
  assert.match(read('app/faq/page.js'), /Can a designer bid more than once on the same project\?/)
  ok('repeat-bid copy below Place Bid (exact) and FAQ answer present')
}

console.log(`\n${passed} razorpay checks passed`)
