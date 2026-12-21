import { NextResponse } from 'next/server'
import {
  getAuthenticatedUser,
  rateLimit,
  serviceRest,
} from '../../../lib/server/auth'

// Homeowner phone is revealed server-side only to the designer whose bid
// was accepted for that exact project. It is never selected in browse/bid.
export async function POST(request) {
  try {
    const user = await getAuthenticatedUser(request)
    if (!user) return NextResponse.json({ error: 'Please sign in.' }, { status: 401 })
    if (!rateLimit(`project-contact:${user.id}`, { limit: 30, windowMs: 60_000 })) {
      return NextResponse.json({ error: 'Too many requests. Please wait a minute.' }, { status: 429 })
    }
    const body = await request.json().catch(() => ({}))
    const projectId = typeof body.projectId === 'string' ? body.projectId : ''
    if (!/^[0-9a-f-]{36}$/i.test(projectId)) {
      return NextResponse.json({ error: 'Contact is not available.' }, { status: 404 })
    }
    const bidResponse = await serviceRest(
      `bids?project_id=eq.${encodeURIComponent(projectId)}&designer_id=eq.${encodeURIComponent(user.id)}&status=eq.accepted&select=id,projects!inner(homeowner_id)`
    )
    const bids = bidResponse?.ok ? await bidResponse.json().catch(() => []) : []
    const homeownerId = Array.isArray(bids) ? bids[0]?.projects?.homeowner_id : null
    if (!homeownerId) {
      return NextResponse.json({ error: 'Contact unlocks after the homeowner accepts your bid.' }, { status: 403 })
    }
    const profileResponse = await serviceRest(
      `profiles?id=eq.${encodeURIComponent(homeownerId)}&select=full_name,phone`
    )
    const profiles = profileResponse?.ok ? await profileResponse.json().catch(() => []) : []
    const homeowner = Array.isArray(profiles) ? profiles[0] : null
    if (!homeowner) return NextResponse.json({ error: 'Contact is not available.' }, { status: 404 })
    return NextResponse.json({ fullName: homeowner.full_name, phone: homeowner.phone })
  } catch (error) {
    console.error('Project contact error:', error)
    return NextResponse.json({ error: 'Contact is not available.' }, { status: 500 })
  }
}
