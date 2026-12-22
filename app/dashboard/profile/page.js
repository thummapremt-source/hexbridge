'use client'

import { useEffect, useState } from 'react'
import { supabase } from '../../../lib/supabaseClient'
import { useRouter } from 'next/navigation'
import { INDIAN_STATES } from '../../../lib/indianStates'
import Sidebar from '../../../components/Sidebar'

export default function ProfilePage() {
  const router = useRouter()
  const [userId, setUserId] = useState(null)
  const [role, setRole] = useState('')
  const [verificationStatus, setVerificationStatus] = useState('unverified')
  const [verificationNote, setVerificationNote] = useState('')
  const [formData, setFormData] = useState({
    full_name: '',
    phone: '',
    company_name: '',
    state: '',
    city: '',
    bio: '',
    experience_years: '',
    service_areas: '',
    specialisations: '',
    portfolio_url: '',
    instagram_url: '',
  })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [success, setSuccess] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    async function loadProfile() {
      try {
        const { data: { user } } = await supabase.auth.getUser()

        if (!user) {
          router.push('/login')
          return
        }

        const { data: profile, error: profileError } = await supabase
          .from('profiles')
          .select('role, full_name, phone, company_name, state, city, bio, experience_years, service_areas, specialisations, portfolio_url, instagram_url, verification_status, verification_note')
          .eq('id', user.id)
          .single()

        if (profileError) throw profileError

        setUserId(user.id)
        setRole(profile?.role || '')
        setVerificationStatus(profile?.verification_status || 'unverified')
        setVerificationNote(profile?.verification_note || '')
        setFormData({
          full_name: profile?.full_name || '',
          phone: profile?.phone || '',
          company_name: profile?.company_name || '',
          state: profile?.state || '',
          city: profile?.city || '',
          bio: profile?.bio || '',
          experience_years: profile?.experience_years ?? '',
          service_areas: profile?.service_areas || '',
          specialisations: profile?.specialisations || '',
          portfolio_url: profile?.portfolio_url || '',
          instagram_url: profile?.instagram_url || '',
        })
      } catch (loadError) {
        console.error('Error loading profile:', loadError)
        setError('Unable to load your profile. Please try again.')
      } finally {
        setLoading(false)
      }
    }

    loadProfile()
  }, [router])

  const handleChange = (event) => {
    const { name, value } = event.target
    setFormData((current) => ({ ...current, [name]: value }))
    setSuccess('')
    setError('')
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (!userId) {
      setError('Your session has expired. Please sign in again.')
      return
    }

    setSaving(true)
    setSuccess('')
    setError('')

    try {
      if (role === 'designer') {
        const { data, error: rpcError } = await supabase.rpc('submit_designer_verification', {
          p_full_name: formData.full_name,
          p_phone: formData.phone,
          p_company_name: formData.company_name,
          p_state: formData.state,
          p_city: formData.city,
          p_bio: formData.bio,
          p_experience_years: formData.experience_years === '' ? null : Number(formData.experience_years),
          p_service_areas: formData.service_areas,
          p_specialisations: formData.specialisations,
          p_portfolio_url: formData.portfolio_url,
          p_instagram_url: formData.instagram_url,
        })
        if (rpcError) throw rpcError
        const result = Array.isArray(data) ? data[0] : data
        setVerificationStatus(result?.verification_status || 'pending')
        setVerificationNote('')
        setSuccess(result?.verification_status === 'verified'
          ? 'Your profile has been updated. Your verified badge remains active.'
          : 'Your profile has been submitted for verification. We will review your profile and portfolio, and your 2 free credits will be added once you are approved.')
      } else {
        const { error: updateError } = await supabase
          .from('profiles')
          .update({
            full_name: formData.full_name.trim(),
            phone: formData.phone.trim(),
            company_name: formData.company_name.trim() || null,
            state: formData.state.trim(),
            city: formData.city.trim(),
          })
          .eq('id', userId)
        if (updateError) throw updateError
        setSuccess('Your profile has been updated.')
      }
    } catch (updateError) {
      console.error('Error updating profile:', updateError)
      setError(updateError?.message || 'Unable to update your profile. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center">
        <div className="text-[#238763] text-xl font-semibold">Loading your profile…</div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-white lg:flex">
      <Sidebar />
      <main className="min-w-0 flex-1 p-4 sm:p-6 lg:ml-64">
        <div className="mx-auto max-w-2xl rounded-2xl border border-[#c9a86a]/50 bg-[#e6efea] p-5 shadow-xl sm:p-8">
          <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h1 className="text-3xl font-bold text-[#06392f]">My Profile</h1>
            <button
              type="button"
              onClick={() => router.push('/dashboard')}
              className="font-semibold text-gray-700 transition hover:text-[#238763]"
            >
              Back to dashboard
            </button>
          </div>

          {error && <p role="alert" className="mb-4 text-red-700">{error}</p>}
          {success && <p role="status" className="mb-4 text-green-300">{success}</p>}

          {role === 'designer' && (
            <div className="mb-6 rounded-xl border border-[#06392f]/40 bg-white p-4 text-sm text-[#06392f]">
              <p><span className="font-bold text-[#238763]">Verification:</span> {verificationStatus === 'verified' ? 'Verified designer' : verificationStatus === 'pending' ? 'Under review' : verificationStatus === 'rejected' ? 'Changes requested' : 'Not submitted'}</p>
              <p className="mt-1 text-gray-600">Complete your profile and add a portfolio or Instagram link. No ID documents are required. Once approved, homeowners will see your verified badge and you will receive 2 free Bid Credits (one time only).</p>
              {verificationNote && <p className="mt-2 text-amber-200">Review note: {verificationNote}</p>}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label htmlFor="full_name" className="mb-1 block font-semibold text-[#06392f]">Full name</label>
              <input
                id="full_name"
                name="full_name"
                type="text"
                value={formData.full_name}
                onChange={handleChange}
                className="w-full rounded-lg border border-[#06392f]/25 bg-white p-3 text-[#06392f] outline-none focus:border-[#06392f]"
                required
              />
            </div>

            <div>
              <label htmlFor="phone" className="mb-1 block font-semibold text-[#06392f]">Mobile number</label>
              <input
                id="phone"
                name="phone"
                type="text"
                value={formData.phone}
                onChange={handleChange}
                className="w-full rounded-lg border border-[#06392f]/25 bg-white p-3 text-[#06392f] outline-none focus:border-[#06392f]"
                required
              />
            </div>

            <div>
              <label htmlFor="company_name" className="mb-1 block font-semibold text-[#06392f]">Company or studio name (optional)</label>
              <input
                id="company_name"
                name="company_name"
                type="text"
                value={formData.company_name}
                onChange={handleChange}
                className="w-full rounded-lg border border-[#06392f]/25 bg-white p-3 text-[#06392f] outline-none focus:border-[#06392f]"
              />
            </div>

            <div>
              <label htmlFor="state" className="mb-1 block font-semibold text-[#06392f]">State</label>
              <select
                id="state"
                name="state"
                value={formData.state}
                onChange={handleChange}
                className="w-full rounded-lg border border-[#06392f]/25 bg-white p-3 text-[#06392f] outline-none focus:border-[#06392f]"
                required
              >
                <option value="">Select a state or union territory</option>
                {INDIAN_STATES.map((state) => (
                  <option key={state} value={state}>{state}</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="city" className="mb-1 block font-semibold text-[#06392f]">City</label>
              <input
                id="city"
                name="city"
                type="text"
                value={formData.city}
                onChange={handleChange}
                className="w-full rounded-lg border border-[#06392f]/25 bg-white p-3 text-[#06392f] outline-none focus:border-[#06392f]"
                required
              />
            </div>

            {role === 'designer' && (
              <>
                <div>
                  <label htmlFor="bio" className="mb-1 block font-semibold text-[#06392f]">About you / studio</label>
                  <textarea id="bio" name="bio" rows="4" value={formData.bio} onChange={handleChange} placeholder="For example: Interior designer specialising in practical 2 BHK and 3 BHK homes, modular kitchens and wardrobes." className="w-full rounded-lg border border-[#06392f]/25 bg-white p-3 text-[#06392f] outline-none focus:border-[#06392f]" required />
                </div>
                <div className="grid gap-5 sm:grid-cols-2">
                  <div>
                    <label htmlFor="experience_years" className="mb-1 block font-semibold text-[#06392f]">Experience (years)</label>
                    <input id="experience_years" name="experience_years" type="number" min="0" max="60" value={formData.experience_years} onChange={handleChange} className="w-full rounded-lg border border-[#06392f]/25 bg-white p-3 text-[#06392f] outline-none focus:border-[#06392f]" required />
                  </div>
                  <div>
                    <label htmlFor="service_areas" className="mb-1 block font-semibold text-[#06392f]">Service areas</label>
                    <input id="service_areas" name="service_areas" type="text" value={formData.service_areas} onChange={handleChange} placeholder="For example: Pune, Nashik and nearby towns" className="w-full rounded-lg border border-[#06392f]/25 bg-white p-3 text-[#06392f] outline-none focus:border-[#06392f]" required />
                  </div>
                </div>
                <div>
                  <label htmlFor="specialisations" className="mb-1 block font-semibold text-[#06392f]">Specialisations</label>
                  <input id="specialisations" name="specialisations" type="text" value={formData.specialisations} onChange={handleChange} placeholder="Modular kitchen, wardrobes, full-home interiors" className="w-full rounded-lg border border-[#06392f]/25 bg-white p-3 text-[#06392f] outline-none focus:border-[#06392f]" required />
                </div>
                <div>
                  <label htmlFor="portfolio_url" className="mb-1 block font-semibold text-[#06392f]">Portfolio link</label>
                  <input id="portfolio_url" name="portfolio_url" type="url" value={formData.portfolio_url} onChange={handleChange} placeholder="https://..." className="w-full rounded-lg border border-[#06392f]/25 bg-white p-3 text-[#06392f] outline-none focus:border-[#06392f]" />
                </div>
                <div>
                  <label htmlFor="instagram_url" className="mb-1 block font-semibold text-[#06392f]">Instagram link</label>
                  <input id="instagram_url" name="instagram_url" type="url" value={formData.instagram_url} onChange={handleChange} placeholder="https://instagram.com/yourstudio" className="w-full rounded-lg border border-[#06392f]/25 bg-white p-3 text-[#06392f] outline-none focus:border-[#06392f]" />
                  <p className="mt-1 text-sm text-gray-600">Add at least one portfolio or Instagram link for review.</p>
                </div>
              </>
            )}

            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-lg bg-[#06392f] py-3 font-bold text-white transition hover:bg-[#0b4f40] disabled:opacity-50"
            >
              {saving ? 'Saving…' : role === 'designer' ? 'Save and submit for verification' : 'Save profile'}
            </button>
          </form>
        </div>
      </main>
    </div>
  )
}