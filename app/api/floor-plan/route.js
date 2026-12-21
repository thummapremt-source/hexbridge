import { NextResponse } from 'next/server'
import { rateLimit, supabaseAnonKey, supabaseUrl } from '../../../lib/server/auth'
import { createFloorPlanSignedUrl } from '../../../lib/server/floorPlanUpload'

export const maxDuration = 30

// Returns a 5-minute signed URL. Every lookup and the signing itself run as
// the signed-in user, so Supabase RLS decides who may open the file.
export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}))
    const result = await createFloorPlanSignedUrl({
      token: (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, ''),
      projectId: typeof body.projectId === 'string' ? body.projectId : '',
      config: { supabaseUrl, anonKey: supabaseAnonKey },
      rateLimit: (userId) => rateLimit(`floor-plan:${userId}`, { limit: 30, windowMs: 60_000 }),
    })
    return NextResponse.json(result.body, { status: result.status })
  } catch (error) {
    console.error('[floor-plan]', JSON.stringify({
      stage: 'unexpected', code: 'unexpected_error', status: 500,
      name: String(error?.name || 'Error').slice(0, 40),
    }))
    return NextResponse.json({ error: 'Floor plan could not be opened.', code: 'unexpected_error' }, { status: 500 })
  }
}
