'use client'

import { useEffect, useState } from 'react'
import { supabase } from '../../../lib/supabaseClient'
import { useRouter } from 'next/navigation'
import Sidebar from '../../../components/Sidebar'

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

export default function MyBids() {
  const router = useRouter()
  const [bids, setBids] = useState([])
  const [loading, setLoading] = useState(true)
  const [accessDenied, setAccessDenied] = useState(false)
  const [error, setError] = useState('')
  const [contacts, setContacts] = useState({})

  useEffect(() => {
    async function loadBids() {
      try {
        const { data: { user } } = await supabase.auth.getUser()

        if (!user) {
          router.push('/login')
          return
        }

        const { data: profile, error: profileError } = await supabase
          .from('profiles')
          .select('role')
          .eq('id', user.id)
          .single()

        if (profileError) throw profileError

        if (profile?.role !== 'designer') {
          setAccessDenied(true)
          return
        }

        const { data, error: bidsError } = await supabase
          .from('bids')
          .select('id, project_id, bid_amount, timeline_days, status, created_at, projects(title, location, project_type)')
          .eq('designer_id', user.id)
          .order('created_at', { ascending: false })

        if (bidsError) throw bidsError

        setBids(data || [])
        const accepted = (data || []).filter((bid) => bid.status === 'accepted')
        if (accepted.length > 0) {
          const { data: { session } } = await supabase.auth.getSession()
          const entries = await Promise.all(accepted.map(async (bid) => {
            try {
              const response = await fetch('/api/project-contact', {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: `Bearer ${session?.access_token || ''}`,
                },
                body: JSON.stringify({ projectId: bid.project_id }),
                signal: AbortSignal.timeout(15000),
              })
              const contact = await response.json().catch(() => null)
              if (response.ok && contact?.phone) return [bid.project_id, contact]
              const code = contact?.code || `http_${response.status}`
              return [bid.project_id, {
                error: `${contact?.error || 'Contact is not available.'} (Reference: project_contact/${code})`,
              }]
            } catch (contactError) {
              const code = contactError?.name === 'TimeoutError' ? 'client_timeout' : 'network_error'
              return [bid.project_id, {
                error: `We could not load the contact right now. Please refresh. (Reference: project_contact/${code})`,
              }]
            }
          }))
          setContacts(Object.fromEntries(entries))
        }
      } catch (loadError) {
        console.error('Error loading bids:', loadError)
        setError('Unable to load your bids. Please try again.')
      } finally {
        setLoading(false)
      }
    }

    loadBids()
  }, [router])

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-100 flex items-center justify-center">
        <div className="text-[#06392f] text-xl font-semibold">Loading your bids...</div>
      </div>
    )
  }

  if (accessDenied) {
    return (
      <div className="min-h-screen bg-gray-100 p-6 flex items-center justify-center">
        <div className="bg-[#e6efea] rounded-2xl shadow-xl p-8 text-center max-w-lg">
          <h1 className="text-2xl font-bold text-[#06392f]">Designer access only</h1>
          <p className="text-gray-600 mt-2">Only designers and contractors can view their bids.</p>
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
    <div className="min-h-screen bg-gray-100 lg:flex">
      <Sidebar />
      <main className="min-w-0 flex-1 p-4 sm:p-6 lg:ml-64">
        <div className="mx-auto max-w-6xl">
          <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <h1 className="text-3xl font-bold text-[#06392f]">My Bids</h1>
            <button
              onClick={() => router.push('/dashboard/browse')}
              className="rounded-lg bg-[#06392f] px-6 py-2 font-bold text-white transition hover:bg-[#0b4f40]"
            >
              Browse Projects
            </button>
          </div>

          {error && (
            <div className="mb-6 rounded-2xl bg-[#e6efea] p-6 text-red-500 shadow-xl">{error}</div>
          )}

          {!error && bids.length === 0 && (
            <div className="rounded-2xl bg-[#e6efea] p-6 text-center shadow-xl">
              <p className="text-gray-600">You haven&apos;t placed any bids yet. Browse projects to get started!</p>
            </div>
          )}

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {bids.map((bid) => {
              const project = bid.projects

              return (
                <div key={bid.id} className="rounded-2xl bg-[#e6efea] p-5 shadow-xl sm:p-6">
                  <div className="flex items-start justify-between gap-3">
                    <h2 className="break-words text-xl font-bold text-[#06392f]">
                      {project?.title || 'Untitled project'}
                    </h2>
                    <span className="shrink-0 rounded-full bg-gray-100 px-3 py-1 text-sm font-semibold capitalize text-[#06392f]">
                      {bid.status}
                    </span>
                  </div>

                  <div className="mt-4 space-y-2 text-sm text-gray-600">
                    <p><span className="font-semibold text-[#06392f]">Bid amount:</span> ₹{bid.bid_amount}</p>
                    <p><span className="font-semibold text-[#06392f]">Timeline:</span> {bid.timeline_days} days</p>
                    <p><span className="font-semibold text-[#06392f]">Type:</span> {formatProjectType(project?.project_type)}</p>
                    <p className="break-words"><span className="font-semibold text-[#06392f]">Location:</span> {project?.location || 'Not specified'}</p>
                  {bid.status === 'accepted' && contacts[bid.project_id]?.phone && (
                    <p><span className="font-semibold text-[#06392f]">Homeowner phone:</span> {contacts[bid.project_id].phone}</p>
                  )}
                  {bid.status === 'accepted' && contacts[bid.project_id]?.error && (
                    <p className="text-red-600">{contacts[bid.project_id].error}</p>
                  )}
                    <p><span className="font-semibold text-[#06392f]">Created:</span> {formatDate(bid.created_at)}</p>
                  </div>

                  {bid.status === 'accepted' && (
                    <button
                      onClick={() => router.push(`/dashboard/messages/${bid.project_id}`)}
                      className="mt-5 w-full rounded-lg bg-[#06392f] py-2 font-bold text-white transition hover:bg-[#0b4f40]"
                    >
                      Message homeowner
                    </button>
                  )}

                  <button
                    onClick={() => router.push('/dashboard/browse')}
                    className="mt-5 w-full rounded-lg bg-[#06392f] py-2 font-bold text-white transition hover:bg-[#0b4f40]"
                  >
                    View Project
                  </button>
                </div>
              )
            })}
          </div>
        </div>
      </main>
    </div>
  )
}