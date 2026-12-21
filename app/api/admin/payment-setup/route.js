import { NextResponse } from 'next/server'
import { getAuthenticatedUser, isAdminUser, rateLimit } from '../../../../lib/server/auth'
import {
  PaymentError,
  connectGrantPath,
  grantPathReady,
  hasRazorpayKeys,
  logPaymentIssue,
  paymentErrorBody,
} from '../../../../lib/server/razorpayCredits'

// Admin-only one-click payments setup. Runs as the signed-in admin (their
// own token, no service key). The server derives the grant key from the
// Razorpay secret it already holds and stores it in Supabase Vault through
// set_payment_grant_secret, which only an admin JWT may call. The key is
// never returned, logged or shown; the response is just a status.

function fail(code, stage) {
  if (code !== 'rate_limited') logPaymentIssue(stage, code)
  const { status, body } = paymentErrorBody(code, stage)
  return NextResponse.json(body, { status })
}

async function adminUser(request) {
  const user = await getAuthenticatedUser(request)
  if (!user || !isAdminUser(user)) throw new PaymentError('not_admin')
  return user
}

// Status: is the database ready to grant credits for this server?
export async function GET(request) {
  const stage = 'setup_status'
  try {
    const user = await adminUser(request)
    const ready = hasRazorpayKeys ? await grantPathReady(user.accessToken) : false
    return NextResponse.json({ ready, razorpayConfigured: hasRazorpayKeys })
  } catch (error) {
    return fail(error instanceof PaymentError ? error.code : 'server_error', stage)
  }
}

// Connect: store the derived key, then confirm both sides agree.
export async function POST(request) {
  const stage = 'setup'
  try {
    const user = await adminUser(request)
    if (!rateLimit(`payment-setup:${user.id}`, { limit: 5, windowMs: 60_000 })) return fail('rate_limited', stage)
    if (!hasRazorpayKeys) return fail('payments_not_configured', stage)
    const ready = await connectGrantPath(user.accessToken)
    return NextResponse.json({ ready, razorpayConfigured: true })
  } catch (error) {
    return fail(error instanceof PaymentError ? error.code : 'server_error', stage)
  }
}
