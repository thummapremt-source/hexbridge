import crypto from 'crypto'
import Razorpay from 'razorpay'
import { NextResponse } from 'next/server'
import { packageQuote } from '../../../lib/pricing'

// Phase 2 pricing alignment.
// - The client sends only a packageId. Amount and credits are always
//   calculated here from lib/pricing.js; client-sent amounts are ignored.
// - The designer's Supabase access token identifies them so launch /
//   founding-member eligibility comes from their profile created_at,
//   not from anything the client claims.
// - Mock orders are allowed only in development / Vercel preview. In
//   production without Razorpay keys, purchases fail closed instead of
//   granting free credits (the previous behaviour).

const keyId = process.env.RAZORPAY_KEY_ID?.trim()
const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim()
const hasRazorpayKeys = Boolean(
  keyId && keySecret && keyId !== 'dummy_key_id' && keySecret !== 'dummy_key_secret'
)
const mockAllowed =
  process.env.NODE_ENV !== 'production' || process.env.VERCEL_ENV === 'preview'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/$/, '')
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim()
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()

async function getDesignerProfile(request) {
  const authHeader = request.headers.get('authorization') || ''
  const token = authHeader.replace(/^Bearer\s+/i, '')
  if (!token || !supabaseUrl || !supabaseAnonKey) return null

  const userResponse = await fetch(`${supabaseUrl}/auth/v1/user`, {
    headers: { apikey: supabaseAnonKey, Authorization: `Bearer ${token}` },
  })
  if (!userResponse.ok) return null
  const user = await userResponse.json()
  if (!user?.id) return null

  const profileResponse = await fetch(
    `${supabaseUrl}/rest/v1/profiles?id=eq.${user.id}&select=id,role,created_at`,
    { headers: { apikey: supabaseAnonKey, Authorization: `Bearer ${token}` } }
  )
  if (!profileResponse.ok) return null
  const profiles = await profileResponse.json()
  const profile = Array.isArray(profiles) ? profiles[0] : null
  if (!profile || profile.role !== 'designer') return null
  return profile
}

export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}))
    const quote = packageQuote(body.packageId, {})
    if (!quote) {
      return NextResponse.json({ error: 'Unknown credit package.' }, { status: 400 })
    }

    const profile = await getDesignerProfile(request)
    if (!profile) {
      return NextResponse.json(
        { error: 'Please sign in as a designer to buy Bid Credits.' },
        { status: 401 }
      )
    }

    // Re-quote with the designer's join date for founding-price eligibility.
    const designerQuote = packageQuote(body.packageId, {
      profileCreatedAt: profile.created_at,
    })

    if (!hasRazorpayKeys) {
      if (!mockAllowed) {
        return NextResponse.json(
          { error: 'Payments are not configured yet. Please contact support.' },
          { status: 503 }
        )
      }
      return NextResponse.json({
        orderId: `mock_order_${Date.now()}`,
        paymentId: `mock_payment_${Date.now()}`,
        mock: true,
        ...designerQuote,
      })
    }

    const razorpay = new Razorpay({ key_id: keyId, key_secret: keySecret })
    const order = await razorpay.orders.create({
      amount: designerQuote.amountPaise,
      currency: 'INR',
      receipt: `hb_${designerQuote.packageId}_${Date.now()}`,
      notes: {
        packageId: designerQuote.packageId,
        credits: String(designerQuote.credits),
        designerId: profile.id,
        launchPrice: String(designerQuote.isLaunchPrice),
      },
    })

    return NextResponse.json({
      orderId: order.id,
      mock: false,
      ...designerQuote,
    })
  } catch (error) {
    console.error('Razorpay order error:', error)
    return NextResponse.json(
      { error: 'Payment order could not be created. Please try again.' },
      { status: 500 }
    )
  }
}

