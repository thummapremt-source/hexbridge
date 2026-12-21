import { NextResponse } from 'next/server'
import {
  getAuthenticatedUser,
  getProfile,
  isAdminUser,
  rateLimit,
  serviceHeaders,
  serviceRest,
  supabaseUrl,
} from '../../../lib/server/auth'

function floorPlanPath(value) {
  if (!value || typeof value !== 'string') return null
  const marker = '/floor-plans/'
  const index = value.indexOf(marker)
  const raw = index >= 0 ? value.slice(index + marker.length) : value
  let decoded
  try {
    decoded = decodeURIComponent(raw.split('?')[0])
  } catch {
    return null
  }
  if (!decoded || decoded.includes('..') || decoded.startsWith('/') || decoded.includes('\\')) return null
  return decoded
}

export async function POST(request) {
  try {
    const user = await getAuthenticatedUser(request)
    if (!user) return NextResponse.json({ error: 'Please sign in.' }, { status: 401 })
    if (!rateLimit(`floor-plan:${user.id}`, { limit: 30, windowMs: 60_000 })) {
      return NextResponse.json({ error: 'Too many requests. Please wait a minute.' }, { status: 429 })
    }
    const body = await request.json().catch(() => ({}))
    const projectId = typeof body.projectId === 'string' ? body.projectId : ''
    if (!/^[0-9a-f-]{36}$/i.test(projectId)) {
      return NextResponse.json({ error: 'Project not found.' }, { status: 404 })
    }

    const projectResponse = await serviceRest(
      `projects?id=eq.${encodeURIComponent(projectId)}&select=id,homeowner_id,status,floor_plan_url`
    )
    if (!projectResponse?.ok) {
      return NextResponse.json({ error: 'Floor plan is not available.' }, { status: 503 })
    }
    const projects = await projectResponse.json().catch(() => [])
    const project = Array.isArray(projects) ? projects[0] : null
    const path = floorPlanPath(project?.floor_plan_url)
    if (!project || !path) return NextResponse.json({ error: 'Floor plan not found.' }, { status: 404 })

    let allowed = isAdminUser(user) || project.homeowner_id === user.id
    if (!allowed) {
      const profile = await getProfile(user.id)
      if (profile?.role === 'designer') {
        if (project.status === 'open' && profile.verification_status === 'verified') {
          allowed = true
        } else {
          const bidResponse = await serviceRest(
            `bids?project_id=eq.${encodeURIComponent(projectId)}&designer_id=eq.${encodeURIComponent(user.id)}&status=eq.accepted&select=id`
          )
          const bids = bidResponse?.ok ? await bidResponse.json().catch(() => []) : []
          allowed = Array.isArray(bids) && bids.length > 0
        }
      }
    }
    if (!allowed) return NextResponse.json({ error: 'Floor plan access denied.' }, { status: 403 })

    const encodedPath = path.split('/').map(encodeURIComponent).join('/')
    const signResponse = await fetch(
      `${supabaseUrl}/storage/v1/object/sign/floor-plans/${encodedPath}`,
      {
        method: 'POST',
        headers: serviceHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ expiresIn: 300 }),
        cache: 'no-store',
      }
    )
    const signData = await signResponse.json().catch(() => ({}))
    if (!signResponse.ok || !signData.signedURL) {
      return NextResponse.json({ error: 'Floor plan could not be opened.' }, { status: 502 })
    }
    const signedUrl = signData.signedURL.startsWith('http')
      ? signData.signedURL
      : `${supabaseUrl}/storage/v1${signData.signedURL}`
    return NextResponse.json({ signedUrl, expiresInSeconds: 300 })
  } catch (error) {
    console.error('Floor plan sign error:', error)
    return NextResponse.json({ error: 'Floor plan could not be opened.' }, { status: 500 })
  }
}
