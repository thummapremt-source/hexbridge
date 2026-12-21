import { NextResponse } from 'next/server'
import { rateLimit, supabaseAnonKey, supabaseUrl } from '../../../../lib/server/auth'
import { processFloorPlanUpload } from '../../../../lib/server/floorPlanUpload'

// Upstream calls have their own shorter time limits (see TIMEOUTS_MS).
export const maxDuration = 30

function bearer(request) {
  return (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '')
}

export async function POST(request) {
  try {
    const form = await request.formData().catch(() => null)
    const result = await processFloorPlanUpload({
      token: bearer(request),
      file: form?.get('file'),
      config: { supabaseUrl, anonKey: supabaseAnonKey },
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
