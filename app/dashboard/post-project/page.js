'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '../../../lib/supabaseClient'
import { uploadFloorPlan } from '../../../lib/floorPlanClient'
import Sidebar from '../../../components/Sidebar'
import { INDIAN_STATES } from '../../../lib/indianStates'
import { PROJECT_TYPES } from '../../../lib/projectTypes'
import { FINISH_LEVELS, SCOPE_TYPES, suggestTier } from '../../../lib/pricing'
import { prepareBriefText } from '../../../lib/sarvam/briefText'
import VoiceBrief from '../../../components/sarvam/VoiceBrief'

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
  // True once a voice brief was converted. Only then are phone numbers
  // masked before saving; typed-only briefs are saved exactly as before.
  const [voiceUsed, setVoiceUsed] = useState(false)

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

  // Voice brief: the homeowner confirms each suggestion; only then does it
  // fill the matching form field. Nothing is posted automatically.
  const applySuggestion = (field, value) => {
    if (field === 'measurements') {
      setForm((current) => ({
        ...current,
        measurements: current.measurements.trim() ? `${current.measurements.trim()}\n${value}` : String(value),
      }))
      return
    }
    setForm((current) => ({ ...current, [field]: String(value) }))
  }

  const useVoiceText = (text) => {
    const value = String(text || '').trim()
    if (!value) return
    setForm((current) => ({
      ...current,
      description: current.description.trim() ? `${current.description.trim()}\n\n${value}` : value,
    }))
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

    const text = prepareBriefText(form, { voiceUsed })

    if (!text.title || !text.description || !form.state || !form.mandal.trim()) {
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

      // Uploads as the signed-in homeowner (RLS decides). Small files are
      // checked by the server before storing; large files go straight to
      // storage and are checked right after. Only the private path is kept.
      const floorPlanUrl = await uploadFloorPlan(floorPlan)

      const tier = suggestTier({
        scopeType: form.scope_type,
        finishLevel: form.finish_level,
      })
      const basePayload = {
        homeowner_id: user.id,
        title: text.title,
        description: text.description,
        location: `${form.mandal.trim()}, ${form.state}`,
        state: form.state,
        mandal: form.mandal.trim(),
        project_type: form.project_type,
        // Tier is suggested from scope + finish, not chosen freely,
        // so a small job cannot be labelled Luxury and overcharge designers.
        project_tier: tier.tierId,
        timeline_days: Number(form.timeline_days) || 56,
        floor_plan_url: floorPlanUrl,
        room_dimensions: text.measurements || null,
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
      setVoiceUsed(false)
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
      <div className="min-h-screen bg-white flex items-center justify-center">
        <div className="text-[#238763] text-xl font-semibold">Checking your account…</div>
      </div>
    )
  }

  if (!isHomeowner) {
    return (
      <div className="min-h-screen bg-white flex">
        <Sidebar />
        <div className="flex-1 p-6 lg:ml-64 flex items-center justify-center">
          <div className="max-w-lg rounded-2xl border border-[#c9a86a]/50 bg-[#e6efea] p-8 text-center shadow-xl">
            <h2 className="text-2xl font-bold text-red-500">Access restricted</h2>
            <p className="mt-2 text-gray-700">This page is available only to homeowners.</p>
            <button
              onClick={() => router.push('/dashboard')}
              className="mt-4 rounded-lg bg-[#06392f] px-6 py-2 font-bold text-white transition hover:bg-[#0b4f40]"
            >
              Go to dashboard
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-white flex">
      <Sidebar />

      <main className="flex-1 p-6 lg:ml-64">
        <div className="max-w-3xl mx-auto">
          <div className="rounded-2xl border border-[#c9a86a]/50 bg-[#e6efea] p-6 shadow-xl md:p-8">
            <div className="mb-6">
              <p className="text-sm uppercase tracking-[0.22em] text-[#238763] font-semibold">HexBridge</p>
              <h1 className="mt-2 text-3xl font-bold text-[#06392f]">Post your project</h1>
              <p className="mt-3 text-sm leading-relaxed text-gray-700">
                Posting is free. Designers pay to submit a quote for your project, so please describe your requirements in detail. A clear brief helps designers understand the scope and provide accurate quotes.
              </p>
            </div>

            {error && (
              <div role="alert" className="mb-4 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700">
                {error}
              </div>
            )}

            {success && (
              <div role="status" className="mb-4 rounded-lg border border-green-400/30 bg-green-950/30 px-4 py-3 text-sm text-green-300">
                {success}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-5">
              <VoiceBrief onUseText={useVoiceText} onApply={applySuggestion} onVoiceUsed={() => setVoiceUsed(true)} />

              <div>
                <label htmlFor="title" className="mb-2 block text-sm font-semibold text-[#06392f]">Project title</label>
                <input
                  id="title"
                  type="text"
                  name="title"
                  value={form.title}
                  onChange={updateField}
                  placeholder="For example: 3 BHK complete home interiors"
                  required
                  className="w-full rounded-xl border border-[#06392f]/25 bg-white px-4 py-3 text-[#06392f] outline-none placeholder:text-gray-500 focus:border-[#06392f]"
                />
              </div>

              <div>
                <label htmlFor="project_type" className="mb-2 block text-sm font-semibold text-[#06392f]">Home size</label>
                <select
                  id="project_type"
                  name="project_type"
                  value={form.project_type}
                  onChange={updateField}
                  className="w-full rounded-xl border border-[#06392f]/25 bg-white px-4 py-3 text-[#06392f] outline-none focus:border-[#06392f]"
                >
                  {PROJECT_TYPES.map((type) => (
                    <option key={type.value} value={type.value}>{type.label}</option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="state" className="mb-2 block text-sm font-semibold text-[#06392f]">State</label>
                <select
                  id="state"
                  name="state"
                  value={form.state}
                  onChange={updateField}
                  required
                  className="w-full rounded-xl border border-[#06392f]/25 bg-white px-4 py-3 text-[#06392f] outline-none focus:border-[#06392f]"
                >
                  <option value="">Select a state or union territory</option>
                  {INDIAN_STATES.map((state) => (
                    <option key={state} value={state}>{state}</option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="mandal" className="mb-2 block text-sm font-semibold text-[#06392f]">Town or city</label>
                <input
                  id="mandal"
                  type="text"
                  name="mandal"
                  value={form.mandal}
                  onChange={updateField}
                  placeholder="For example: Pune, Indore or Kochi"
                  required
                  className="w-full rounded-xl border border-[#06392f]/25 bg-white px-4 py-3 text-[#06392f] outline-none placeholder:text-gray-500 focus:border-[#06392f]"
                />
              </div>

              <div>
                <label htmlFor="description" className="mb-2 block text-sm font-semibold text-[#06392f]">Project details</label>
                <textarea
                  id="description"
                  name="description"
                  value={form.description}
                  onChange={updateField}
                  rows={6}
                  placeholder="For example: Complete interiors for a 3 BHK home, including a modular kitchen, wardrobes in three bedrooms, a TV unit and a false ceiling. We prefer light colours and a premium finish. The home is ready for measurement."
                  required
                  className="w-full rounded-xl border border-[#06392f]/25 bg-white px-4 py-3 text-[#06392f] outline-none placeholder:text-gray-500 focus:border-[#06392f]"
                />
                <p className="mt-2 text-xs leading-relaxed text-gray-600">
                  Include the rooms or items required, approximate sizes if available, your preferred style or materials, and any must-have features.
                </p>
              </div>

              <div>
                <label htmlFor="scope_type" className="mb-2 block text-sm font-semibold text-[#06392f]">What work do you need?</label>
                <select
                  id="scope_type"
                  name="scope_type"
                  value={form.scope_type}
                  onChange={updateField}
                  className="w-full rounded-xl border border-[#06392f]/25 bg-white px-4 py-3 text-[#06392f] outline-none focus:border-[#06392f]"
                >
                  {SCOPE_TYPES.map((scope) => (
                    <option key={scope.id} value={scope.id}>{scope.name}</option>
                  ))}
                </select>
                <p className="mt-2 text-xs text-gray-600">Select the option that best matches your requirement. For example, a single wardrobe or TV unit is single-item work.</p>
              </div>


              <div>
                <label htmlFor="finish_level" className="mb-2 block text-sm font-semibold text-[#06392f]">Preferred finish</label>
                <select
                  id="finish_level"
                  name="finish_level"
                  value={form.finish_level}
                  onChange={updateField}
                  className="w-full rounded-xl border border-[#06392f]/25 bg-white px-4 py-3 text-[#06392f] outline-none focus:border-[#06392f]"
                >
                  {FINISH_LEVELS.map((finish) => (
                    <option key={finish.id} value={finish.id}>{finish.name}</option>
                  ))}
                </select>
                <p className="mt-2 text-xs text-gray-600">Choose the finish quality you expect. This helps designers quote for the appropriate materials and workmanship.</p>
              </div>

              <div className="rounded-xl border border-[#06392f]/40 bg-white px-4 py-3">
                <p className="text-sm font-semibold text-[#06392f]">Please post only if you genuinely intend to hire a designer.</p>
                <p className="mt-1 text-xs leading-relaxed text-gray-600">
                  Designers pay to submit a quote. A complete and accurate brief respects their time and investment and helps you receive relevant quotes.
                </p>
              </div>

              <div className="rounded-2xl border border-[#c9a86a]/50 bg-[#e6efea] p-4">
                <h2 className="text-sm font-semibold text-[#06392f]">Floor plan (required)</h2>
                <p className="mt-1 text-xs leading-relaxed text-gray-600">
                  A floor plan is required to post a project on HexBridge. Designers need it to understand the layout, calculate quantities and provide an accurate quote. If you do not have a floor plan, please obtain one before posting.
                </p>

                <div className="mt-4">
                  <label htmlFor="floor-plan" className="mb-2 block text-sm font-semibold text-[#06392f]">Upload floor plan</label>
                  <input
                    ref={floorPlanInputRef}
                    id="floor-plan"
                    type="file"
                    accept="image/*,.pdf,application/pdf"
                    onChange={handleFloorPlanChange}
                    className="block w-full rounded-xl border border-[#06392f]/25 bg-white px-4 py-3 text-sm text-[#06392f] file:mr-4 file:rounded-lg file:border-0 file:bg-[#e6efea] file:px-4 file:py-2 file:text-sm file:font-semibold file:text-[#06392f] hover:file:bg-[#e6efea]"
                  />
                  <p className="mt-2 text-xs text-gray-600">Upload an image or PDF. Maximum file size: 10 MB.</p>
                  {floorPlan && <p className="mt-1 text-sm text-gray-700">Selected: {floorPlan.name}</p>}
                </div>

                <div className="my-4 flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.18em] text-gray-500">
                  <span className="h-px flex-1 bg-white/10" />
                  <span>additional details</span>
                  <span className="h-px flex-1 bg-white/10" />
                </div>

                <div>
                  <label htmlFor="measurements" className="mb-2 block text-sm font-semibold text-[#06392f]">Site measurements (optional)</label>
                  <textarea
                    id="measurements"
                    name="measurements"
                    rows="5"
                    value={form.measurements}
                    onChange={updateField}
                    placeholder="For example: Living room 16 ft × 11 ft; kitchen 10 ft × 8 ft; master bedroom 14 ft × 12 ft; wardrobe wall 8 ft wide × 9 ft high."
                    className="w-full rounded-xl border border-[#06392f]/25 bg-white px-4 py-3 text-[#06392f] outline-none placeholder:text-gray-500 focus:border-[#06392f]"
                  />
                  <p className="mt-2 text-xs text-gray-600">
                    You may also mention the length, width and height of each room or item. Measurements are additional information and do not replace the required floor plan.
                  </p>
                </div>
              </div>

              <div>
                  <label htmlFor="timeline_days" className="mb-2 block text-sm font-semibold text-[#06392f]">Expected timeline (days)</label>
                  <input
                    id="timeline_days"
                    type="number"
                    name="timeline_days"
                    min="1"
                    max="365"
                    value={form.timeline_days}
                    onChange={updateField}
                    className="w-full rounded-xl border border-[#06392f]/25 bg-white px-4 py-3 text-[#06392f] outline-none focus:border-[#06392f]"
                  />
                  <p className="mt-2 text-xs text-gray-600">Enter the expected completion time in days.</p>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-[#06392f] px-6 py-3 text-sm font-bold text-white shadow-lg shadow-[#06392f]/20 transition hover:bg-[#0b4f40] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {saving ? 'Posting your project…' : 'Post project'}
                </button>

                <button
                  type="button"
                  onClick={() => router.push('/dashboard/my-projects')}
                  className="rounded-xl border border-white/20 px-6 py-3 text-sm font-bold text-[#06392f] transition hover:border-[#06392f]/60 hover:text-[#06392f]"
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