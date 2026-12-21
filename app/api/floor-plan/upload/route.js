import { NextResponse } from 'next/server'
import {
  rateLimit,
  serviceRoleKey,
  supabaseAnonKey,
  supabaseUrl,
} from '../../../../lib/server/auth'
import { processFloorPlanUpload } from '../../../../lib/server/floorPlanUpload'

export async function POST(request) {
  try {
    const token = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '')
    const form = await request.formData().catch(() => null)
    const result = await processFloorPlanUpload({
      token,
      file: form?.get('file'),
      config: { supabaseUrl, anonKey: supabaseAnonKey, serviceKey: serviceRoleKey },
      rateLimit: (userId) => rateLimit(`floor-plan-upload:${userId}`, { limit: 10, windowMs: 60 * 60_000 }),
    })
    return NextResponse.json(result.body, { status: result.status })
  } catch (error) {
    // Message only: never log the error object, which could carry request data.
    console.error('[floor-plan-upload]', JSON.stringify({
      stage: 'unexpected', code: 'storage_failed', status: 500,
      name: String(error?.name || 'Error').slice(0, 40),
    }))
    return NextResponse.json(
      { error: 'Floor plan upload failed. Please try again.', code: 'unexpected_error' },
      { status: 500 },
    )
  }
}
