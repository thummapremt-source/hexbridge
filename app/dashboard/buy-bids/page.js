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
            setError('Bid credits are not set up yet. Please contact support.')
            return
          }
          throw creditsError
        }

        setBidCredits(creditsProfile?.bid_credits || 0)
      } catch (loadError) {
        console.error('Unable to load designer profile:', loadError)
        setError('Unable to load your bid credits. Please try again.')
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

  const addCreditsViaClient = async (quote) => {
    const { data: updatedCredits, error: creditError } = await supabase.rpc('add_bid_credits', {
      credits_to_add: quote.credits,
    })
    if (creditError) throw creditError
    setBidCredits(updatedCredits)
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
      const recovered = await response.json()
      if (!response.ok || recovered.error) throw new Error(recovered.error || 'Recovery failed.')
      if (typeof recovered.newBalance === 'number') setBidCredits(recovered.newBalance)
      setMessage(`${recovered.name} package recovered. ${recovered.credits} Bid Credits added.`)
      setRecoveryPaymentId('')
    } catch (recoveryError) {
      setError(recoveryError?.message || 'Credits could not be recovered. Please contact support with your payment ID.')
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
      const order = await orderResponse.json()
      if (!orderResponse.ok || order.error) throw new Error(order.error || 'Payment order could not be started.')

      if (order.mock) {
        await addCreditsViaClient(order)
        setMessage(`${order.name} package added. ${order.credits} Bid Credits are now in your account.`)
        setBuying(null)
        return
      }

      if (!window.Razorpay || !order.orderId) {
        throw new Error('Payment order could not be started.')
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
            const verified = await verifyResponse.json()
            if (!verifyResponse.ok || verified.error) {
              throw new Error(verified.error || 'Payment verification failed.')
            }
            if (verified.grantViaClient) {
              await addCreditsViaClient(verified)
            } else if (typeof verified.newBalance === 'number') {
              setBidCredits(verified.newBalance)
            }
            setMessage(`${verified.name} package purchased. ${verified.credits} Bid Credits added.`)
          } catch (creditError) {
            console.error('Unable to add purchased bid credits:', creditError)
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
              const recovered = await recoveryResponse.json()
              if (!recoveryResponse.ok || recovered.error) throw new Error(recovered.error || 'Recovery failed.')
              if (typeof recovered.newBalance === 'number') setBidCredits(recovered.newBalance)
              setMessage(`${recovered.name} package purchased. ${recovered.credits} Bid Credits added.`)
            } catch (recoveryError) {
              console.error('Unable to recover purchased bid credits:', recoveryError)
              setError(`Payment succeeded, but credits could not be added. Please contact support with payment ID ${response.razorpay_payment_id}.`)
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
        theme: { color: '#d4a843' },
      })

      razorpay.open()
    } catch (purchaseError) {
      console.error('Bid package purchase failed:', purchaseError)
      setError(purchaseError?.message || 'Purchase failed. Please try again.')
      setBuying(null)
    }
  }

  if (loading) {
    return <div className="min-h-screen bg-gray-100 flex items-center justify-center"><p className="text-[#1a2a3a] text-xl font-semibold">Loading...</p></div>
  }

  if (!designer) {
    return (
      <div className="min-h-screen bg-gray-100 flex items-center justify-center p-6">
        <div className="bg-white rounded-2xl shadow-xl p-8 text-center max-w-lg">
          <h1 className="text-2xl font-bold text-[#1a2a3a]">Designer access only</h1>
          <p className="mt-2 text-gray-600">Bid packages are available for designer accounts.</p>
          <button onClick={() => router.push('/dashboard')} className="mt-5 rounded-lg bg-[#d4a843] px-6 py-3 font-bold text-white hover:bg-[#c49a3a]">Go to Dashboard</button>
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
            <p className="text-sm uppercase tracking-[0.22em] text-[#d4a843] font-semibold">HexBridge</p>
            <h1 className="mt-2 text-3xl font-bold text-[#1a2a3a]">Buy Bid Credits</h1>
            <p className="mt-2 text-gray-600">
              {launchEligible
                ? 'Founding Designer launch pricing is applied to your account. Designers who joined in the first 3 months keep launch pricing for 6 months.'
                : 'Choose a package and spend credits only on projects you choose to quote on.'}
            </p>
          </div>
          <div className="rounded-xl bg-[#1a2a3a] px-5 py-3 text-white shadow-lg">
            <p className="text-xs uppercase tracking-wider text-gray-300">Available credits</p>
            <p className="mt-1 text-2xl font-bold text-[#d4a843]">{bidCredits}</p>
          </div>
        </div>

        {message && <div className="mb-6 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">{message}</div>}
        {error && <div className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

        <div className="mb-6 rounded-2xl bg-white p-5 shadow ring-1 ring-gray-200">
          <h2 className="font-bold text-[#1a2a3a]">Paid, but credits missing?</h2>
          <p className="mt-1 text-sm text-gray-600">Enter your Razorpay payment ID. We verify it with Razorpay before adding credits.</p>
          <div className="mt-3 flex flex-col gap-3 sm:flex-row">
            <input value={recoveryPaymentId} onChange={(event) => setRecoveryPaymentId(event.target.value)} placeholder="pay_..." className="flex-1 rounded-lg border border-gray-300 px-4 py-3" />
            <button onClick={handleRecovery} disabled={recovering || !recoveryPaymentId.trim()} className="rounded-lg bg-[#1a2a3a] px-5 py-3 font-bold text-white disabled:opacity-50">{recovering ? 'Checking...' : 'Recover credits'}</button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {CREDIT_PACKAGES.map((pack) => {
            const quote = packageQuote(pack.id, { profileCreatedAt })
            return (
              <article key={pack.id} className="flex flex-col rounded-2xl bg-white p-6 shadow-xl ring-1 ring-gray-200">
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#8c6a22]">
                  {quote.isLaunchPrice ? 'Launch price' : 'Regular price'}
                </p>
                <h2 className="mt-2 text-xl font-bold text-[#1a2a3a]">{pack.name}</h2>
                <p className="mt-4 text-4xl font-bold text-[#d4a843]">{formatRupees(quote.price)}</p>
                {quote.isLaunchPrice && (
                  <p className="mt-1 text-sm text-gray-500">
                    Regular price <s>{formatRupees(pack.regularPrice)}</s>
                  </p>
                )}
                <p className="mt-3 font-semibold text-[#1a2a3a]">{pack.credits} Bid Credits</p>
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
                  className="mt-6 w-full rounded-xl bg-[#d4a843] px-4 py-3 font-bold text-white transition hover:bg-[#c49a3a] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {buying === pack.id ? 'Processing...' : 'Buy Now'}
                </button>
              </article>
            )
          })}
        </div>

        <section className="mt-8 rounded-2xl bg-white p-6 shadow-xl ring-1 ring-gray-200">
          <h2 className="text-xl font-bold text-[#1a2a3a]">What one bid costs</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            {BID_TIER_COSTS.map((tier) => (
              <div key={tier.id} className="rounded-xl bg-[#f8f7f3] p-4">
                <p className="font-bold text-[#1a2a3a]">{tier.name}</p>
                <p className="mt-1 text-2xl font-semibold text-[#1a2a3a]">
                  {tier.credits} {tier.credits === 1 ? 'credit' : 'credits'}
                </p>
                <p className="mt-1 text-sm text-gray-600">About {tier.launchRange} per bid at launch, depending on pack</p>
              </div>
            ))}
          </div>
          <div className="mt-5 space-y-2 text-sm leading-relaxed text-gray-600">
            <p>
              New designers receive {FREE_CREDITS_ON_VERIFICATION} free credits after completing their profile
              and verification.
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
