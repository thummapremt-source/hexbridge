import crypto from 'crypto'
import Razorpay from 'razorpay'
import { getPackage } from '../pricing.js'
import { supabaseAnonKey, supabaseUrl } from './auth.js'

// Paid Bid Credits without the Supabase service key.
//
// 1. The server verifies the payment with Razorpay (checkout signature,
//    then payment + order fetched from Razorpay and bound to the order notes
//    written at creation: designer, pack, credits, amount, INR, captured).
// 2. Only then it signs a one-time grant voucher. The signing key is
//    derived from the Razorpay key secret already in Vercel, so there is
//    no extra secret for anyone to create or paste.
// 3. public.grant_paid_credits_signed checks the voucher against the same
//    key in Supabase Vault and grants once per payment ID. A signed-in
//    admin stores the key there with one click (/api/admin/payment-setup).
// See supabase/phase7-payment-grant-signed.sql.

export const razorpayKeyId = process.env.RAZORPAY_KEY_ID?.trim()
export const razorpayKeySecret = process.env.RAZORPAY_KEY_SECRET?.trim()

export const hasRazorpayKeys = Boolean(
  razorpayKeyId && razorpayKeySecret &&
  razorpayKeyId !== 'dummy_key_id' && razorpayKeySecret !== 'dummy_key_secret'
)

// Signing key for grant vouchers: HMAC of a fixed label with the Razorpay
// key secret. It never leaves the server except in the admin setup call
// to Supabase, and it changes automatically if the Razorpay secret does.
export function deriveGrantSecret(razorpaySecret) {
  if (!razorpaySecret) return undefined
  return crypto.createHmac('sha256', razorpaySecret).update('hexbridge-payment-grant-key-v1', 'utf8').digest('hex')
}
const grantSecret = hasRazorpayKeys ? deriveGrantSecret(razorpayKeySecret) : undefined
export const hasGrantSecret = Boolean(grantSecret)
// Live payments need Razorpay keys. Without them, production refuses to
// create orders (fail closed); only local dev and Vercel Preview get mock
// orders. Orders are also refused until the database confirms it holds the
// same grant key (see grantPathReady).
export const paymentsConfigured = hasRazorpayKeys
export const mockPaymentsAllowed =
  process.env.NODE_ENV !== 'production' || process.env.VERCEL_ENV === 'preview'

export const RAZORPAY_TIMEOUT_MS = 10_000
export const SUPABASE_TIMEOUT_MS = 10_000

const PAYMENT_ID_RE = /^pay_[A-Za-z0-9]{8,40}$/
const ORDER_ID_RE = /^order_[A-Za-z0-9]{8,40}$/
export const isPaymentId = (value) => PAYMENT_ID_RE.test(String(value || ''))
export const isOrderId = (value) => ORDER_ID_RE.test(String(value || ''))

export class PaymentError extends Error {
  constructor(code) {
    super(code)
    this.code = code
  }
}

