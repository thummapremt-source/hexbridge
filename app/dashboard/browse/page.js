'use client'
import { useEffect, useState } from 'react'
import { supabase } from '../../../lib/supabaseClient'
import { useRouter } from 'next/navigation'
import Sidebar from '../../../components/Sidebar'
import { INDIAN_STATES } from '../../../lib/indianStates'
import { finishLabel, scopeLabel, tierForProject } from '../../../lib/pricing'
import { openFloorPlan } from '../../../lib/floorPlanClient'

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
          .select('id, homeowner_id, title, description, project_type, location, state, mandal, timeline_days, project_tier, scope_type, finish_level, floor_plan_url, room_dimensions, plywood_brands, status, created_at')
          .eq('status', 'open')

        if (appliedFilters.state) {
          query = query.eq('state', appliedFilters.state)
        }

        if (appliedFilters.city) {
          query = query.ilike('mandal', `%${appliedFilters.city}%`)
        }

        const { data, error: queryError } = await query.order('created_at', { ascending: false })

        if (queryError) throw queryError
        const { data: homeownerNames } = await supabase.rpc('get_open_project_homeowners')
        const namesById = Object.fromEntries((homeownerNames || []).map((row) => [row.id, row.full_name]))
        if (!cancelled) {
          setProjects((data || []).map((project) => ({
            ...project,
            homeownerName: namesById[project.homeowner_id] || 'Anonymous',
          })))
        }
      } catch (err) {
        console.error('Error loading projects:', err)
        if (!cancelled) setError('We could not load projects. Please try again.')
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
      <div className="min-h-screen bg-[#101820] flex items-center justify-center">
        <div className="text-[#d4a843] text-xl font-semibold">Loading projects…</div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#101820] flex">
      <Sidebar />
      <div className="flex-1 p-6 lg:ml-64">
        <div className="max-w-6xl mx-auto">
          <h1 className="text-3xl font-bold text-white mb-2">🛠️ Available projects</h1>
          <p className="mb-6 text-gray-400">Browse all open projects or narrow the list by location.</p>

          <form
            onSubmit={applyFilters}
            className="mb-8 grid grid-cols-1 items-end gap-4 rounded-2xl border border-[#d4a843]/30 bg-[#1a2a3a] p-5 shadow-xl md:grid-cols-[1fr_1fr_auto]"
          >
            <div>
              <label htmlFor="state-filter" className="mb-2 block text-sm font-semibold text-white">State</label>
              <select
                id="state-filter"
                name="state"
                value={filters.state}
                onChange={handleFilterChange}
                className="w-full rounded-xl border border-white/15 bg-[#101820] px-4 py-3 text-white outline-none focus:border-[#d4a843]"
              >
                <option value="">All states</option>
                {INDIAN_STATES.map((state) => (
                  <option key={state} value={state}>{state}</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="city-filter" className="mb-2 block text-sm font-semibold text-white">Town or city</label>
              <input
                id="city-filter"
                type="text"
                name="city"
                value={filters.city}
                onChange={handleFilterChange}
                placeholder="Enter a town or city"
                className="w-full rounded-xl border border-white/15 bg-[#101820] px-4 py-3 text-white outline-none placeholder:text-gray-500 focus:border-[#d4a843]"
              />
            </div>

            <button
              type="submit"
              className="rounded-xl bg-[#d4a843] px-6 py-3 font-bold text-[#101820] transition hover:bg-[#c49a3a]"
            >
              Apply filter
            </button>
          </form>

          {error && (
            <p role="alert" className="mb-6 rounded-xl border border-red-400/30 bg-red-950/40 px-4 py-3 text-sm text-red-300">
              {error}
            </p>
          )}

          {projects.length === 0 ? (
            <div className="rounded-2xl border border-white/10 bg-[#1a2a3a] p-8 text-center">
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
                <div key={project.id} className="rounded-2xl border border-white/10 bg-[#1a2a3a] p-6 shadow-xl transition hover:border-[#d4a843]/50 hover:shadow-2xl">
                  <h2 className="text-xl font-bold text-white">{project.title}</h2>
                  <p className="mt-1 text-sm text-gray-300">
                    {project.description?.slice(0, 160)}
                    {project.description?.length > 160 && '...'}
                  </p>
                  {project.description?.length > 160 && (
                    <details className="mt-2 text-sm text-gray-300">
                      <summary className="cursor-pointer font-semibold text-[#d4a843]">Read the full brief before bidding</summary>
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
                      {project.scope_type === 'single_item' && ' · Single item or small work'}
                    </p>
                    {scopeLabel(project.scope_type) && (
                      <p><span className="font-semibold text-gray-200">Scope:</span> {scopeLabel(project.scope_type)}</p>
                    )}
                    {finishLabel(project.finish_level) && (
                      <p><span className="font-semibold text-gray-200">Finish:</span> {finishLabel(project.finish_level)}</p>
                    )}
                    {project.floor_plan_url && (
                      <p>
                        <span className="font-semibold text-gray-200">Floor plan:</span>{' '}
                        <button type="button" onClick={() => openFloorPlan(project.id).catch((err) => alert(err.message))} className="font-semibold text-[#d4a843] underline">
                          View floor plan
                        </button>
                      </p>
                    )}
                    {project.room_dimensions && (
                      <p className="whitespace-pre-wrap">
                        <span className="font-semibold text-gray-200">Site measurements:</span> {project.room_dimensions}
                      </p>
                    )}
                    {project.plywood_brands?.length > 0 && (
                      <p><span className="font-semibold text-gray-200">Plywood:</span> {project.plywood_brands.join(', ')}</p>
                    )}
                    <p><span className="font-semibold text-gray-200">Posted by:</span> {project.homeownerName || 'Anonymous'}</p>
                  </div>
                  <button
                    onClick={() => router.push(`/dashboard/bid?projectId=${project.id}`)}
                    className="mt-4 w-full rounded-lg bg-[#d4a843] py-2 font-bold text-[#101820] transition hover:bg-[#c49a3a]"
                  >
                    View brief and place a bid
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