import { NextResponse } from 'next/server'
import { packageQuote } from '../../../lib/pricing'
import {
  clientIp,
  getAuthenticatedUser,
  getOwnProfile,
  rateLimit,
} from '../../../lib/server/auth'
import {
  PaymentError,
  createRazorpayOrder,
  fetchVerifiedPayment,
  grantCredits,
  grantPathReady,
  isOrderId,
  isPaymentId,
  logPaymentIssue,
  mockPaymentsAllowed,
  paymentErrorBody,
  paymentsConfigured,
  verifyCheckoutSignature,
} from '../../../lib/server/razorpayCredits'

// No Supabase service key here. The designer is identified from their own
// session; credits are granted by grant_paid_credits_signed after the
// payment is verified with Razorpay (see lib/server/razorpayCredits.js).

function fail(code, stage, ids) {
  if (!['rate_limited', 'not_signed_in', 'bad_package', 'payment_pending'].includes(code)) {
    logPaymentIssue(stage, code, ids)
  }
  const { status, body } = paymentErrorBody(code, stage)
  return NextResponse.json(body, { status })
}

async function signedInDesigner(request) {
  const user = await getAuthenticatedUser(request)
  if (!user) throw new PaymentError('not_signed_in')
  const profile = await getOwnProfile(user, 'id,role,created_at')
  if (!profile) throw new PaymentError('not_signed_in')
  if (profile.role !== 'designer') throw new PaymentError('not_designer')
  return { user, profile }
}

// Create a Razorpay order. Amount, credits and designer come from the
// server only; the browser sends just the pack ID.
export async function POST(request) {
  const stage = 'order'
  try {
    if (!rateLimit(`razorpay-order:${clientIp(request)}`, { limit: 20, windowMs: 60_000 })) return fail('rate_limited', stage)
    const body = await request.json().catch(() => ({}))
    if (!packageQuote(body.packageId, {})) return fail('bad_package', stage)

    const { user, profile } = await signedInDesigner(request)
    if (!rateLimit(`razorpay-order-user:${profile.id}`, { limit: 10, windowMs: 60_000 })) return fail('rate_limited', stage)
    const quote = packageQuote(body.packageId, { profileCreatedAt: profile.created_at })

    if (!paymentsConfigured) {
      if (!mockPaymentsAllowed) return fail('payments_not_configured', stage)
      // Local dev / Vercel Preview only. The browser never mints credits
      // from a mock order.
      return NextResponse.json({ orderId: `mock_order_${Date.now()}`, mock: true, ...quote })
    }

    // Fail closed: never charge a designer if the database cannot grant.
    if (!(await grantPathReady(user.accessToken))) return fail('payments_not_configured', stage)

    const order = await createRazorpayOrder({ quote, designerId: profile.id })
    return NextResponse.json({ orderId: order.id, mock: false, ...quote })
  } catch (error) {
    return fail(error instanceof PaymentError ? error.code : 'server_error', stage)
  }
}

// Verify a completed checkout (signature from Razorpay Checkout) or, with
// recover: true, re-check a payment ID the designer enters later. Both
// paths fetch the payment and order from Razorpay and grant at most once.
export async function PUT(request) {
  const body = await request.json().catch(() => ({}))
  const recover = body.recover === true
  const stage = recover ? 'recover' : 'verify'
  const paymentId = typeof body.razorpay_payment_id === 'string' ? body.razorpay_payment_id.trim() : ''
  const orderId = typeof body.razorpay_order_id === 'string' ? body.razorpay_order_id.trim() : ''
  const ids = { paymentId, orderId }
  try {
    const { user, profile } = await signedInDesigner(request)
    if (!rateLimit(`razorpay-verify:${profile.id}`, { limit: 20, windowMs: 60_000 })) return fail('rate_limited', stage)

    if (!paymentsConfigured) {
      if (!mockPaymentsAllowed) return fail('payments_not_configured', stage)
      const quote = packageQuote(body.packageId, { profileCreatedAt: profile.created_at })
      if (!quote) return fail('bad_package', stage)
      return NextResponse.json({ verified: true, mock: true, grantViaClient: true, ...quote })
    }

    if (!paymentId) return fail('missing_details', stage, ids)
    if (!isPaymentId(paymentId)) return fail('bad_payment_id', stage, ids)
    if (!recover) {
      if (!isOrderId(orderId) || !body.razorpay_signature) return fail('missing_details', stage, ids)
      if (!verifyCheckoutSignature({ orderId, paymentId, signature: body.razorpay_signature })) {
        return fail('bad_signature', stage, ids)
      }
    }

    const grant = await fetchVerifiedPayment({
      paymentId,
      expectedDesignerId: profile.id,
      expectedPackageId: typeof body.packageId === 'string' ? body.packageId : null,
      expectedOrderId: recover ? null : orderId,
    })
    const result = await grantCredits(grant, { accessToken: user.accessToken })
    return NextResponse.json({
      verified: true,
      grantViaClient: false,
      alreadyGranted: result.alreadyGranted,
      newBalance: result.balance,
      packageId: grant.packageId,
      name: grant.name,
      credits: grant.credits,
      price: grant.price,
      paymentId: grant.paymentId,
    })
  } catch (error) {
    return fail(error instanceof PaymentError ? error.code : 'server_error', stage, ids)
  }
}