// Every failure has a stable code. The browser shows the message and
// "Reference: payment_<stage>/<code>" so Support can tell exactly where it
// stopped. Messages never include secrets, signatures or tokens.
const SUPPORT = 'Please contact Help & Support with your payment ID.'
const MISMATCH = `This payment does not match a HexBridge Bid Credit order. ${SUPPORT}`
const PAID_NOT_ADDED = 'Your payment was received, but we could not add the credits yet. Please use "Recover credits" with your payment ID in a few minutes, or contact Help & Support.'
export const PAYMENT_ERRORS = {
  payments_not_configured: [503, 'Payments are not available right now. You have not been charged. Please contact Help & Support.'],
  not_signed_in: [401, 'Please sign in with a designer account to buy Bid Credits.'],
  not_admin: [403, 'Only the HexBridge admin can do this.'],
  not_designer: [403, 'Only designer accounts can buy Bid Credits.'],
  rate_limited: [429, 'Too many requests. Please wait a minute and try again.'],
  bad_package: [400, 'This Bid Credit pack is not available.'],
  missing_details: [400, 'Some payment details are missing. Please try again.'],
  bad_payment_id: [400, 'Please enter a valid Razorpay payment ID. It starts with "pay_".'],
  bad_signature: [400, 'We could not verify this payment. If money was taken, use "Recover credits" with your payment ID.'],
  payment_not_found: [404, 'We could not find this payment. Please check the payment ID.'],
  order_mismatch: [400, MISMATCH],
  not_credit_order: [400, MISMATCH],
  wrong_designer: [403, 'This payment belongs to a different HexBridge account.'],
  wrong_package: [400, MISMATCH],
  bad_currency: [400, MISMATCH],
  bad_amount: [400, MISMATCH],
  bad_credits: [400, MISMATCH],
  payment_pending: [202, 'Your bank has not confirmed this payment yet. Your credits will be added automatically once it is confirmed, usually within a few minutes. You can also use "Recover credits" later with your payment ID.'],
  payment_failed: [400, 'This payment did not complete, so no credits were added. If money was taken, your bank or Razorpay will return it.'],
  razorpay_timeout: [504, 'The payment service took too long to respond. Please try again in a minute.'],
  razorpay_unavailable: [502, 'The payment service is not responding. Please try again in a minute.'],
  order_already_paid: [409, `This order has already been paid and credited. ${SUPPORT}`],
  grant_failed: [502, PAID_NOT_ADDED],
  grant_timeout: [504, PAID_NOT_ADDED],
  grant_not_configured: [503, PAID_NOT_ADDED],
  server_error: [500, 'Something went wrong. Please try again.'],
}

export function paymentErrorBody(code, stage) {
  const [status, message] = PAYMENT_ERRORS[code] || PAYMENT_ERRORS.server_error
  const known = PAYMENT_ERRORS[code] ? code : 'server_error'
  return { status, body: { error: message, code: known, reference: `payment_${stage}/${known}` } }
}

// Logs a code and safe identifiers only (payment/order IDs are not
// secrets and are needed to reconcile). Never logs keys, tokens,
// signatures, request bodies or third-party error objects.
export function logPaymentIssue(stage, code, ids = {}) {
  const safe = {}
  if (isPaymentId(ids.paymentId)) safe.paymentId = ids.paymentId
  if (isOrderId(ids.orderId)) safe.orderId = ids.orderId
  console.error(`[payments] ${stage} ${code}`, safe)
}

export async function withTimeout(promise, ms, code) {
  let timer
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new PaymentError(code)), ms)
  })
  try {
    return await Promise.race([promise, timeout])
  } finally {
    clearTimeout(timer)
  }
}

function safeEqualHex(expected, received) {
  const value = String(received || '')
  if (!/^[0-9a-f]+$/i.test(value) || value.length !== expected.length) return false
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(value.toLowerCase()))
}

export function verifyCheckoutSignature({ orderId, paymentId, signature }, secret = razorpayKeySecret) {
  if (!secret || !isOrderId(orderId) || !isPaymentId(paymentId)) return false
  const expected = crypto.createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex')
  return safeEqualHex(expected, signature)
}

export function verifyWebhookSignature(rawBody, signature, secret) {
  if (!secret) return false
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex')
  return safeEqualHex(expected, signature)
}

// Amounts a pack may have been charged at: launch or regular price. Launch
// eligibility can change between order creation and a delayed webhook; the
// order amount is what was charged, but it must be one of this pack's
// published prices.
export function allowedAmountsPaise(packageId) {
  const pack = getPackage(packageId)
  return pack ? new Set([pack.launchPrice * 100, pack.regularPrice * 100]) : new Set()
}

