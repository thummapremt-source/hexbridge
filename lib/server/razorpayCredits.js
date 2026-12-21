import Razorpay from 'razorpay'
import { packageQuote } from '../pricing'
import { getProfile, serviceHeaders, supabaseUrl } from './auth'

export const razorpayKeyId = process.env.RAZORPAY_KEY_ID?.trim()
export const razorpayKeySecret = process.env.RAZORPAY_KEY_SECRET?.trim()
export const hasRazorpayKeys = Boolean(
  razorpayKeyId && razorpayKeySecret &&
  razorpayKeyId !== 'dummy_key_id' && razorpayKeySecret !== 'dummy_key_secret'
)
export const mockPaymentsAllowed =
  process.env.NODE_ENV !== 'production' || process.env.VERCEL_ENV === 'preview'

export function razorpayClient() {
  return new Razorpay({ key_id: razorpayKeyId, key_secret: razorpayKeySecret })
}

// Fetch payment + order from Razorpay and bind every grant field to the
// order notes written server-side at creation. Client packageId is only a
// cross-check, never the source of credits/amount/designer.
export async function verifyCapturedPayment({ paymentId, expectedDesignerId = null, expectedPackageId = null }) {
  const razorpay = razorpayClient()
  const payment = await razorpay.payments.fetch(paymentId)
  if (!payment?.order_id) return null
  const order = await razorpay.orders.fetch(payment.order_id)
  const designerId = order.notes?.designerId
  const packageId = order.notes?.packageId
  if (!designerId || !packageId) return null
  if (expectedDesignerId && designerId !== expectedDesignerId) return null
  if (expectedPackageId && packageId !== expectedPackageId) return null

  const profile = await getProfile(designerId, 'id,role,created_at')
  if (!profile || profile.role !== 'designer') return null
  const quote = packageQuote(packageId, { profileCreatedAt: profile.created_at })
  if (!quote) return null

  // Launch eligibility can change between order creation and a delayed
  // webhook. The order amount is the amount actually charged, so accept
  // either the current quote or the other published price for the same
  // package, but never a different package's amount.
  const allowedAmounts = new Set([quote.launchPrice * 100, quote.regularPrice * 100])
  const ok =
    ['captured', 'authorized'].includes(payment.status) &&
    payment.currency === 'INR' &&
    order.currency === 'INR' &&
    payment.amount === order.amount &&
    allowedAmounts.has(payment.amount) &&
    String(order.notes?.credits || '') === String(quote.credits)
  if (!ok) return null

  return {
    designerId,
    orderId: order.id,
    paymentId: payment.id,
    quote: { ...quote, amountPaise: payment.amount, price: payment.amount / 100 },
  }
}

export async function grantPaidCredits({ designerId, quote, paymentId, orderId }) {
  if (!supabaseUrl) return { ok: false, status: 503 }
  const response = await fetch(`${supabaseUrl}/rest/v1/rpc/grant_paid_credits`, {
    method: 'POST',
    headers: serviceHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      p_designer_id: designerId,
      p_credits: quote.credits,
      p_payment_reference: paymentId,
      p_package_id: quote.packageId,
      p_amount_paise: quote.amountPaise,
      p_razorpay_order_id: orderId,
    }),
    cache: 'no-store',
  })
  if (!response.ok) {
    console.error('grant_paid_credits failed', response.status, (await response.text().catch(() => '')).slice(0, 500))
    return { ok: false, status: 502 }
  }
  return { ok: true, newBalance: await response.json().catch(() => null) }
}
