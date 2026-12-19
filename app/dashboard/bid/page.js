'use client'
import { Suspense, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { supabase } from '../../../lib/supabaseClient'
import { useRouter, useSearchParams } from 'next/navigation'
import Sidebar from '../../../components/Sidebar'
import { tierForProject } from '../../../lib/pricing'

function PlaceBidContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const projectId = searchParams.get('projectId')

  const [loading, setLoading] = useState(true)
  const [project, setProject] = useState(null)
  const [bidAmount, setBidAmount] = useState('')
  const [timelineDays, setTimelineDays] = useState('')
  const [message, setMessage] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [bidCredits, setBidCredits] = useState(0)
  const [creditsReady, setCreditsReady] = useState(false)
  const submitGuard = useRef(false)

  const tier = tierForProject(project?.project_tier)
  const creditCost = tier.credits
  const hasEnoughCredits = creditsReady && bidCredits >= creditCost

  useEffect(() => {
    if (!projectId) {
      router.push('/dashboard/browse')
      return
    }

    async function loadProject() {
      try {
        const { data, error } = await supabase
          .from('projects')
          .select('*, profiles!homeowner_id(full_name, phone)')
          .eq('id', projectId)
          .single()

        if (error) throw error
        setProject(data)

        const { data: { user } } = await supabase.auth.getUser()
        if (user) {
          const { data: profile, error: profileError } = await supabase
            .from('profiles')
            .select('bid_credits')
            .eq('id', user.id)
            .single()

          if (!profileError) {
            setBidCredits(profile?.bid_credits || 0)
            setCreditsReady(true)
          }
        }
      } catch (err) {
        console.error('Error:', err)
        alert('Project not found')
        router.push('/dashboard/browse')
      } finally {
        setLoading(false)
      }
    }
    loadProject()
  }, [projectId, router])

  // Legacy fallback until the Phase 2 migration adds the atomic
  // place_bid_with_credits RPC: consume credits one by one, refunding any
  // partial consumption if a later step fails.
  const consumeCreditsLegacy = async (amount) => {
    let consumed = 0
    try {
      for (let i = 0; i < amount; i += 1) {
        const { error } = await supabase.rpc('consume_bid_credit')
        if (error) throw error
        consumed += 1
      }
    } catch (error) {
      for (let i = 0; i < consumed; i += 1) {
        await supabase.rpc('refund_bid_credit')
      }
      throw error
    }
    return consumed
  }

  const refundCreditsLegacy = async (amount) => {
    for (let i = 0; i < amount; i += 1) {
      await supabase.rpc('refund_bid_credit')
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (submitGuard.current) return
    submitGuard.current = true
    setSubmitting(true)

    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) {
        alert('Please login first')
        router.push('/login')
        return
      }

      if (!hasEnoughCredits) {
        alert(
          `This ${tier.name} project costs ${creditCost} credit${creditCost === 1 ? '' : 's'}. ` +
          `You have ${bidCredits}. Please buy Bid Credits first.`
        )
        router.push('/dashboard/buy-bids')
        return
      }

      const { data: existingBid } = await supabase
        .from('bids')
        .select('id')
        .eq('project_id', projectId)
        .eq('designer_id', user.id)
        .maybeSingle()

      if (existingBid) {
        alert('You have already placed a bid on this project.')
        return
      }

      const bidPayload = {
        project_id: projectId,
        designer_id: user.id,
        bid_amount: parseInt(bidAmount),
        timeline_days: parseInt(timelineDays),
        message,
        status: 'pending',
      }

      // Preferred path after the Phase 2 DB migration: one atomic RPC that
      // deducts the tier credit cost and inserts the bid together, so a
      // retry cannot double-deduct. Falls back to the legacy flow while the
      // RPC does not exist yet (preview on current schema).
      const { error: rpcError } = await supabase.rpc('place_bid_with_credits', {
        p_project_id: projectId,
        p_bid_amount: bidPayload.bid_amount,
        p_timeline_days: bidPayload.timeline_days,
        p_message: bidPayload.message,
        p_credit_cost: creditCost,
      })

      if (!rpcError) {
        setBidCredits((current) => current - creditCost)
        alert(`Bid placed. ${creditCost} credit${creditCost === 1 ? '' : 's'} used.`)
        router.push('/dashboard/browse')
        return
      }

      const rpcMissing =
        rpcError.code === 'PGRST202' ||
        rpcError.code === '42883' ||
        /place_bid_with_credits/i.test(rpcError.message || '')
      if (!rpcMissing) throw rpcError

      const consumed = await consumeCreditsLegacy(creditCost)
      const { error: bidError } = await supabase
        .from('bids')
        .insert({ ...bidPayload, razorpay_payment_id: `bid_credit_${Date.now()}` })

      if (bidError) {
        await refundCreditsLegacy(consumed)
        throw bidError
      }

      setBidCredits((current) => current - creditCost)
      alert(`Bid placed. ${creditCost} credit${creditCost === 1 ? '' : 's'} used.`)
      router.push('/dashboard/browse')
    } catch (err) {
      console.error('Error:', err)
      alert('Could not place bid: ' + err.message)
    } finally {
      submitGuard.current = false
      setSubmitting(false)
    }
  }

  if (loading) {
    return <div className="min-h-screen bg-gray-100 flex items-center justify-center">
      <div className="text-[#1a2a3a] text-xl font-semibold">Loading project...</div>
    </div>
  }

  if (!project) {
    return <div className="min-h-screen bg-gray-100 flex items-center justify-center">
      <div className="text-red-500 text-xl">Project not found</div>
    </div>
  }

  return (
    <div className="min-h-screen bg-gray-100 flex">
      <Sidebar />
      <div className="flex-1 p-6 lg:ml-64">
      <div className="max-w-2xl mx-auto">
        <div className="bg-white rounded-2xl shadow-xl p-8 mb-6">
          <h1 className="text-2xl font-bold text-[#1a2a3a]">Place a Bid</h1>
          <div className="mt-4 p-4 bg-gray-50 rounded-lg">
            <h2 className="font-bold">{project.title}</h2>
            <p className="text-gray-600 text-sm">{project.description}</p>
            <div className="mt-2 text-sm text-gray-500">
              <p><span className="font-semibold">Type:</span> {project.project_type.replace('_', ' ').toUpperCase()}</p>
              <p><span className="font-semibold">Tier:</span> {tier.name}</p>
              <p><span className="font-semibold">Location:</span> {project.location}</p>
              <p><span className="font-semibold">Posted by:</span> {project.profiles?.full_name}</p>
              <p className="text-[#d4a843] font-bold">
                Bid cost: {creditCost} credit{creditCost === 1 ? '' : 's'} · Your balance: {bidCredits} credits
              </p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl shadow-xl p-8">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block font-semibold mb-1">Your Bid Amount (₹) *</label>
              <input
                type="number"
                value={bidAmount}
                onChange={(e) => setBidAmount(e.target.value)}
                className="w-full p-3 border rounded-lg"
                placeholder="e.g., 50000"
                required
                min="1"
              />
            </div>

            <div>
              <label className="block font-semibold mb-1">Timeline (Days) *</label>
              <input
                type="number"
                value={timelineDays}
                onChange={(e) => setTimelineDays(e.target.value)}
                className="w-full p-3 border rounded-lg"
                placeholder="e.g., 30"
                required
                min="1"
              />
            </div>

            <div>
              <label className="block font-semibold mb-1">Message to Homeowner</label>
              <textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                rows="3"
                className="w-full p-3 border rounded-lg"
                placeholder="Why should they choose you? Share your experience..."
              />
            </div>

            <div className="bg-[#fef9e7] p-4 rounded-lg border border-[#d4a843]">
              <p className="text-sm text-gray-700">
                <span className="font-bold">
                  {creditCost} credit{creditCost === 1 ? '' : 's'}
                </span>{' '}
                will be used to place this {tier.name} bid. Your balance is {bidCredits} credits.
              </p>
              {!hasEnoughCredits && (
                <p className="mt-2 text-sm font-semibold text-red-700">
                  You need {creditCost - bidCredits} more credit{creditCost - bidCredits === 1 ? '' : 's'}.{' '}
                  <Link href="/dashboard/buy-bids" className="underline">Buy Bid Credits</Link>
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting || !hasEnoughCredits}
              className="w-full bg-[#d4a843] text-white py-3 rounded-lg font-bold hover:bg-[#c49a3a] transition disabled:opacity-50"
            >
              {submitting
                ? 'Processing...'
                : hasEnoughCredits
                  ? `Use ${creditCost} Credit${creditCost === 1 ? '' : 's'} & Submit Bid`
                  : 'Buy Credits to Bid'}
            </button>
          </form>
        </div>
      </div>
      </div>
    </div>
  )
}

export default function PlaceBid() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-gray-100 flex items-center justify-center">Loading project...</div>}>
      <PlaceBidContent />
    </Suspense>
  )
}
