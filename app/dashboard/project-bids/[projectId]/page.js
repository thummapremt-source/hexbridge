'use client'

import { useEffect, useState } from 'react'
import { supabase } from '../../../../lib/supabaseClient'
import { useParams, useRouter } from 'next/navigation'
import Sidebar from '../../../../components/Sidebar'

const formatProjectType = (projectType) => {
  if (!projectType) return 'Not specified'

  return projectType
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase())
}

const formatDate = (date) => {
  if (!date) return 'Not available'

  return new Date(date).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

// One entry per designer. A designer may have several bids on a project;
// if the database ever returns more than one row for them, keep the row
// that carries the phone (accepted bid) so the contact is not hidden.
function profilesByDesigner(rows) {
  const byId = {}
  for (const row of rows || []) {
    if (!byId[row.id] || (!byId[row.id].phone && row.phone)) byId[row.id] = row
  }
  return byId
}

export default function ProjectBidsPage() {
  const router = useRouter()
  const { projectId } = useParams()
  const [project, setProject] = useState(null)
  const [bids, setBids] = useState([])
  const [loading, setLoading] = useState(true)
  const [accessDenied, setAccessDenied] = useState(false)
  const [error, setError] = useState('')
  const [toast, setToast] = useState(null)
  const [processingBidId, setProcessingBidId] = useState(null)

  useEffect(() => {
    async function loadProjectBids() {
      try {
        const { data: { user } } = await supabase.auth.getUser()

        if (!user) {
          router.push('/login')
          return
        }

        const { data: projectData, error: projectError } = await supabase
          .from('projects')
          .select('id, title, description, project_type, location, status, created_at')
          .eq('id', projectId)
          .eq('homeowner_id', user.id)
          .single()

        if (projectError) {
          if (projectError.code === 'PGRST116') {
            setAccessDenied(true)
            return
          }
          throw projectError
        }

        const { data: bidsData, error: bidsError } = await supabase
          .from('bids')
          .select('id, designer_id, bid_amount, timeline_days, message, status, created_at')
          .eq('project_id', projectId)
          .order('created_at', { ascending: false })

        if (bidsError) throw bidsError

        let profilesById = {}
        try {
          const { data: profilesData, error: profilesError } = await supabase.rpc('get_bid_designer_profiles', {
            p_project_id: projectId,
          })
          if (profilesError) {
            console.warn('Profile lookup unavailable for this project:', profilesError?.message || profilesError)
          } else {
            profilesById = profilesByDesigner(profilesData)
          }
        } catch (profileLookupError) {
          console.warn('Profile lookup unavailable for this project:', profileLookupError?.message || profileLookupError)
        }

        const normalizedBids = (bidsData || []).map((bid) => ({
          ...bid,
          profiles: profilesById[bid.designer_id] || null,
        }))

        setProject(projectData)
        setBids(normalizedBids)
      } catch (loadError) {
        console.error('Error loading project bids:', loadError)
        setError('Unable to load this project and its bids. Please try again.')
      } finally {
        setLoading(false)
      }
    }

    if (projectId) loadProjectBids()
  }, [projectId, router])

  const showToast = (message, type) => {
    setToast({ message, type })
    window.setTimeout(() => setToast(null), 4000)
  }

  const acceptErrorMessages = {
    not_signed_in: 'Please sign in again to accept a bid.',
    project_not_found: 'This project could not be found.',
    not_homeowner: 'Only the homeowner who posted this project can accept a bid.',
    bid_not_found: 'This bid could not be found on this project.',
    project_not_open: 'A bid has already been accepted for this project.',
    bid_not_pending: 'Only a pending bid can be accepted.',
  }

  const refreshBids = async () => {
    const { data: projectData } = await supabase
      .from('projects')
      .select('id, title, description, project_type, location, status, created_at')
      .eq('id', projectId)
      .single()
    const { data: bidsData } = await supabase
      .from('bids')
      .select('id, designer_id, bid_amount, timeline_days, message, status, created_at')
      .eq('project_id', projectId)
      .order('created_at', { ascending: false })
    const { data: profilesData } = await supabase.rpc('get_bid_designer_profiles', {
      p_project_id: projectId,
    })
    const profilesById = profilesByDesigner(profilesData)
    if (projectData) setProject(projectData)
    setBids((bidsData || []).map((bid) => ({ ...bid, profiles: profilesById[bid.designer_id] || null })))
  }

  const updateBidStatus = async (bidId, nextStatus) => {
    setProcessingBidId(bidId)

    try {
      if (nextStatus === 'accepted') {
        // One database call accepts the bid, assigns the project and
        // rejects the other pending bids in a single transaction.
        const { data: result, error: acceptError } = await supabase.rpc('accept_bid', {
          p_project_id: projectId,
          p_bid_id: bidId,
        })

        if (acceptError) throw acceptError

        if (!result?.ok) {
          await refreshBids().catch(() => {})
          showToast(acceptErrorMessages[result?.code] || 'Unable to accept this bid. Please try again.', 'error')
          return
        }

        await refreshBids()
        showToast(
          result.code === 'already_accepted'
            ? 'This bid was already accepted.'
            : 'Bid accepted. You can now message the designer.',
          'success',
        )
      } else {
        const { error: bidError } = await supabase
          .from('bids')
          .update({ status: 'rejected' })
          .eq('id', bidId)
          .eq('project_id', projectId)
          .eq('status', 'pending')

        if (bidError) throw bidError

        setBids((current) => current.map((bid) => (
          bid.id === bidId && bid.status === 'pending' ? { ...bid, status: 'rejected' } : bid
        )))
        showToast('Bid rejected successfully.', 'success')
      }
    } catch (actionError) {
      console.error('Error updating bid:', actionError)
      showToast(`Unable to ${nextStatus === 'accepted' ? 'accept' : 'reject'} this bid. Please try again.`, 'error')
    } finally {
      setProcessingBidId(null)
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-100 flex items-center justify-center">
        <div className="text-[#06392f] text-xl font-semibold">Loading project bids...</div>
      </div>
    )
  }

  if (accessDenied) {
    return (
      <div className="min-h-screen bg-gray-100 p-6 flex items-center justify-center">
        <div className="bg-[#e6efea] rounded-2xl shadow-xl p-8 text-center max-w-lg">
          <h1 className="text-2xl font-bold text-[#06392f]">Access denied</h1>
          <p className="text-gray-600 mt-2">Only the homeowner who posted this project can view its bids.</p>
          <button
            onClick={() => router.push('/dashboard')}
            className="mt-4 bg-[#06392f] text-white px-6 py-2 rounded-lg font-bold hover:bg-[#0b4f40] transition"
          >
            Go to Dashboard
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-100 flex">
      <Sidebar />
      <div className="flex-1 p-6 lg:ml-64">
      {toast && (
        <div className={`fixed top-5 right-5 z-10 rounded-lg px-5 py-3 text-white shadow-xl ${toast.type === 'success' ? 'bg-green-600' : 'bg-red-600'}`}>
          {toast.message}
        </div>
      )}

      <div className="max-w-6xl mx-auto">
        <button
          onClick={() => router.push('/dashboard/my-projects')}
          className="text-[#06392f] font-semibold hover:underline mb-5"
        >
          Back to My Projects
        </button>

        {error ? (
          <div className="bg-[#e6efea] rounded-2xl shadow-xl p-6 text-red-500">{error}</div>
        ) : (
          <>
            <div className="bg-[#e6efea] rounded-2xl shadow-xl p-6 mb-6">
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
                <div>
                  <h1 className="text-3xl font-bold text-[#06392f]">{project.title}</h1>
                  <p className="text-gray-600 mt-2">{project.description}</p>
                </div>
                <span className="text-sm font-semibold capitalize text-[#06392f] bg-gray-100 px-3 py-1 rounded-full">
                  {project.status}
                </span>
              </div>
              <div className="mt-4 space-y-1 text-sm text-gray-600">
                <p><span className="font-semibold text-[#06392f]">Type:</span> {formatProjectType(project.project_type)}</p>
                <p><span className="font-semibold text-[#06392f]">Location:</span> {project.location || 'Not specified'}</p>
                <p><span className="font-semibold text-[#06392f]">Created:</span> {formatDate(project.created_at)}</p>
              </div>
            </div>

            <h2 className="text-2xl font-bold text-[#06392f] mb-4">Bids ({bids.length})</h2>
            {bids.length === 0 ? (
              <div className="bg-[#e6efea] rounded-2xl shadow-xl p-6 text-gray-600">No bids have been received yet.</div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {bids.map((bid) => (
                  <div key={bid.id} className="bg-[#e6efea] rounded-2xl shadow-xl p-6">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <h3 className="text-xl font-bold text-[#06392f]">
                          {bid.profiles?.full_name || 'Designer'}
                        </h3>
                        {bid.profiles?.verification_status === 'verified' && (
                          <span className="mt-1 inline-flex rounded-full bg-green-100 px-2 py-1 text-xs font-bold text-green-700">Verified designer</span>
                        )}
                      </div>
                      <span className="text-sm font-semibold capitalize text-[#06392f] bg-gray-100 px-3 py-1 rounded-full">
                        {bid.status}
                      </span>
                    </div>

                    <div className="mt-4 space-y-2 text-sm text-gray-600">
                      <p><span className="font-semibold text-[#06392f]">Bid amount:</span> ₹{bid.bid_amount}</p>
                      <p><span className="font-semibold text-[#06392f]">Timeline:</span> {bid.timeline_days} days</p>
                      <p><span className="font-semibold text-[#06392f]">Message:</span> {bid.message || 'No message provided'}</p>
                      <p><span className="font-semibold text-[#06392f]">Submitted:</span> {formatDate(bid.created_at)}</p>
                      {bid.profiles?.company_name && <p><span className="font-semibold text-[#06392f]">Studio:</span> {bid.profiles.company_name}</p>}
                      {(bid.profiles?.city || bid.profiles?.state) && <p><span className="font-semibold text-[#06392f]">Based in:</span> {[bid.profiles.city, bid.profiles.state].filter(Boolean).join(', ')}</p>}
                      {bid.profiles?.experience_years !== null && bid.profiles?.experience_years !== undefined && <p><span className="font-semibold text-[#06392f]">Experience:</span> {bid.profiles.experience_years} years</p>}
                      {bid.profiles?.service_areas && <p><span className="font-semibold text-[#06392f]">Service areas:</span> {bid.profiles.service_areas}</p>}
                      {bid.profiles?.specialisations && <p><span className="font-semibold text-[#06392f]">Specialisations:</span> {bid.profiles.specialisations}</p>}
                      {bid.profiles?.bio && <p>{bid.profiles.bio}</p>}
                      <div className="flex flex-wrap gap-4 pt-1 font-semibold">
                        {bid.profiles?.portfolio_url && <a href={bid.profiles.portfolio_url} target="_blank" rel="noreferrer" className="text-[#0b5c4a] underline">Portfolio</a>}
                        {bid.profiles?.instagram_url && <a href={bid.profiles.instagram_url} target="_blank" rel="noreferrer" className="text-[#0b5c4a] underline">Instagram</a>}
                      </div>
                    </div>

                    {bid.status === 'accepted' && (
                      <div className="mt-4 border-t pt-4 text-sm text-gray-600">
                        <p className="font-bold text-[#238763]">Contact revealed</p>
                        <p><span className="font-semibold text-[#06392f]">Phone:</span> {bid.profiles?.phone || 'Not available'}</p>
                        <button
                          onClick={() => router.push(`/dashboard/messages/${projectId}`)}
                          className="mt-3 w-full rounded-lg bg-[#06392f] py-2 font-bold text-white transition hover:bg-[#0b4f40]"
                        >
                          Message designer
                        </button>

                      </div>
                    )}

                    {bid.status === 'pending' && (
                      <div className="mt-5 flex gap-3">
                        <button
                          onClick={() => updateBidStatus(bid.id, 'accepted')}
                          disabled={processingBidId !== null}
                          className="flex-1 bg-[#06392f] text-white py-2 rounded-lg font-bold hover:bg-[#0b4f40] transition disabled:opacity-50"
                        >
                          Accept
                        </button>
                        <button
                          onClick={() => updateBidStatus(bid.id, 'rejected')}
                          disabled={processingBidId !== null}
                          className="flex-1 bg-[#06392f] text-white py-2 rounded-lg font-bold hover:bg-[#0b4f40] transition disabled:opacity-50"
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
      </div>
    </div>
  )
}