// Verify a completed Razorpay payment signature server-side before credits
// are granted. If a Supabase service-role key is configured and the Phase 2
// migration has been applied, credits are granted here via the
// service-role-only grant_paid_credits RPC (idempotent on payment id).
// Otherwise the client falls back to the legacy add_bid_credits RPC, which
// the migration revokes — see supabase/phase2-pricing-alignment.sql.
export async function PUT(request) {
  try {
    const body = await request.json().catch(() => ({}))
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, packageId } = body

    const profile = await getDesignerProfile(request)
    if (!profile) {
      console.error('Razorpay verify failed: designer profile not found for session')
      return NextResponse.json({ error: 'Please sign in as a designer.' }, { status: 401 })
    }

    let quote = packageQuote(packageId, { profileCreatedAt: profile.created_at })
    if (!quote && !body.recover) {
      return NextResponse.json({ error: 'Unknown credit package.' }, { status: 400 })
    }

    if (!hasRazorpayKeys) {
      if (!mockAllowed) {
        return NextResponse.json({ error: 'Payments are not configured yet.' }, { status: 503 })
      }
      return NextResponse.json({ verified: true, mock: true, grantViaClient: true, ...quote })
    }

    if (!razorpay_payment_id || (!body.recover && (!razorpay_order_id || !razorpay_signature))) {
      return NextResponse.json({ error: 'Missing payment details.' }, { status: 400 })
    }

    let verifiedOrderId = razorpay_order_id
    if (body.recover) {
      // Recovery path: do not trust the browser. Fetch the payment and
      // order from Razorpay and check amount, currency, status and the
      // designer/package notes written when the order was created.
      const razorpay = new Razorpay({ key_id: keyId, key_secret: keySecret })
      const payment = await razorpay.payments.fetch(razorpay_payment_id)
      verifiedOrderId = payment.order_id
      const order = await razorpay.orders.fetch(verifiedOrderId)
      if (!quote) quote = packageQuote(order.notes?.packageId, { profileCreatedAt: profile.created_at })
      if (!quote) return NextResponse.json({ error: 'Unknown credit package.' }, { status: 400 })
      const paymentOk =
        ['captured', 'authorized'].includes(payment.status) &&
        payment.amount === quote.amountPaise &&
        payment.currency === 'INR' &&
        order.amount === quote.amountPaise &&
        order.currency === 'INR' &&
        order.notes?.designerId === profile.id &&
        order.notes?.packageId === quote.packageId
      if (!paymentOk) {
        console.error('Razorpay recovery check failed', {
          paymentStatus: payment.status,
          paymentAmount: payment.amount,
          orderAmount: order.amount,
          currency: payment.currency,
        })
        return NextResponse.json({ error: 'Payment verification failed.' }, { status: 400 })
      }
    } else {
      const expected = crypto
        .createHmac('sha256', keySecret)
        .update(`${razorpay_order_id}|${razorpay_payment_id}`)
        .digest('hex')
      const signatureValid =
        expected.length === String(razorpay_signature).length &&
        crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(String(razorpay_signature)))
      if (!signatureValid) {
        console.error('Razorpay verify failed: signature mismatch')
        return NextResponse.json({ error: 'Payment verification failed.' }, { status: 400 })
      }
    }

    if (!serviceRoleKey || !supabaseUrl) {
      console.error('Credit grant is not configured: missing Supabase service key or URL')
      return NextResponse.json(
        { error: 'Payment succeeded, but credits could not be added. Please contact support with your payment ID.' },
        { status: 503 }
      )
    }

    {
      // Legacy service_role JWTs are sent as apikey + Bearer. New
      // sb_secret_ keys must be sent only as apikey; Supabase rejects
      // them as a Bearer token.
      const grantHeaders = {
        apikey: serviceRoleKey,
        'Content-Type': 'application/json',
      }
      if (!serviceRoleKey.startsWith('sb_secret_')) {
        grantHeaders.Authorization = `Bearer ${serviceRoleKey}`
      }
      const grantResponse = await fetch(`${supabaseUrl}/rest/v1/rpc/grant_paid_credits`, {
        method: 'POST',
        headers: grantHeaders,
        body: JSON.stringify({
          p_designer_id: profile.id,
          p_credits: quote.credits,
          p_payment_reference: razorpay_payment_id,
          p_package_id: quote.packageId,
          p_amount_paise: quote.amountPaise,
          p_razorpay_order_id: verifiedOrderId,
        }),
      })
      if (grantResponse.ok) {
        const newBalance = await grantResponse.json().catch(() => null)
        return NextResponse.json({ verified: true, grantViaClient: false, newBalance, ...quote })
      }
      const grantError = await grantResponse.text().catch(() => '')
      console.error(
        'grant_paid_credits failed',
        grantResponse.status,
        grantError.slice(0, 500)
      )
      return NextResponse.json(
        { error: 'Payment succeeded, but credits could not be added. Please contact support with your payment ID.' },
        { status: 502 }
      )
    }
  } catch (error) {
    console.error('Razorpay verification error:', error)
    return NextResponse.json({ error: 'Payment verification failed.' }, { status: 500 })
  }
}
