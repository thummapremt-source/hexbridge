import { supabase } from './supabaseClient'

// Floor plans are private. The browser never receives a permanent public
// URL: it asks the server for a short-lived signed URL for one project.
export async function openFloorPlan(projectId) {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session?.access_token) throw new Error('Please sign in again.')
  const response = await fetch('/api/floor-plan', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${session.access_token}`,
    },
    body: JSON.stringify({ projectId }),
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok || !data.signedUrl) {
    throw new Error(data.error || 'Floor plan could not be opened.')
  }
  window.open(data.signedUrl, '_blank', 'noopener,noreferrer')
}
