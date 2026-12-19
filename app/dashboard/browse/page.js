'use client'
import { useEffect, useState } from 'react'
import { supabase } from '../../../lib/supabaseClient'
import { useRouter } from 'next/navigation'
import Sidebar from '../../../components/Sidebar'
import { INDIAN_STATES } from '../../../lib/indianStates'
import { finishLabel, formatRupees, scopeLabel, tierForProject } from '../../../lib/pricing'

export default function BrowseProjects() {
  const router = useRouter()
  const [projects, setProjects] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [filters, setFilters] = useState({ state: '', city: '' })
  const [appliedFilters, setAppliedFilters] = useState({ state: '', city: '' })

  useEffect(() => {
    let cancelled = false

    async function loadData() {
      setLoading(true)
      setError('')

      try {
        const { data: { user } } = await supabase.auth.getUser()
        if (!user) {
          router.push('/login')
          return
        }

        let query = supabase
          .from('projects')
          .select('*, profiles!homeowner_id(full_name, phone)')
          .eq('status', 'open')

        if (appliedFilters.state) {
          query = query.eq('state', appliedFilters.state)
        }

        if (appliedFilters.city) {
          query = query.ilike('mandal', `%${appliedFilters.city}%`)
        }

        const { data, error: queryError } = await query.order('created_at', { ascending: false })

        if (queryError) throw queryError
        if (!cancelled) setProjects(data || [])
      } catch (err) {
        console.error('Error loading projects:', err)
        if (!cancelled) setError('Unable to load projects. Please try again.')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    loadData()

    return () => {
      cancelled = true
    }
  }, [appliedFilters.city, appliedFilters.state, router])

  const handleFilterChange = (event) => {
    const { name, value } = event.target
    setFilters((current) => ({ ...current, [name]: value }))
  }

  const applyFilters = (event) => {
    event.preventDefault()
    setAppliedFilters({ state: filters.state, city: filters.city.trim() })
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#1c1917] flex items-center justify-center">
        <div className="text-[#b9552f] text-xl font-semibold">Loading projects...</div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#1c1917] flex">
      <Sidebar />
      <div className="flex-1 p-6 lg:ml-64">
        <div className="max-w-6xl mx-auto">
          <h1 className="text-3xl font-bold text-white mb-2">🛠️ Available Projects</h1>
          <p className="mb-6 text-gray-400">Browse all open projects or narrow the list by location.</p>

          <form
            onSubmit={applyFilters}
            className="mb-8 grid grid-cols-1 items-end gap-4 rounded-2xl border border-[#b9552f]/30 bg-[#26221f] p-5 shadow-xl md:grid-cols-[1fr_1fr_auto]"
          >
            <div>
              <label htmlFor="state-filter" className="mb-2 block text-sm font-semibold text-white">State</label>
              <select
                id="state-filter"
                name="state"
                value={filters.state}
                onChange={handleFilterChange}
                className="w-full rounded-xl border border-white/15 bg-[#1c1917] px-4 py-3 text-white outline-none focus:border-[#b9552f]"
              >
                <option value="">All States</option>
                {INDIAN_STATES.map((state) => (
                  <option key={state} value={state}>{state}</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="city-filter" className="mb-2 block text-sm font-semibold text-white">Town / City</label>
              <input
                id="city-filter"
                type="text"
                name="city"
                value={filters.city}
                onChange={handleFilterChange}
                placeholder="Enter a city or mandal"
                className="w-full rounded-xl border border-white/15 bg-[#1c1917] px-4 py-3 text-white outline-none placeholder:text-gray-500 focus:border-[#b9552f]"
              />
            </div>

            <button
              type="submit"
              className="rounded-xl bg-[#b9552f] px-6 py-3 font-bold text-[#1c1917] transition hover:bg-[#9c4525]"
            >
              Apply Filter
            </button>
          </form>

          {error && (
            <p role="alert" className="mb-6 rounded-xl border border-red-400/30 bg-red-950/40 px-4 py-3 text-sm text-red-300">
              {error}
            </p>
          )}

          {projects.length === 0 ? (
            <div className="rounded-2xl border border-white/10 bg-[#26221f] p-8 text-center">
              <h2 className="text-xl font-bold text-white">No matching open projects</h2>
              <p className="mt-2 text-gray-400">
                {appliedFilters.state || appliedFilters.city
                  ? 'Try changing or clearing your location filters.'
                  : 'Check back later for new projects.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              {projects.map((project) => (
                <div key={project.id} className="rounded-2xl border border-white/10 bg-[#26221f] p-6 shadow-xl transition hover:border-[#b9552f]/50 hover:shadow-2xl">
                  <h2 className="text-xl font-bold text-white">{project.title}</h2>
                  <p className="mt-1 text-sm text-gray-300">
                    {project.description?.slice(0, 160)}
                    {project.description?.length > 160 && '...'}
                  </p>
                  {project.description?.length > 160 && (
                    <details className="mt-2 text-sm text-gray-300">
                      <summary className="cursor-pointer font-semibold text-[#b9552f]">Read full brief before bidding</summary>
                      <p className="mt-2 whitespace-pre-wrap">{project.description}</p>
                    </details>
                  )}
                  <div className="mt-3 space-y-1 text-sm text-gray-400">
                    <p><span className="font-semibold text-gray-200">Type:</span> {project.project_type?.replaceAll('_', ' ').toUpperCase() || 'Not specified'}</p>
                    <p><span className="font-semibold text-gray-200">Location:</span> {[project.mandal, project.state].filter(Boolean).join(', ') || project.location || 'Not specified'}</p>
                    <p><span className="font-semibold text-gray-200">Timeline:</span> {project.timeline_days ? `${project.timeline_days} days` : 'Not specified'}</p>
                    <p>
                      <span className="font-semibold text-gray-200">Tier:</span> {tierForProject(project.project_tier).name}
                      {' '}· {tierForProject(project.project_tier).credits} credit{tierForProject(project.project_tier).credits === 1 ? '' : 's'} to bid
                      {project.scope_type === 'single_item' && ' · Single-item / small work'}
                    </p>
                    {project.budget_rupees ? (
                      <p><span className="font-semibold text-gray-200">Budget:</span> {formatRupees(project.budget_rupees)}</p>
                    ) : null}
                    {scopeLabel(project.scope_type) && (
                      <p><span className="font-semibold text-gray-200">Scope:</span> {scopeLabel(project.scope_type)}</p>
                    )}
                    {finishLabel(project.finish_level) && (
                      <p><span className="font-semibold text-gray-200">Finish:</span> {finishLabel(project.finish_level)}</p>
                    )}
                    {project.plywood_brands?.length > 0 && (
                      <p><span className="font-semibold text-gray-200">Plywood:</span> {project.plywood_brands.join(', ')}</p>
                    )}
                    <p><span className="font-semibold text-gray-200">Posted by:</span> {project.profiles?.full_name || 'Anonymous'}</p>
                  </div>
                  <button
                    onClick={() => router.push(`/dashboard/bid?projectId=${project.id}`)}
                    className="mt-4 w-full rounded-lg bg-[#b9552f] py-2 font-bold text-[#1c1917] transition hover:bg-[#9c4525]"
                  >
                    View Brief & Place a Bid
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}