// Pure check of a Razorpay payment + order. Returns the grant or throws a
// PaymentError. Client input is only ever an expectation to match.
export function checkPaymentAgainstOrder({ payment, order, expectedDesignerId = null, expectedPackageId = null, expectedOrderId = null }) {
  if (!payment?.id || !payment.order_id || !order?.id) throw new PaymentError('payment_not_found')
  if (payment.order_id !== order.id) throw new PaymentError('order_mismatch')
  if (expectedOrderId && order.id !== expectedOrderId) throw new PaymentError('order_mismatch')

  const designerId = order.notes?.designerId
  const packageId = order.notes?.packageId
  if (!designerId || !packageId) throw new PaymentError('not_credit_order')
  if (expectedDesignerId && designerId !== expectedDesignerId) throw new PaymentError('wrong_designer')
  if (expectedPackageId && packageId !== expectedPackageId) throw new PaymentError('wrong_package')

  const pack = getPackage(packageId)
  if (!pack) throw new PaymentError('not_credit_order')
  if (String(order.notes?.credits ?? '') !== String(pack.credits)) throw new PaymentError('bad_credits')

  if (payment.status === 'authorized' || payment.status === 'created') throw new PaymentError('payment_pending')
  if (payment.status !== 'captured') throw new PaymentError('payment_failed')

  if (payment.currency !== 'INR' || order.currency !== 'INR') throw new PaymentError('bad_currency')
  const amount = Number(payment.amount)
  if (!Number.isInteger(amount) || amount !== Number(order.amount) || !allowedAmountsPaise(packageId).has(amount)) {
    throw new PaymentError('bad_amount')
  }

  return {
    designerId,
    paymentId: payment.id,
    orderId: order.id,
    packageId: pack.id,
    name: pack.name,
    credits: pack.credits,
    amountPaise: amount,
    price: amount / 100,
  }
}

export function razorpayClient() {
  return new Razorpay({ key_id: razorpayKeyId, key_secret: razorpayKeySecret })
}

function razorpayFailure(error) {
  if (error instanceof PaymentError) return error
  const status = Number(error?.statusCode || error?.status || 0)
  if (status === 400 || status === 404) return new PaymentError('payment_not_found')
  return new PaymentError('razorpay_unavailable')
}

export async function createRazorpayOrder({ quote, designerId }, client = razorpayClient()) {
  try {
    return await withTimeout(client.orders.create({
      amount: quote.amountPaise,
      currency: 'INR',
      receipt: `hb_${quote.packageId}_${Date.now()}`,
      notes: {
        packageId: quote.packageId,
        credits: String(quote.credits),
        designerId,
        launchPrice: String(quote.isLaunchPrice),
      },
    }), RAZORPAY_TIMEOUT_MS, 'razorpay_timeout')
  } catch (error) {
    throw error instanceof PaymentError ? error : new PaymentError('razorpay_unavailable')
  }
}

export async function fetchVerifiedPayment({ paymentId, ...expected }, client = razorpayClient()) {
  if (!isPaymentId(paymentId)) throw new PaymentError('bad_payment_id')
  let payment, order
  try {
    payment = await withTimeout(client.payments.fetch(paymentId), RAZORPAY_TIMEOUT_MS, 'razorpay_timeout')
    if (!payment?.order_id) throw new PaymentError('not_credit_order')
    order = await withTimeout(client.orders.fetch(payment.order_id), RAZORPAY_TIMEOUT_MS, 'razorpay_timeout')
  } catch (error) {
    throw razorpayFailure(error)
  }
  return checkPaymentAgainstOrder({ payment, order, ...expected })
}

export function grantMessage(grant, issuedAt) {
  return [
    'hexbridge-grant-v1', grant.designerId, grant.paymentId, grant.orderId,
    grant.packageId, String(grant.credits), String(grant.amountPaise), 'INR', String(issuedAt),
  ].join('|')
}

export function signGrant(grant, issuedAt, secret = grantSecret) {
  return crypto.createHmac('sha256', secret).update(grantMessage(grant, issuedAt), 'utf8').digest('hex')
}

export function readinessProbe(secret = grantSecret) {
  return crypto.createHmac('sha256', secret).update('hexbridge-grant-ready-v1', 'utf8').digest('hex')
}

