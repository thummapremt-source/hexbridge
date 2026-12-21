import { NextResponse } from 'next/server'
import {
  PaymentError,
  fetchVerifiedPayment,
  grantCredits,
  hasRazorpayKeys,
  logPaymentIssue,
  verifyWebhookSignature,
} from '../../../../lib/server/razorpayCredits'

// Razorpay webhook: the safety net when the browser closes before the
// checkout is verified. Set RAZORPAY_WEBHOOK_SECRET in Vercel (never in
// code) and point Razorpay to /api/razorpay/webhook for payment.captured
// and order.paid. The grant runs as anon with a signed voucher (no
// service key) and is idempotent on payment ID, so the webhook and the
// browser cannot both add credits.
export async function POST(request) {
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim()
  if (!webhookSecret || !hasRazorpayKeys) {
    return NextResponse.json({ error: 'Webhook is not configured.', reference: 'payment_webhook/not_configured' }, { status: 503 })
  }
  const rawBody = await request.text()
  if (!verifyWebhookSignature(rawBody, request.headers.get('x-razorpay-signature') || '', webhookSecret)) {
    return NextResponse.json({ error: 'Invalid signature.', reference: 'payment_webhook/bad_signature' }, { status: 400 })
  }

  let event
  try {
    event = JSON.parse(rawBody)
  } catch {
    return NextResponse.json({ error: 'Invalid payload.', reference: 'payment_webhook/bad_payload' }, { status: 400 })
  }
  if (!['payment.captured', 'order.paid'].includes(event?.event)) {
    return NextResponse.json({ ok: true, ignored: typeof event?.event === 'string' ? event.event : null })
  }
  const paymentId = event.payload?.payment?.entity?.id
  if (!paymentId) return NextResponse.json({ ok: true, ignored: 'missing-payment' })

  try {
    // Never trust webhook entity fields for the grant: refetch from
    // Razorpay and bind designer/pack/amount/currency to the order notes.
    const grant = await fetchVerifiedPayment({ paymentId })
    await grantCredits(grant)
    return NextResponse.json({ ok: true })
  } catch (error) {
    const code = error instanceof PaymentError ? error.code : 'server_error'
    // Not a HexBridge credit order, not captured yet, or permanently
    // mismatched: acknowledge so Razorpay stops retrying; logged for
    // reconciliation. payment.captured arrives later for pending payments.
    const acknowledge = [
      'bad_payment_id', 'payment_not_found', 'not_credit_order', 'order_mismatch', 'wrong_package',
      'bad_currency', 'bad_amount', 'bad_credits', 'payment_pending', 'payment_failed',
      'order_already_paid', 'wrong_designer', 'not_designer',
    ].includes(code)
    if (code !== 'payment_pending') logPaymentIssue('webhook', code, { paymentId })
    if (acknowledge) return NextResponse.json({ ok: true, ignored: code })
    // Grant or Razorpay temporarily failing: non-2xx so Razorpay retries.
    return NextResponse.json({ error: 'Credit grant failed.', reference: `payment_webhook/${code}` }, { status: 502 })
  }
}
