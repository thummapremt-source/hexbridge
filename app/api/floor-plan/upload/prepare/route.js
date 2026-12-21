import { NextResponse } from 'next/server'
import { rateLimit, supabaseAnonKey, supabaseUrl } from '../../../../../lib/server/auth'
import { prepareDirectUpload } from '../../../../../lib/server/floorPlanUpload'

export const maxDuration = 30

export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}))
    const result = await prepareDirectUpload({
      token: (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, ''),
      declaredType: typeof body.type === 'string' ? body.type : '',
      size: Number(body.size),
      config: { supabaseUrl, anonKey: supabaseAnonKey },
      // Same budget as the server upload: one prepare per upload attempt.
      rateLimit: (userId) => rateLimit(`floor-plan-upload:${userId}`, { limit: 10, windowMs: 60 * 60_000 }),
    })
    return NextResponse.json(result.body, { status: result.status })
  } catch (error) {
    console.error('[floor-plan]', JSON.stringify({
      stage: 'unexpected', code: 'unexpected_error', status: 500,
      name: String(error?.name || 'Error').slice(0, 40),
    }))
    return NextResponse.json(
      { error: 'Floor plan upload failed. Please try again.', code: 'unexpected_error' },
      { status: 500 },
    )
  }
}
