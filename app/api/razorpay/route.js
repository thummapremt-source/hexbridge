import crypto from 'crypto'
import { NextResponse } from 'next/server'
import { packageQuote } from '../../../lib/pricing'
import {
  clientIp,
  getAuthenticatedUser,
  getProfile,
  rateLimit,
} from '../../../lib/server/auth'
import {
  grantPaidCredits,
  hasRazorpayKeys,
  mockPaymentsAllowed,
  razorpayClient,
  razorpayKeySecret,
  verifyCapturedPayment,
} from '../../../lib/server/razorpayCredits'

async function getDesigner(request) {
  const user = await getAuthenticatedUser(request)
  if (!user) return null
  const profile = await getProfile(user.id, 'id,role,created_at')
  return profile?.role === 'designer' ? profile : null
}

export async function POST(request) {
  try {
    if (!rateLimit(`razorpay-order:${clientIp(request)}`, { limit: 20, windowMs: 60_000 })) {
      return NextResponse.json({ error: 'Too many requests. Please wait a minute.' }, { status: 429 })
    }
    const body = await request.json().catch(() => ({}))
    if (!packageQuote(body.packageId, {})) {
      return NextResponse.json({ error: 'This Bid Credit pack is not available.' }, { status: 400 })
    }
    const profile = await getDesigner(request)
    if (!profile) {
      return NextResponse.json({ error: 'Please sign in with a designer account to buy Bid Credits.' }, { status: 401 })
    }
    if (!rateLimit(`razorpay-order-user:${profile.id}`, { limit: 10, windowMs: 60_000 })) {
      return NextResponse.json({ error: 'Too many requests. Please wait a minute.' }, { status: 429 })
    }
    const quote = packageQuote(body.packageId, { profileCreatedAt: profile.created_at })

    if (!hasRazorpayKeys) {
      if (!mockPaymentsAllowed) {
        return NextResponse.json({ error: 'Payments are not available yet. Please contact Help & Support.' }, { status: 503 })
      }
      return NextResponse.json({
        orderId: `mock_order_${Date.now()}`,
        paymentId: `mock_payment_${Date.now()}`,
        mock: true,
        ...quote,
      })
    }

    const order = await razorpayClient().orders.create({
      amount: quote.amountPaise,
      currency: 'INR',
      receipt: `hb_${quote.packageId}_${Date.now()}`,
      notes: {
        packageId: quote.packageId,
        credits: String(quote.credits),
        designerId: profile.id,
        launchPrice: String(quote.isLaunchPrice),
      },
    })
    return NextResponse.json({ orderId: order.id, mock: false, ...quote })
  } catch (error) {
    console.error('Razorpay order error:', error)
    return NextResponse.json({ error: 'We could not start the payment. Please try again.' }, { status: 500 })
  }
}

export async function PUT(request) {
  try {
    const body = await request.json().catch(() => ({}))
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, packageId } = body
    const profile = await getDesigner(request)
    if (!profile) {
      return NextResponse.json({ error: 'Please sign in with a designer account.' }, { status: 401 })
    }
    if (!rateLimit(`razorpay-verify:${profile.id}`, { limit: 20, windowMs: 60_000 })) {
      return NextResponse.json({ error: 'Too many requests. Please wait a minute.' }, { status: 429 })
    }

    if (!hasRazorpayKeys) {
      if (!mockPaymentsAllowed) {
        return NextResponse.json({ error: 'Payments are not available yet.' }, { status: 503 })
      }
      const quote = packageQuote(packageId, { profileCreatedAt: profile.created_at })
      if (!quote) return NextResponse.json({ error: 'This Bid Credit pack is not available.' }, { status: 400 })
      return NextResponse.json({ verified: true, mock: true, grantViaClient: true, ...quote })
    }

    if (!razorpay_payment_id || (!body.recover && (!razorpay_order_id || !razorpay_signature))) {
      return NextResponse.json({ error: 'Some payment details are missing. Please try again.' }, { status: 400 })
    }

    if (!body.recover) {
      const expected = crypto
        .createHmac('sha256', razorpayKeySecret)
        .update(`${razorpay_order_id}|${razorpay_payment_id}`)
        .digest('hex')
      const signature = String(razorpay_signature)
      const valid =
        expected.length === signature.length &&
        crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature))
      if (!valid) {
        return NextResponse.json({ error: 'Payment verification failed.' }, { status: 400 })
      }
    }

    // Both normal and recovery paths now fetch payment + order and bind
    // designer/package/credits/amount/currency before granting.
    const verified = await verifyCapturedPayment({
      paymentId: razorpay_payment_id,
      expectedDesignerId: profile.id,
      expectedPackageId: packageId || null,
    })
    if (!verified || (!body.recover && verified.orderId !== razorpay_order_id)) {
      return NextResponse.json({ error: 'Payment verification failed.' }, { status: 400 })
    }

    const grant = await grantPaidCredits(verified)
    if (!grant.ok) {
      return NextResponse.json(
        { error: 'Your payment was successful, but we could not add the credits. Please contact Help & Support with your payment ID.' },
        { status: grant.status }
      )
    }
    return NextResponse.json({
      verified: true,
      grantViaClient: false,
      newBalance: grant.newBalance,
      ...verified.quote,
    })
  } catch (error) {
    console.error('Razorpay verification error:', error)
    return NextResponse.json({ error: 'Payment verification failed.' }, { status: 500 })
  }
}
