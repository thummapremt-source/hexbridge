'use client'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '../../lib/supabaseClient'
import Sidebar from '../../components/Sidebar'

export default function Dashboard() {
  const [loading, setLoading] = useState(true)
  const [profile, setProfile] = useState(null)
  const [error, setError] = useState('')
  const router = useRouter()

  useEffect(() => {
    async function loadData() {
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

        let { data: profile } = await supabase
          .from('profiles')
          .select('full_name, role')
          .eq('id', user.id)
          .maybeSingle()

        if (!profile) {
          const fallbackName = user.user_metadata?.full_name || user.email?.split('@')[0] || 'New User'
          const fallbackRole = user.user_metadata?.role === 'designer' ? 'designer' : 'homeowner'

          const { data: insertedProfile, error: insertError } = await supabase
            .from('profiles')
            .upsert({
              id: user.id,
              full_name: fallbackName,
              phone: user.phone || '',
              role: fallbackRole,
            }, { onConflict: 'id' })
            .select('full_name, role')
            .single()

          if (insertError) {
            console.error('Profile bootstrap failed:', insertError)
            setError('We could not finish setting up your profile. Please sign out, sign in again and retry.')
            setProfile(null)
            return
          }

          profile = insertedProfile
        }

        setProfile(profile)
      } catch (error) {
        console.error('Error:', error)
      } finally {
        setLoading(false)
      }
    }
    loadData()
  }, [router])

  if (loading) {
    return <div className="text-center text-white text-xl mt-20">Loading…</div>
  }

  if (!profile) {
    return (
      <div className="min-h-screen bg-gray-100 p-6 flex items-center justify-center">
        <div className="bg-[#e6efea] rounded-2xl shadow-xl p-8 max-w-lg text-center">
          <h2 className="text-2xl font-bold text-[#06392f]">Profile setup needed</h2>
          <p className="mt-3 text-gray-600">{error || 'We could not find a profile for this account.'}</p>
          <button
            onClick={() => router.push('/login')}
            className="mt-5 bg-[#06392f] text-white px-6 py-2 rounded-lg font-bold hover:bg-[#0b4f40] transition"
          >
            Go to sign in
          </button>
        </div>
      </div>
    )
  }

  const handleLogout = async () => {
    await supabase.auth.signOut()
    router.push('/login')
  }

  return (
    <div className="flex min-h-screen bg-gray-100">
      <Sidebar initialRole={null} />

      <main className="flex-1 p-6 lg:ml-64">
        <div className="max-w-4xl mx-auto">
          <div className="bg-[#e6efea] rounded-2xl shadow-xl p-8">
            <h1 className="text-3xl font-bold text-[#06392f]">
              Welcome, {profile.full_name}!
            </h1>
            <p className="text-gray-600 mt-2">
              You are signed in as {profile.role === 'admin' ? 'an' : 'a'} <strong>{profile.role === 'designer' ? 'designer / contractor' : profile.role}</strong>.
            </p>

            <div className="mt-6 border-t pt-6">
              {profile.role === 'homeowner' ? (
                <div>
                  <h2 className="text-xl font-semibold">🏠 Post a new project</h2>
                  <p className="text-gray-600 mt-1">
                    Describe your interior requirements and receive bids from interior designers.
                  </p>
                  <div className="mt-4 flex flex-wrap gap-3">
                    <button
                      onClick={() => router.push('/dashboard/post-project')}
                      className="bg-[#06392f] text-white px-6 py-2 rounded-lg font-bold hover:bg-[#0b4f40] transition"
                    >
                      + Post a project
                    </button>
                  </div>
                </div>
              ) : (
                <div>
                  <h2 className="text-xl font-semibold">🛠️ Browse available projects</h2>
                  <p className="text-gray-600 mt-1">
                    Find projects that match your expertise and place a bid.
                  </p>
                  <div className="mt-4 flex flex-wrap gap-3">
                    <button
                      onClick={() => router.push('/dashboard/browse')}
                      className="bg-[#06392f] text-white px-6 py-2 rounded-lg font-bold hover:bg-[#0b4f40] transition"
                    >
                      View projects
                    </button>
                  </div>
                </div>
              )}
            </div>

            <button
              onClick={handleLogout}
              className="mt-8 text-red-500 hover:underline"
            >
              Sign out
            </button>
          </div>
        </div>
      </main>
    </div>
  )
}