async function rpc(name, args, accessToken) {
  if (!supabaseUrl || !supabaseAnonKey) throw new PaymentError('grant_not_configured')
  return fetch(`${supabaseUrl}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: {
      apikey: supabaseAnonKey,
      // Signed-in designer when there is one (browser flow); the public
      // anon key for the webhook. Never the service key.
      Authorization: `Bearer ${accessToken || supabaseAnonKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(args),
    cache: 'no-store',
    signal: AbortSignal.timeout(SUPABASE_TIMEOUT_MS),
  })
}

const GRANT_CODES = {
  grant_not_configured: 'grant_not_configured',
  grant_order_already_paid: 'order_already_paid',
  grant_wrong_designer: 'wrong_designer',
  grant_not_designer: 'not_designer',
}

export function grantErrorCode(dbMessage) {
  return GRANT_CODES[dbMessage] || 'grant_failed'
}

let readyUntil = 0
const usableSecret = (secret) => typeof secret === 'string' && secret.length >= 32

export async function grantCredits(grant, { accessToken = null, now = Date.now(), fetchImpl = rpc, secret = grantSecret } = {}) {
  if (!usableSecret(secret)) throw new PaymentError('grant_not_configured')
  const issuedAt = Math.floor(now / 1000)
  let response
  try {
    response = await fetchImpl('grant_paid_credits_signed', {
      p_designer_id: grant.designerId,
      p_payment_id: grant.paymentId,
      p_order_id: grant.orderId,
      p_package_id: grant.packageId,
      p_credits: grant.credits,
      p_amount_paise: grant.amountPaise,
      p_issued_at: issuedAt,
      p_signature: signGrant(grant, issuedAt, secret),
    }, accessToken)
  } catch (error) {
    if (error instanceof PaymentError) throw error
    throw new PaymentError(error?.name === 'TimeoutError' || error?.name === 'AbortError' ? 'grant_timeout' : 'grant_failed')
  }
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    throw new PaymentError(grantErrorCode(typeof data?.message === 'string' ? data.message : ''))
  }
  if (!data || typeof data.balance !== 'number') throw new PaymentError('grant_failed')
  return { granted: Boolean(data.granted), alreadyGranted: Boolean(data.already_granted), balance: data.balance }
}

// Admin one-click setup: hand the derived key to the admin-only database
// function over HTTPS as the signed-in admin. Returns whether the database
// and this server now agree. The key is never logged or returned.
export async function connectGrantPath(adminAccessToken, { fetchImpl = rpc, secret = grantSecret } = {}) {
  if (!usableSecret(secret)) throw new PaymentError('payments_not_configured')
  readyUntil = 0
  let response
  try {
    response = await fetchImpl('set_payment_grant_secret', { p_secret: secret }, adminAccessToken)
  } catch (error) {
    throw new PaymentError(error?.name === 'TimeoutError' || error?.name === 'AbortError' ? 'grant_timeout' : 'grant_failed')
  }
  if (!response.ok) {
    const data = await response.json().catch(() => null)
    throw new PaymentError(data?.message === 'grant_admin_only' ? 'not_admin' : 'grant_failed')
  }
  return grantPathReady(adminAccessToken, { fetchImpl, secret, now: Date.now() })
}

// Before taking money, confirm the database can grant: its Vault secret
// must match ours. Cached briefly per server instance.
export async function grantPathReady(accessToken, { fetchImpl = rpc, now = Date.now(), secret = grantSecret } = {}) {
  if (!usableSecret(secret)) return false
  if (now < readyUntil) return true
  try {
    const response = await fetchImpl('payment_grant_ready', { p_probe: readinessProbe(secret) }, accessToken)
    const ready = response.ok && (await response.json().catch(() => false)) === true
    if (ready) readyUntil = now + 10 * 60_000
    return ready
  } catch {
    return false
  }
}
