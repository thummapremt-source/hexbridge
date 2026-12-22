'use client'

import { useEffect, useState } from 'react'
import { supabase } from '../../../lib/supabaseClient'
import { useRouter } from 'next/navigation'
import Sidebar from '../../../components/Sidebar'
import {
  BID_TIER_COSTS,
  CREDIT_PACKAGES,
  FREE_CREDITS_ON_VERIFICATION,
  formatRupees,
  isLaunchPriceEligible,
  packageQuote,
} from '../../../lib/pricing'

const loadRazorpayScript = () => new Promise((resolve) => {
  if (window.Razorpay) {
    resolve(true)
    return
  }

  const script = document.createElement('script')
  script.src = 'https://checkout.razorpay.com/v1/checkout.js'
  script.onload = () => resolve(true)
  script.onerror = () => resolve(false)
  document.body.appendChild(script)
})

export default function BuyBidsPage() {
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [designer, setDesigner] = useState(false)
  const [bidCredits, setBidCredits] = useState(0)
  const [buying, setBuying] = useState(null)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [creditsReady, setCreditsReady] = useState(true)
  const [profileCreatedAt, setProfileCreatedAt] = useState(null)
  const [recoveryPaymentId, setRecoveryPaymentId] = useState('')
  const [recovering, setRecovering] = useState(false)

  useEffect(() => {
    async function loadProfile() {
      try {
        if (!supabase) {
          router.push('/login')
          return
        }

        const { data: { user } } = await supabase.auth.getUser()
        if (!user) {
          router.push('/login')
          return
        }

        const { data: profile, error: profileError } = await supabase
          .from('profiles')
          .select('role, created_at')
          .eq('id', user.id)
          .single()

        if (profileError) throw profileError
        if (profile?.role !== 'designer') {
          setDesigner(false)
          return
        }

        setDesigner(true)
        setProfileCreatedAt(profile.created_at || null)

        // 2 free credits after profile completion + verification. The grant
        // RPC ships with the Phase 2 DB migration (pending approval); until
        // it exists this call fails harmlessly and no credits are faked.
        const { data: freeGrant } = await supabase.rpc('grant_free_credits_if_eligible')
        if (typeof freeGrant === 'number') {
          setBidCredits(freeGrant)
        }

        const { data: creditsProfile, error: creditsError } = await supabase
          .from('profiles')
          .select('bid_credits')
          .eq('id', user.id)
          .single()

        if (creditsError) {
          if (creditsError.code === '42703') {
            setCreditsReady(false)
            setError('Bid Credits are not available yet. Please contact Help & Support.')
            return
          }
          throw creditsError
        }

        setBidCredits(creditsProfile?.bid_credits || 0)
      } catch (loadError) {
        console.error('Unable to load designer profile:', loadError)
        setError('We could not load your Bid Credits. Please try again.')
      } finally {
        setLoading(false)
      }
    }

    loadProfile()
  }, [router])

  const authHeaders = async () => {
    const { data: { session } } = await supabase.auth.getSession()
    return session?.access_token
      ? { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` }
      : { 'Content-Type': 'application/json' }
  }

  // Server errors carry a reference such as payment_verify/bad_amount so
  // Support can see exactly where a payment stopped.
  const readPaymentResponse = async (response) => {
    const data = await response.json().catch(() => ({}))
    const reference = typeof data.reference === 'string' ? ` (Reference: ${data.reference})` : ''
    return {
      ...data,
      pending: data.code === 'payment_pending',
      failed: !response.ok || Boolean(data.error),
      text: data.error ? `${data.error}${reference}` : '',
    }
  }

  const handleRecovery = async () => {
    const paymentId = recoveryPaymentId.trim()
    if (!paymentId) return
    setRecovering(true)
    setMessage('')
    setError('')
    try {
      const response = await fetch('/api/razorpay', {
        method: 'PUT',
        headers: await authHeaders(),
        body: JSON.stringify({ razorpay_payment_id: paymentId, recover: true }),
      })
      const recovered = await readPaymentResponse(response)
      if (recovered.pending) {
        setMessage(recovered.text)
        return
      }
      if (recovered.failed) throw new Error(recovered.text || 'We could not recover your credits.')
      if (typeof recovered.newBalance === 'number') setBidCredits(recovered.newBalance)
      setMessage(recovered.alreadyGranted
        ? `These ${recovered.credits} Bid Credits were already added to your account for this payment.`
        : `${recovered.name} pack recovered. ${recovered.credits} Bid Credits added.`)
      setRecoveryPaymentId('')
    } catch (recoveryError) {
      setError(recoveryError?.message || 'We could not recover your credits. Please contact Help & Support and include your payment ID.')
    } finally {
      setRecovering(false)
    }
  }

  const handlePurchase = async (pack) => {
    setBuying(pack.id)
    setMessage('')
    setError('')

    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) {
        router.push('/login')
        return
      }

      const { data: contactProfile } = await supabase
        .from('profiles')
        .select('full_name, phone')
        .eq('id', user.id)
        .single()
      const indianPhone = String(contactProfile?.phone || '').replace(/\D/g, '').slice(-10)

      const scriptLoaded = await loadRazorpayScript()
      if (!scriptLoaded) throw new Error('Payment service is unavailable. Please try again.')

      // Server calculates amount + credits from packageId only.
      const orderResponse = await fetch('/api/razorpay', {
        method: 'POST',
        headers: await authHeaders(),
        body: JSON.stringify({ packageId: pack.id }),
      })
      const order = await readPaymentResponse(orderResponse)
      if (order.failed) throw new Error(order.text || 'We could not start the payment. Please try again.')

      if (order.mock) {
        // Preview mock only: never mint credits from the browser.
        setMessage(`Preview only: ${order.name} package order created. No credits were added.`)
        setBuying(null)
        return
      }

      if (!window.Razorpay || !order.orderId) {
        throw new Error('We could not start the payment. Please try again.')
      }

      const razorpay = new window.Razorpay({
        key: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID,
        amount: order.amountPaise,
        currency: 'INR',
        name: 'HexBridge',
        description: `${order.name} — ${order.credits} Bid Credits`,
        order_id: order.orderId,
        handler: async (response) => {
          try {
            const verifyResponse = await fetch('/api/razorpay', {
              method: 'PUT',
              headers: await authHeaders(),
              body: JSON.stringify({
                packageId: pack.id,
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
              }),
            })
            const verified = await readPaymentResponse(verifyResponse)
            if (verified.pending) {
              setMessage(`${verified.text} Payment ID: ${response.razorpay_payment_id}`)
              return
            }
            if (verified.failed) {
              throw new Error(verified.text || 'We could not verify your payment.')
            }
            if (typeof verified.newBalance === 'number') {
              setBidCredits(verified.newBalance)
            }
            setMessage(`${verified.name} pack purchased. ${verified.credits} Bid Credits added.`)
          } catch (creditError) {
            console.error('Unable to add purchased bid credits:', creditError?.message)
            try {
              const recoveryResponse = await fetch('/api/razorpay', {
                method: 'PUT',
                headers: await authHeaders(),
                body: JSON.stringify({
                  packageId: pack.id,
                  razorpay_payment_id: response.razorpay_payment_id,
                  recover: true,
                }),
              })
              const recovered = await readPaymentResponse(recoveryResponse)
              if (recovered.pending) {
                setMessage(`${recovered.text} Payment ID: ${response.razorpay_payment_id}`)
                return
              }
              if (recovered.failed) throw new Error(recovered.text || 'We could not recover your credits.')
              if (typeof recovered.newBalance === 'number') setBidCredits(recovered.newBalance)
              setMessage(`${recovered.name} pack purchased. ${recovered.credits} Bid Credits added.`)
            } catch (recoveryError) {
              console.error('Unable to recover purchased bid credits:', recoveryError?.message)
              setError(`${recoveryError?.message || 'We could not add the credits.'} Payment ID: ${response.razorpay_payment_id}`)
            }
          } finally {
            setBuying(null)
          }
        },
        modal: {
          ondismiss: () => setBuying(null),
        },
        prefill: {
          name: contactProfile?.full_name || '',
          email: user.email,
          contact: indianPhone.length === 10 ? `+91${indianPhone}` : '',
        },
        theme: { color: '#06392f' },
      })

      razorpay.open()
    } catch (purchaseError) {
      console.error('Bid package purchase failed:', purchaseError)
      setError(purchaseError?.message || 'The purchase could not be completed. Please try again.')
      setBuying(null)
    }
  }

  if (loading) {
    return <div className="min-h-screen bg-gray-100 flex items-center justify-center"><p className="text-[#06392f] text-xl font-semibold">Loading…</p></div>
  }

  if (!designer) {
    return (
      <div className="min-h-screen bg-gray-100 flex items-center justify-center p-6">
        <div className="bg-[#e6efea] rounded-2xl shadow-xl p-8 text-center max-w-lg">
          <h1 className="text-2xl font-bold text-[#06392f]">Designer access only</h1>
          <p className="mt-2 text-gray-600">Bid Credit packs are available to designer accounts only.</p>
          <button onClick={() => router.push('/dashboard')} className="mt-5 rounded-lg bg-[#06392f] px-6 py-3 font-bold text-white hover:bg-[#0b4f40]">Go to dashboard</button>
        </div>
      </div>
    )
  }

  const launchEligible = isLaunchPriceEligible({ profileCreatedAt })

  return (
    <div className="flex min-h-screen bg-gray-100">
      <Sidebar />
      <main className="mx-auto max-w-6xl flex-1 p-6 lg:ml-64">
        <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm uppercase tracking-[0.22em] text-[#238763] font-semibold">HexBridge</p>
            <h1 className="mt-2 text-3xl font-bold text-[#06392f]">Buy Bid Credits</h1>
            <p className="mt-2 text-gray-600">
              {launchEligible
                ? 'Founding Designer launch pricing is applied to your account. Designers who joined in the first 3 months keep launch pricing for 6 months.'
                : 'Choose a pack and use credits only on the projects you choose to quote on.'}
            </p>
          </div>
          <div className="rounded-xl bg-[#06392f] px-5 py-3 text-white shadow-lg">
            <p className="text-xs uppercase tracking-wider text-gray-300">Available credits</p>
            <p className="mt-1 text-2xl font-bold text-[#238763]">{bidCredits}</p>
          </div>
        </div>

        {message && <div className="mb-6 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">{message}</div>}
        {error && <div className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

        <div className="mb-6 rounded-2xl bg-[#e6efea] p-5 shadow ring-1 ring-gray-200">
          <h2 className="font-bold text-[#06392f]">Paid, but no credits received?</h2>
          <p className="mt-1 text-sm text-gray-600">Enter your Razorpay payment ID. We will verify it with Razorpay before adding the credits.</p>
          <div className="mt-3 flex flex-col gap-3 sm:flex-row">
            <input value={recoveryPaymentId} onChange={(event) => setRecoveryPaymentId(event.target.value)} placeholder="pay_..." className="flex-1 rounded-lg border border-gray-300 px-4 py-3" />
            <button onClick={handleRecovery} disabled={recovering || !recoveryPaymentId.trim()} className="rounded-lg bg-[#06392f] px-5 py-3 font-bold text-white disabled:opacity-50">{recovering ? 'Checking…' : 'Recover credits'}</button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {CREDIT_PACKAGES.map((pack) => {
            const quote = packageQuote(pack.id, { profileCreatedAt })
            return (
              <article key={pack.id} className="flex flex-col rounded-2xl bg-[#e6efea] p-6 shadow-xl ring-1 ring-gray-200">
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#0b5c4a]">
                  {quote.isLaunchPrice ? 'Launch price' : 'Regular price'}
                </p>
                <h2 className="mt-2 text-xl font-bold text-[#06392f]">{pack.name}</h2>
                <p className="mt-4 text-4xl font-bold text-[#238763]">{formatRupees(quote.price)}</p>
                {quote.isLaunchPrice && (
                  <p className="mt-1 text-sm text-gray-500">
                    Regular price <s>{formatRupees(pack.regularPrice)}</s>
                  </p>
                )}
                <p className="mt-3 font-semibold text-[#06392f]">{pack.credits} Bid Credits</p>
                <div className="mt-5 space-y-2 border-t border-gray-100 pt-4 text-sm text-gray-600">
                  <p>About {formatRupees(Math.round(quote.perCredit))} per credit</p>
                  <p>
                    That is up to {pack.credits} Essentials bids, {Math.floor(pack.credits / 2)} Premium bids
                    or {Math.floor(pack.credits / 5)} Luxury bids.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handlePurchase(pack)}
                  disabled={buying !== null || !creditsReady}
                  className="mt-6 w-full rounded-xl bg-[#06392f] px-4 py-3 font-bold text-white transition hover:bg-[#0b4f40] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {buying === pack.id ? 'Processing…' : 'Buy now'}
                </button>
              </article>
            )
          })}
        </div>

        <section className="mt-8 rounded-2xl bg-[#e6efea] p-6 shadow-xl ring-1 ring-gray-200">
          <h2 className="text-xl font-bold text-[#06392f]">What one bid costs</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            {BID_TIER_COSTS.map((tier) => (
              <div key={tier.id} className="rounded-xl bg-[#e6efea] p-4">
                <p className="font-bold text-[#06392f]">{tier.name}</p>
                <p className="mt-1 text-2xl font-semibold text-[#06392f]">
                  {tier.credits} {tier.credits === 1 ? 'credit' : 'credits'}
                </p>
                <p className="mt-1 text-sm text-gray-600">About {tier.launchRange} per bid at launch, depending on pack</p>
              </div>
            ))}
          </div>
          <div className="mt-5 space-y-2 text-sm leading-relaxed text-gray-600">
            <p>
              New designers receive {FREE_CREDITS_ON_VERIFICATION} free credits once their profile is complete
              and verified.
            </p>
            <p>
              Credits are for HexBridge bids only and cannot be transferred or resold. The price and terms shown
              at the time you buy apply to that purchase; please review any expiry, refund and tax terms shown
              during checkout before paying. Buying credits does not guarantee projects, accepted bids or income.
            </p>
          </div>
        </section>
      </main>
    </div>
  )
}
