'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '../../../lib/supabaseClient'
import Sidebar from '../../../components/Sidebar'

const formatDate = (date) => {
  if (!date) return 'Not available'

  return new Date(date).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

export default function UsersPage() {
  const router = useRouter()
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [accessDenied, setAccessDenied] = useState(false)
  const [role, setRole] = useState('homeowner')
  const [reviewingId, setReviewingId] = useState(null)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    async function loadUsers() {
      try {
        if (!supabase) {
          setAccessDenied(true)
          setLoading(false)
          return
        }

        const { data: { user } } = await supabase.auth.getUser()

        if (!user) {
          router.push('/login')
          return
        }

        const { data: profileData, error: profileError } = await supabase
          .from('profiles')
          .select('role')
          .eq('id', user.id)
          .maybeSingle()

        if (profileError) {
          console.warn('Profile check failed for admin access:', profileError?.message || profileError)
          setAccessDenied(true)
          setLoading(false)
          return
        }

        if (profileData?.role !== 'admin') {
          setAccessDenied(true)
          setLoading(false)
          return
        }

        setRole('admin')

        const { data: usersData, error: usersError } = await supabase.rpc('admin_list_users')

        if (usersError) {
          console.warn('Users query failed:', usersError?.message || usersError)
          setUsers([])
          return
        }

        setUsers(usersData || [])
      } catch (error) {
        console.error('Error loading users:', error)
      } finally {
        setLoading(false)
      }
    }

    loadUsers()
  }, [router])

  const reviewDesigner = async (designer, decision) => {
    const note = decision === 'rejected'
      ? window.prompt('What should this designer fix before resubmitting?', '')
      : ''
    if (decision === 'rejected' && note === null) return
    setReviewingId(designer.id)
    setNotice('')
    setError('')
    try {
      const { data, error: rpcError } = await supabase.rpc('review_designer_verification', {
        p_designer_id: designer.id,
        p_decision: decision,
        p_note: note || null,
      })
      if (rpcError) throw rpcError
      const result = Array.isArray(data) ? data[0] : data
      setUsers((current) => current.map((item) => item.id === designer.id ? {
        ...item,
        verification_status: decision,
        verification_note: note || null,
        bid_credits: result?.bid_credits ?? item.bid_credits,
      } : item))
      setNotice(decision === 'verified' ? 'Designer verified. Free credits granted if eligible.' : 'Designer sent back for changes.')
    } catch (reviewError) {
      setError(reviewError?.message || 'Unable to review designer.')
    } finally {
      setReviewingId(null)
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-100 flex items-center justify-center">
        <div className="text-[#26221f] text-xl font-semibold">Loading users...</div>
      </div>
    )
  }

  if (accessDenied) {
    return (
      <div className="min-h-screen bg-gray-100 p-6 flex items-center justify-center">
        <div className="bg-white rounded-2xl shadow-xl p-8 text-center max-w-lg">
          <h1 className="text-2xl font-bold text-[#26221f]">Access denied</h1>
          <p className="text-gray-600 mt-2">Only admins can view this page.</p>
          <button
            onClick={() => router.push('/dashboard')}
            className="mt-4 bg-[#b9552f] text-white px-6 py-2 rounded-lg font-bold hover:bg-[#9c4525] transition"
          >
            Go to Dashboard
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-100 flex">
      <Sidebar role={role} onLogout={async () => {
        if (supabase) {
          await supabase.auth.signOut()
        }
        router.push('/login')
      }} />

      <main className="flex-1 p-6 lg:ml-64 lg:p-8">
        <div className="max-w-6xl mx-auto">
          <div className="bg-white rounded-2xl shadow-xl p-6 mb-6">
            <h1 className="text-3xl font-bold text-[#26221f]">Users</h1>
            <p className="text-gray-600 mt-2">Manage all registered HexBridge users.</p>
          </div>

          {notice && <div className="mb-6 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">{notice}</div>}
          {error && <div className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

          <div className="bg-white rounded-2xl shadow-xl p-6 mb-6">
            <h2 className="text-2xl font-bold text-[#26221f]">Designer verification</h2>
            <p className="text-gray-600 mt-1">Review profile and portfolio. No ID upload at launch.</p>
            <div className="mt-5 space-y-4">
              {users.filter((item) => item.role === 'designer').length === 0 ? (
                <p className="text-gray-600">No designers yet.</p>
              ) : users.filter((item) => item.role === 'designer').map((designer) => (
                <article key={designer.id} className="rounded-xl border border-gray-200 p-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <h3 className="font-bold text-[#26221f]">{designer.full_name || 'Unnamed designer'}{designer.company_name ? ` · ${designer.company_name}` : ''}</h3>
                      <p className="text-sm text-gray-600">{designer.city || 'City not set'}{designer.state ? `, ${designer.state}` : ''} · {designer.phone || 'Phone not set'} · {designer.bid_credits || 0} credits</p>
                      <p className="mt-1 text-sm font-semibold capitalize text-[#8f3f22]">{designer.verification_status || 'unverified'}</p>
                    </div>
                    <div className="flex gap-2">
                      <button onClick={() => reviewDesigner(designer, 'verified')} disabled={reviewingId === designer.id || designer.verification_status === 'verified'} className="rounded-lg bg-green-600 px-4 py-2 font-bold text-white disabled:opacity-50">Approve</button>
                      <button onClick={() => reviewDesigner(designer, 'rejected')} disabled={reviewingId === designer.id} className="rounded-lg bg-red-600 px-4 py-2 font-bold text-white disabled:opacity-50">Request changes</button>
                    </div>
                  </div>
                  {designer.bio && <p className="mt-3 text-sm text-gray-700">{designer.bio}</p>}
                  <div className="mt-3 grid gap-2 text-sm text-gray-600 sm:grid-cols-2">
                    <p><span className="font-semibold text-[#26221f]">Experience:</span> {designer.experience_years ?? 'Not set'} years</p>
                    <p><span className="font-semibold text-[#26221f]">Areas:</span> {designer.service_areas || 'Not set'}</p>
                    <p><span className="font-semibold text-[#26221f]">Specialisations:</span> {designer.specialisations || 'Not set'}</p>
                    <p><span className="font-semibold text-[#26221f]">Profile complete:</span> {designer.profile_completed_at ? 'Yes' : 'No'}</p>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-4 text-sm font-semibold">
                    {designer.portfolio_url && <a href={designer.portfolio_url} target="_blank" rel="noreferrer" className="text-[#8f3f22] underline">Open portfolio</a>}
                    {designer.instagram_url && <a href={designer.instagram_url} target="_blank" rel="noreferrer" className="text-[#8f3f22] underline">Open Instagram</a>}
                  </div>
                  {designer.verification_note && <p className="mt-3 text-sm text-amber-700">Note: {designer.verification_note}</p>}
                </article>
              ))}
            </div>
          </div>

          {users.length === 0 ? (
            <div className="bg-white rounded-2xl shadow-xl p-6 text-center text-gray-600">
              No users found.
            </div>
          ) : (
            <div className="bg-white rounded-2xl shadow-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wide text-[#26221f]">Name</th>
                      <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wide text-[#26221f]">Phone</th>
                      <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wide text-[#26221f]">Role</th>
                      <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wide text-[#26221f]">Joined</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {users.map((user) => (
                      <tr key={user.id} className="hover:bg-gray-50">
                        <td className="px-6 py-4 text-sm font-semibold text-[#26221f]">{user.full_name || 'Unnamed user'}</td>
                        <td className="px-6 py-4 text-sm text-gray-600">{user.phone || 'Not available'}</td>
                        <td className="px-6 py-4 text-sm">
                          <span className="inline-flex px-2 py-1 rounded-full text-xs font-bold uppercase bg-[#b9552f]/15 text-[#26221f]">
                            {user.role || 'user'}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-sm text-gray-600">{formatDate(user.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  )
}
