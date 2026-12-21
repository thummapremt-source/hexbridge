'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '../../../lib/supabaseClient'
import Sidebar from '../../../components/Sidebar'
import { INDIAN_STATES } from '../../../lib/indianStates'
import { PROJECT_TYPES } from '../../../lib/projectTypes'
import { FINISH_LEVELS, SCOPE_TYPES, suggestTier } from '../../../lib/pricing'

const initialForm = {
  title: '',
  description: '',
  state: '',
  mandal: '',
  project_type: '1bhk',
  scope_type: 'full_home',
  finish_level: 'standard',
  measurements: '',
  timeline_days: '56',
}

// Error with a short reference code shown to the user, so the team can tell
// which step failed without browser DevTools.
function floorPlanError(message, code) {
  const error = new Error(message)
  error.reference = `floor_plan_upload/${code}`
  return error
}

export default function PostProjectPage() {
  const router = useRouter()
  const floorPlanInputRef = useRef(null)
  const [form, setForm] = useState(initialForm)
  const [floorPlan, setFloorPlan] = useState(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [isHomeowner, setIsHomeowner] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  useEffect(() => {
    async function checkAccess() {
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
          .select('role')
          .eq('id', user.id)
          .maybeSingle()

        if (profileError) throw profileError

        setIsHomeowner(profile?.role === 'homeowner')
      } catch (err) {
        console.error('Access check failed:', err)
        setError('We could not verify your account. Please sign in again.')
      } finally {
        setLoading(false)
      }
    }

    checkAccess()
  }, [router])

  const updateField = (event) => {
    const { name, value } = event.target
    setForm((current) => ({ ...current, [name]: value }))
  }

  const handleFloorPlanChange = (event) => {
    const file = event.target.files?.[0]
    if (!file) {
      setFloorPlan(null)
      return
    }

    const supportedTypes = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp']
    if (!supportedTypes.includes(file.type)) {
      setError('Please upload the floor plan as a PDF, PNG, JPG or WebP file.')
      event.target.value = ''
      setFloorPlan(null)
      return
    }

    if (file.size > 10 * 1024 * 1024) {
      setError('The floor plan must be 10 MB or smaller.')
      event.target.value = ''
      setFloorPlan(null)
      return
    }

    setError('')
    setFloorPlan(file)
  }

  const handleSubmit = async (event) => {
    event.preventDefault()

    if (!supabase) {
      setError('We could not post your project right now. Please try again later.')
      return
    }

    if (!form.title.trim() || !form.description.trim() || !form.state || !form.mandal.trim()) {
      setError('Please complete the project title, project details, state, and town or city.')
      return
    }

    if (!floorPlan) {
      setError('A floor plan is required to post a project on HexBridge. Please upload your floor plan to continue.')
      return
    }


    try {
      setSaving(true)
      setError('')
      setSuccess('')

      const { data: { user } } = await supabase.auth.getUser()
      if (!user) {
        router.push('/login')
        return
      }

      // Server validates magic bytes/size (SVG rejected) and uploads to
      // the private bucket. Only the private storage path is stored.
      const { data: { session } } = await supabase.auth.getSession()
      const uploadForm = new FormData()
      uploadForm.append('file', floorPlan)
      let uploadResponse
      try {
        uploadResponse = await fetch('/api/floor-plan/upload', {
          method: 'POST',
          headers: { Authorization: `Bearer ${session?.access_token || ''}` },
          body: uploadForm,
        })
      } catch {
        throw floorPlanError('We could not reach HexBridge. Please check your connection and try again.', 'network_error')
      }
      const uploadData = await uploadResponse.json().catch(() => ({}))
      if (!uploadResponse.ok || !uploadData.path) {
        // Vercel rejects request bodies over about 4.5 MB before our server
        // code runs, returning a non-JSON 413.
        if (uploadResponse.status === 413 && !uploadData.code) {
          throw floorPlanError(
            'This floor plan file is too large to upload from the website. Please upload a file under 4 MB.',
            'platform_body_too_large',
          )
        }
        throw floorPlanError(
          uploadData.error || 'Floor plan upload failed. Please try again.',
          uploadData.code || `http_${uploadResponse.status}`,
        )
      }
      const floorPlanUrl = uploadData.path

      const tier = suggestTier({
        scopeType: form.scope_type,
        finishLevel: form.finish_level,
      })
      const basePayload = {
        homeowner_id: user.id,
        title: form.title.trim(),
        description: form.description.trim(),
        location: `${form.mandal.trim()}, ${form.state}`,
        state: form.state,
        mandal: form.mandal.trim(),
        project_type: form.project_type,
        // Tier is suggested from scope + finish, not chosen freely,
        // so a small job cannot be labelled Luxury and overcharge designers.
        project_tier: tier.tierId,
        timeline_days: Number(form.timeline_days) || 56,
        floor_plan_url: floorPlanUrl,
        room_dimensions: form.measurements.trim() || null,
        status: 'open',
      }

      // Scope/finish columns ship with the Phase 2 DB migration. Until
      // then, fall back to recording them at the top of the description
      // so designers still see the full brief.
      let { error: insertError } = await supabase.from('projects').insert([{
        ...basePayload,
        budget_rupees: null,
        scope_type: form.scope_type,
        finish_level: form.finish_level,
        suggested_tier: tier.tierId,
      }])

      if (insertError && (insertError.code === '42703' || insertError.code === 'PGRST204')) {
        const scopeName = SCOPE_TYPES.find((item) => item.id === form.scope_type)?.name || form.scope_type
        const finishName = FINISH_LEVELS.find((item) => item.id === form.finish_level)?.name || form.finish_level
        const briefHeader = [
          `Scope: ${scopeName}`,
          `Finish: ${finishName}`,
          '',
        ].join('\n')
        const fallback = await supabase.from('projects').insert([{
          ...basePayload,
          description: briefHeader + basePayload.description,
        }])
        insertError = fallback.error
      }

      if (insertError) {
        throw insertError
      }

      setSuccess('Your project has been posted successfully.')
      setForm(initialForm)
      setFloorPlan(null)
      if (floorPlanInputRef.current) floorPlanInputRef.current.value = ''
      router.push('/dashboard/my-projects')
    } catch (err) {
      // Codes only in the console; never tokens or file contents.
      console.error('Project creation failed:', err?.reference || err?.code || 'unknown')
      if (err?.reference) {
        setError(`${err.message} (Reference: ${err.reference})`)
      } else {
        setError(
          err?.code === '23514' && err?.message?.includes('projects_project_type_check')
            ? 'Please select a valid home size and try again.'
            : `We could not post your project. Please review the details and try again. (Reference: project_insert/${err?.code || 'unknown'})`,
        )
      }
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#101820] flex items-center justify-center">
        <div className="text-[#d4a843] text-xl font-semibold">Checking your account...</div>
      </div>
    )
  }

  if (!isHomeowner) {
    return (
      <div className="min-h-screen bg-[#101820] flex">
        <Sidebar />
        <div className="flex-1 p-6 lg:ml-64 flex items-center justify-center">
          <div className="max-w-lg rounded-2xl border border-white/10 bg-[#1a2a3a] p-8 text-center shadow-xl">
            <h2 className="text-2xl font-bold text-red-500">Access restricted</h2>
            <p className="mt-2 text-gray-300">This page is available only to homeowners.</p>
            <button
              onClick={() => router.push('/dashboard')}
              className="mt-4 rounded-lg bg-[#d4a843] px-6 py-2 font-bold text-[#101820] transition hover:bg-[#c49a3a]"
            >
              Go to dashboard
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#101820] flex">
      <Sidebar />

      <main className="flex-1 p-6 lg:ml-64">
        <div className="max-w-3xl mx-auto">
          <div className="rounded-2xl border border-white/10 bg-[#1a2a3a] p-6 shadow-xl md:p-8">
            <div className="mb-6">
              <p className="text-sm uppercase tracking-[0.22em] text-[#d4a843] font-semibold">HexBridge</p>
              <h1 className="mt-2 text-3xl font-bold text-white">Post your project</h1>
              <p className="mt-3 text-sm leading-relaxed text-gray-300">
                Posting is free. Designers pay to submit a quote for your project, so please describe your requirements in detail. A clear brief helps designers understand the scope and provide accurate quotes.
              </p>
            </div>

            {error && (
              <div role="alert" className="mb-4 rounded-lg border border-red-400/30 bg-red-950/40 px-4 py-3 text-sm text-red-300">
                {error}
              </div>
            )}

            {success && (
              <div role="status" className="mb-4 rounded-lg border border-green-400/30 bg-green-950/30 px-4 py-3 text-sm text-green-300">
                {success}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-5">
              <div>
                <label htmlFor="title" className="mb-2 block text-sm font-semibold text-gray-200">Project title</label>
                <input
                  id="title"
                  type="text"
                  name="title"
                  value={form.title}
                  onChange={updateField}
                  placeholder="For example: 3 BHK complete home interiors"
                  required
                  className="w-full rounded-xl border border-white/15 bg-[#101820] px-4 py-3 text-white outline-none placeholder:text-gray-500 focus:border-[#d4a843]"
                />
              </div>

              <div>
                <label htmlFor="project_type" className="mb-2 block text-sm font-semibold text-gray-200">Home size</label>
                <select
                  id="project_type"
                  name="project_type"
                  value={form.project_type}
                  onChange={updateField}
                  className="w-full rounded-xl border border-white/15 bg-[#101820] px-4 py-3 text-white outline-none focus:border-[#d4a843]"
                >
                  {PROJECT_TYPES.map((type) => (
                    <option key={type.value} value={type.value}>{type.label}</option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="state" className="mb-2 block text-sm font-semibold text-gray-200">State</label>
                <select
                  id="state"
                  name="state"
                  value={form.state}
                  onChange={updateField}
                  required
                  className="w-full rounded-xl border border-white/15 bg-[#101820] px-4 py-3 text-white outline-none focus:border-[#d4a843]"
                >
                  <option value="">Select a state or union territory</option>
                  {INDIAN_STATES.map((state) => (
                    <option key={state} value={state}>{state}</option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="mandal" className="mb-2 block text-sm font-semibold text-gray-200">Town or city</label>
                <input
                  id="mandal"
                  type="text"
                  name="mandal"
                  value={form.mandal}
                  onChange={updateField}
                  placeholder="For example: Pune, Indore or Kochi"
                  required
                  className="w-full rounded-xl border border-white/15 bg-[#101820] px-4 py-3 text-white outline-none placeholder:text-gray-500 focus:border-[#d4a843]"
                />
              </div>

              <div>
                <label htmlFor="description" className="mb-2 block text-sm font-semibold text-gray-200">Project details</label>
                <textarea
                  id="description"
                  name="description"
                  value={form.description}
                  onChange={updateField}
                  rows={6}
                  placeholder="For example: Complete interiors for a 3 BHK home, including a modular kitchen, wardrobes in three bedrooms, a TV unit and a false ceiling. We prefer light colours and a premium finish. The home is ready for measurement."
                  required
                  className="w-full rounded-xl border border-white/15 bg-[#101820] px-4 py-3 text-white outline-none placeholder:text-gray-500 focus:border-[#d4a843]"
                />
                <p className="mt-2 text-xs leading-relaxed text-gray-400">
                  Include the rooms or items required, approximate sizes if available, your preferred style or materials, and any must-have features.
                </p>
              </div>

              <div>
                <label htmlFor="scope_type" className="mb-2 block text-sm font-semibold text-gray-200">What work do you need?</label>
                <select
                  id="scope_type"
                  name="scope_type"
                  value={form.scope_type}
                  onChange={updateField}
                  className="w-full rounded-xl border border-white/15 bg-[#101820] px-4 py-3 text-white outline-none focus:border-[#d4a843]"
                >
                  {SCOPE_TYPES.map((scope) => (
                    <option key={scope.id} value={scope.id}>{scope.name}</option>
                  ))}
                </select>
                <p className="mt-2 text-xs text-gray-400">Select the option that best matches your requirement. For example, a single wardrobe or TV unit is single-item work.</p>
              </div>


              <div>
                <label htmlFor="finish_level" className="mb-2 block text-sm font-semibold text-gray-200">Preferred finish</label>
                <select
                  id="finish_level"
                  name="finish_level"
                  value={form.finish_level}
                  onChange={updateField}
                  className="w-full rounded-xl border border-white/15 bg-[#101820] px-4 py-3 text-white outline-none focus:border-[#d4a843]"
                >
                  {FINISH_LEVELS.map((finish) => (
                    <option key={finish.id} value={finish.id}>{finish.name}</option>
                  ))}
                </select>
                <p className="mt-2 text-xs text-gray-400">Choose the finish quality you expect. This helps designers quote for the appropriate materials and workmanship.</p>
              </div>

              <div className="rounded-xl border border-[#d4a843]/40 bg-[#101820] px-4 py-3">
                <p className="text-sm font-semibold text-gray-200">Please post only if you genuinely intend to hire a designer.</p>
                <p className="mt-1 text-xs leading-relaxed text-gray-400">
                  Designers pay to submit a quote. A complete and accurate brief respects their time and investment and helps you receive relevant quotes.
                </p>
              </div>

              <div className="rounded-2xl border border-white/10 bg-[#101820] p-4">
                <h2 className="text-sm font-semibold text-gray-200">Floor plan (required)</h2>
                <p className="mt-1 text-xs leading-relaxed text-gray-400">
                  A floor plan is required to post a project on HexBridge. Designers need it to understand the layout, calculate quantities and provide an accurate quote. If you do not have a floor plan, please obtain one before posting.
                </p>

                <div className="mt-4">
                  <label htmlFor="floor-plan" className="mb-2 block text-sm font-semibold text-gray-200">Upload floor plan</label>
                  <input
                    ref={floorPlanInputRef}
                    id="floor-plan"
                    type="file"
                    accept="image/*,.pdf,application/pdf"
                    onChange={handleFloorPlanChange}
                    className="block w-full rounded-xl border border-white/15 bg-[#1a2a3a] px-4 py-3 text-sm text-gray-200 file:mr-4 file:rounded-lg file:border-0 file:bg-[#d4a843] file:px-4 file:py-2 file:text-sm file:font-semibold file:text-[#101820] hover:file:bg-[#c49a3a]"
                  />
                  <p className="mt-2 text-xs text-gray-400">Upload an image or PDF. Maximum file size: 10 MB.</p>
                  {floorPlan && <p className="mt-1 text-sm text-gray-300">Selected: {floorPlan.name}</p>}
                </div>

                <div className="my-4 flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.18em] text-gray-500">
                  <span className="h-px flex-1 bg-white/10" />
                  <span>additional details</span>
                  <span className="h-px flex-1 bg-white/10" />
                </div>

                <div>
                  <label htmlFor="measurements" className="mb-2 block text-sm font-semibold text-gray-200">Site measurements (optional)</label>
                  <textarea
                    id="measurements"
                    name="measurements"
                    rows="5"
                    value={form.measurements}
                    onChange={updateField}
                    placeholder="For example: Living room 16 ft × 11 ft; kitchen 10 ft × 8 ft; master bedroom 14 ft × 12 ft; wardrobe wall 8 ft wide × 9 ft high."
                    className="w-full rounded-xl border border-white/15 bg-[#1a2a3a] px-4 py-3 text-white outline-none placeholder:text-gray-500 focus:border-[#d4a843]"
                  />
                  <p className="mt-2 text-xs text-gray-400">
                    You may also mention the length, width and height of each room or item. Measurements are additional information and do not replace the required floor plan.
                  </p>
                </div>
              </div>

              <div>
                  <label htmlFor="timeline_days" className="mb-2 block text-sm font-semibold text-gray-200">Expected timeline (days)</label>
                  <input
                    id="timeline_days"
                    type="number"
                    name="timeline_days"
                    min="1"
                    max="365"
                    value={form.timeline_days}
                    onChange={updateField}
                    className="w-full rounded-xl border border-white/15 bg-[#101820] px-4 py-3 text-white outline-none focus:border-[#d4a843]"
                  />
                  <p className="mt-2 text-xs text-gray-400">Enter the expected completion time in days.</p>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-[#d4a843] px-6 py-3 text-sm font-bold text-[#101820] shadow-lg shadow-[#d4a843]/20 transition hover:bg-[#c49a3a] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {saving ? 'Posting your project...' : 'Post project'}
                </button>

                <button
                  type="button"
                  onClick={() => router.push('/dashboard/my-projects')}
                  className="rounded-xl border border-white/20 px-6 py-3 text-sm font-bold text-gray-200 transition hover:border-[#d4a843]/60 hover:text-white"
                >
                  View my projects
                </button>
              </div>
            </form>
          </div>
        </div>
      </main>
    </div>
  )
}