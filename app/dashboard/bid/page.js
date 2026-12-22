'use client'
import { Suspense, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { supabase } from '../../../lib/supabaseClient'
import { useRouter, useSearchParams } from 'next/navigation'
import Sidebar from '../../../components/Sidebar'
import { finishLabel, scopeLabel, tierForProject } from '../../../lib/pricing'
import { openFloorPlan } from '../../../lib/floorPlanClient'
import { bidCostSummary, bidErrorInfo, bidSuccessMessage, creditsWord, newBidRequestId, placeBid } from '../../../lib/bidClient'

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
  const [confirmed, setConfirmed] = useState(false)
  const [reportState, setReportState] = useState('')
  const [existingBids, setExistingBids] = useState(0)
  const [submitError, setSubmitError] = useState('')
  const submitGuard = useRef(false)
  // One id per bid submission. Kept across retries so the database never
  // charges the same submission twice; replaced only after a success.
  const requestId = useRef(null)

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
          .select('id, homeowner_id, title, description, project_type, location, state, mandal, timeline_days, project_tier, scope_type, finish_level, floor_plan_url, room_dimensions, status, created_at')
          .eq('id', projectId)
          .single()

        if (error) throw error
        const { data: homeownerNames } = await supabase.rpc('get_open_project_homeowners')
        const homeownerName = (homeownerNames || []).find((row) => row.id === data.homeowner_id)?.full_name
        setProject({ ...data, homeownerName })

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

          const { count } = await supabase
            .from('bids')
            .select('id', { count: 'exact', head: true })
            .eq('project_id', projectId)
            .eq('designer_id', user.id)
          setExistingBids(count || 0)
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

  const handleReportTier = async () => {
    setReportState('sending')
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) {
        router.push('/login')
        return
      }
      // tier_reports ships with the Phase 2 DB migration (pending approval).
      // Until then, point the designer to Help & Support instead of failing.
      const { error } = await supabase.from('tier_reports').insert({
        project_id: projectId,
        reporter_id: user.id,
        reported_tier: tier.id,
        reason: 'Designer reported possible tier mismatch before bidding.',
      })
      if (error) throw error
      setReportState('sent')
    } catch (err) {
      console.error('Tier report failed:', err)
      setReportState('fallback')
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (submitGuard.current) return
    submitGuard.current = true
    setSubmitting(true)
    setSubmitError('')

    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) {
        alert('Please login first')
        router.push('/login')
        return
      }

      if (!hasEnoughCredits) {
        alert(
          `This ${tier.name} project costs ${creditCost} ${creditsWord(creditCost)}. ` +
          `You have ${bidCredits}. Please buy Bid Credits first.`
        )
        router.push('/dashboard/buy-bids')
        return
      }

      if (!requestId.current) requestId.current = newBidRequestId()

      // Atomic RPC only: credits, bid row and ledger entry in one
      // transaction. Repeat bids on the same project are allowed and each
      // one is charged; a repeated request id is never charged twice.
      const result = await placeBid(supabase, {
        projectId,
        bidAmount: parseInt(bidAmount, 10),
        timelineDays: parseInt(timelineDays, 10),
        message,
        creditCost,
        requestId: requestId.current,
      })

      requestId.current = null
      setBidCredits(Number(result.balance) || 0)
      setExistingBids(Number(result.bid_count) || existingBids + 1)
      setConfirmed(false)
      alert(bidSuccessMessage(result))
      router.push('/dashboard/my-bids')
      return
    } catch (err) {
      const info = bidErrorInfo(err)
      if (!info.retrySafe) requestId.current = null
      console.error('[bid]', JSON.stringify({ code: info.code, db: err?.code || null }))
      setSubmitError(`${info.message} (Reference: bid/${info.code})`)
    } finally {
      submitGuard.current = false
      setSubmitting(false)
    }
  }

  if (loading) {
    return <div className="min-h-screen bg-gray-100 flex items-center justify-center">
      <div className="text-[#06392f] text-xl font-semibold">Loading project...</div>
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
        <div className="bg-[#e6efea] rounded-2xl shadow-xl p-8 mb-6">
          <h1 className="text-2xl font-bold text-[#06392f]">Place a Bid</h1>
          <div className="mt-4 p-4 bg-gray-50 rounded-lg">
            <h2 className="font-bold">{project.title}</h2>
            <p className="text-gray-600 text-sm whitespace-pre-wrap">{project.description}</p>
            <div className="mt-2 text-sm text-gray-500">
              <p><span className="font-semibold">Type:</span> {project.project_type.replace('_', ' ').toUpperCase()}</p>
              <p><span className="font-semibold">Tier:</span> {tier.name}</p>
              <p><span className="font-semibold">Location:</span> {project.location}</p>
              <p><span className="font-semibold">Posted by:</span> {project.homeownerName || 'Anonymous'}</p>
              {scopeLabel(project.scope_type) && <p><span className="font-semibold">Scope:</span> {scopeLabel(project.scope_type)}{project.scope_type === 'single_item' ? ' — small/single-item work' : ''}</p>}
              {finishLabel(project.finish_level) && <p><span className="font-semibold">Finish:</span> {finishLabel(project.finish_level)}</p>}
              <p><span className="font-semibold">Timeline:</span> {project.timeline_days ? `${project.timeline_days} days` : 'Not specified'}</p>
              {project.floor_plan_url && (
                <p>
                  <span className="font-semibold">Floor plan:</span>{' '}
                  <button type="button" onClick={() => openFloorPlan(project.id).catch((err) => alert(err.message))} className="font-semibold text-[#0b5c4a] underline">
                    View floor plan
                  </button>
                </p>
              )}
              {project.room_dimensions && (
                <p className="whitespace-pre-wrap">
                  <span className="font-semibold">Site measurements:</span> {project.room_dimensions}
                </p>
              )}
              <p className="text-[#238763] font-bold">
                Bid cost: {creditCost} credit{creditCost === 1 ? '' : 's'} · Your balance: {bidCredits} credits
              </p>
            </div>
          </div>
        </div>

        <div className="bg-[#e6efea] rounded-2xl shadow-xl p-8">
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

            <div className="bg-[#e6efea] p-4 rounded-lg border border-[#06392f]">
              {bidCostSummary({ cost: creditCost, balance: bidCredits, existingBids }).map((line) => (
                <p key={line} className="text-sm text-gray-700 font-semibold">{line}</p>
              ))}
              <label className="mt-3 flex items-start gap-2 text-sm text-gray-700">
                <input
                  type="checkbox"
                  checked={confirmed}
                  onChange={(e) => setConfirmed(e.target.checked)}
                  className="mt-1"
                />
                <span>
                  I have read the full brief above. Deduct {creditCost} credit{creditCost === 1 ? '' : 's'} only
                  when I submit this bid. If HexBridge later corrects this project&apos;s tier downwards, the
                  credit difference will be refunded.
                </span>
              </label>
              <p className="mt-3 text-sm text-gray-600">
                Does this tier look wrong for the scope and finish?{' '}
                <button type="button" onClick={handleReportTier} disabled={reportState === 'sending' || reportState === 'sent'} className="font-semibold text-[#0b5c4a] underline disabled:opacity-60">
                  {reportState === 'sent' ? 'Tier report sent' : 'Report tier mismatch'}
                </button>
                {reportState === 'fallback' && (
                  <span> — please also tell us via <Link href="/dashboard/help-support" className="font-semibold underline">Help &amp; Support</Link> with the project title.</span>
                )}
              </p>
              {!hasEnoughCredits && (
                <p className="mt-2 text-sm font-semibold text-red-700">
                  You need {creditCost - bidCredits} more credit{creditCost - bidCredits === 1 ? '' : 's'}.{' '}
                  <Link href="/dashboard/buy-bids" className="underline">Buy Bid Credits</Link>
                </p>
              )}
            </div>

            {submitError && (
              <p className="text-sm font-semibold text-red-700">{submitError}</p>
            )}

            <button
              type="submit"
              disabled={submitting || !hasEnoughCredits || !confirmed}
              className="w-full bg-[#06392f] text-white py-3 rounded-lg font-bold hover:bg-[#0b4f40] transition disabled:opacity-50"
            >
              {submitting
                ? 'Processing...'
                : hasEnoughCredits
                  ? `Use ${creditCost} Credit${creditCost === 1 ? '' : 's'} & Submit Bid`
                  : 'Buy Credits to Bid'}
            </button>
            <p className="text-sm text-gray-600">
              You may place another bid on this project with a different quotation. Offering multiple options may increase your chances of acceptance. Bid Credits will be deducted for each bid submitted.
            </p>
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
