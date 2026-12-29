'use client'
import { useEffect, useState } from 'react'
import { supabase } from '../../../lib/supabaseClient'
import { useRouter } from 'next/navigation'
import Sidebar from '../../../components/Sidebar'
import AiTextTools from '../../../components/sarvam/AiTextTools'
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
      <div className="min-h-screen bg-white flex items-center justify-center">
        <div className="text-[#238763] text-xl font-semibold">Loading projects…</div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-white flex">
      <Sidebar />
      <div className="flex-1 p-6 lg:ml-64">
        <div className="max-w-6xl mx-auto">
          <h1 className="text-3xl font-bold text-[#06392f] mb-2">🛠️ Available projects</h1>
          <p className="mb-6 text-gray-600">Browse all open projects or narrow the list by location.</p>

          <form
            onSubmit={applyFilters}
            className="mb-8 grid grid-cols-1 items-end gap-4 rounded-2xl border border-[#06392f]/30 bg-[#e6efea] p-5 shadow-xl md:grid-cols-[1fr_1fr_auto]"
          >
            <div>
              <label htmlFor="state-filter" className="mb-2 block text-sm font-semibold text-[#06392f]">State</label>
              <select
                id="state-filter"
                name="state"
                value={filters.state}
                onChange={handleFilterChange}
                className="w-full rounded-xl border border-[#06392f]/25 bg-white px-4 py-3 text-[#06392f] outline-none focus:border-[#06392f]"
              >
                <option value="">All states</option>
                {INDIAN_STATES.map((state) => (
                  <option key={state} value={state}>{state}</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="city-filter" className="mb-2 block text-sm font-semibold text-[#06392f]">Town or city</label>
              <input
                id="city-filter"
                type="text"
                name="city"
                value={filters.city}
                onChange={handleFilterChange}
                placeholder="Enter a town or city"
                className="w-full rounded-xl border border-[#06392f]/25 bg-white px-4 py-3 text-[#06392f] outline-none placeholder:text-gray-500 focus:border-[#06392f]"
              />
            </div>

            <button
              type="submit"
              className="rounded-xl bg-[#06392f] px-6 py-3 font-bold text-white transition hover:bg-[#0b4f40]"
            >
              Apply filter
            </button>
          </form>

          {error && (
            <p role="alert" className="mb-6 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </p>
          )}

          {projects.length === 0 ? (
            <div className="rounded-2xl border border-[#c9a86a]/50 bg-[#e6efea] p-8 text-center">
              <h2 className="text-xl font-bold text-[#06392f]">No matching open projects</h2>
              <p className="mt-2 text-gray-600">
                {appliedFilters.state || appliedFilters.city
                  ? 'Try changing or clearing your location filters.'
                  : 'Check back later for new projects.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              {projects.map((project) => (
                <div key={project.id} className="rounded-2xl border border-[#c9a86a]/50 bg-[#e6efea] p-6 shadow-xl transition hover:border-[#06392f]/50 hover:shadow-2xl">
                  <h2 className="text-xl font-bold text-[#06392f]">{project.title}</h2>
                  <p className="mt-1 text-sm text-gray-700">
                    {project.description?.slice(0, 160)}
                    {project.description?.length > 160 && '...'}
                  </p>
                  {project.description?.length > 160 && (
                    <details className="mt-2 text-sm text-gray-700">
                      <summary className="cursor-pointer font-semibold text-[#238763]">Read the full brief before bidding</summary>
                      <p className="mt-2 whitespace-pre-wrap">{project.description}</p>
                    </details>
                  )}
                  <AiTextTools source={{ kind: 'project', id: project.id }} />
                  <div className="mt-3 space-y-1 text-sm text-gray-600">
                    <p><span className="font-semibold text-[#06392f]">Type:</span> {project.project_type?.replaceAll('_', ' ').toUpperCase() || 'Not specified'}</p>
                    <p><span className="font-semibold text-[#06392f]">Location:</span> {[project.mandal, project.state].filter(Boolean).join(', ') || project.location || 'Not specified'}</p>
                    <p><span className="font-semibold text-[#06392f]">Timeline:</span> {project.timeline_days ? `${project.timeline_days} days` : 'Not specified'}</p>
                    <p>
                      <span className="font-semibold text-[#06392f]">Tier:</span> {tierForProject(project.project_tier).name}
                      {' '}· {tierForProject(project.project_tier).credits} credit{tierForProject(project.project_tier).credits === 1 ? '' : 's'} to bid
                      {project.scope_type === 'single_item' && ' · Single item or small work'}
                    </p>
                    {scopeLabel(project.scope_type) && (
                      <p><span className="font-semibold text-[#06392f]">Scope:</span> {scopeLabel(project.scope_type)}</p>
                    )}
                    {finishLabel(project.finish_level) && (
                      <p><span className="font-semibold text-[#06392f]">Finish:</span> {finishLabel(project.finish_level)}</p>
                    )}
                    {project.floor_plan_url && (
                      <p>
                        <span className="font-semibold text-[#06392f]">Floor plan:</span>{' '}
                        <button type="button" onClick={() => openFloorPlan(project.id).catch((err) => alert(err.message))} className="font-semibold text-[#238763] underline">
                          View floor plan
                        </button>
                      </p>
                    )}
                    {project.room_dimensions && (
                      <p className="whitespace-pre-wrap">
                        <span className="font-semibold text-[#06392f]">Site measurements:</span> {project.room_dimensions}
                      </p>
                    )}
                    {project.plywood_brands?.length > 0 && (
                      <p><span className="font-semibold text-[#06392f]">Plywood:</span> {project.plywood_brands.join(', ')}</p>
                    )}
                    <p><span className="font-semibold text-[#06392f]">Posted by:</span> {project.homeownerName || 'Anonymous'}</p>
                  </div>
                  <button
                    onClick={() => router.push(`/dashboard/bid?projectId=${project.id}`)}
                    className="mt-4 w-full rounded-lg bg-[#06392f] py-2 font-bold text-white transition hover:bg-[#0b4f40]"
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