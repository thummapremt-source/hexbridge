import crypto from 'crypto'
import { NextResponse } from 'next/server'
import {
  grantPaidCredits,
  hasRazorpayKeys,
  verifyCapturedPayment,
} from '../../../../lib/server/razorpayCredits'

// Razorpay webhook: configure RAZORPAY_WEBHOOK_SECRET in Vercel (value is
// never in code) and point Razorpay to /api/razorpay/webhook for
// payment.captured / order.paid. Grant is idempotent on payment id in
// grant_paid_credits, so webhook + browser verify cannot double-grant.
export async function POST(request) {
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim()
  if (!webhookSecret || !hasRazorpayKeys) {
    return NextResponse.json({ error: 'Webhook is not configured.' }, { status: 503 })
  }
  const rawBody = await request.text()
  const signature = request.headers.get('x-razorpay-signature') || ''
  const expected = crypto.createHmac('sha256', webhookSecret).update(rawBody).digest('hex')
  const valid =
    expected.length === signature.length &&
    crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature))
  if (!valid) return NextResponse.json({ error: 'Invalid signature.' }, { status: 400 })

  let event
  try {
    event = JSON.parse(rawBody)
  } catch {
    return NextResponse.json({ error: 'Invalid payload.' }, { status: 400 })
  }

  if (!['payment.captured', 'order.paid'].includes(event.event)) {
    return NextResponse.json({ ok: true, ignored: event.event || null })
  }
  const paymentId = event.payload?.payment?.entity?.id
  if (!paymentId) return NextResponse.json({ ok: true, ignored: 'missing-payment' })

  try {
    // Do not trust webhook entity fields for the grant; refetch and bind
    // designer/package/amount/currency from the Razorpay order notes.
    const verified = await verifyCapturedPayment({ paymentId })
    if (!verified) {
      // Acknowledge to stop retries for payments that are not HexBridge
      // credit orders; log for manual reconciliation.
      console.error('Razorpay webhook payment did not verify as a credit order', paymentId)
      return NextResponse.json({ ok: true, ignored: 'unverified-payment' })
    }
    const grant = await grantPaidCredits(verified)
    if (!grant.ok) {
      // Non-2xx asks Razorpay to retry; grant is idempotent.
      return NextResponse.json({ error: 'Credit grant failed.' }, { status: 502 })
    }
    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error('Razorpay webhook error:', error)
    return NextResponse.json({ error: 'Webhook processing failed.' }, { status: 500 })
  }
}
