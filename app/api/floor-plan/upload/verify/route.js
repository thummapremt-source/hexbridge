import { NextResponse } from 'next/server'
import { supabaseAnonKey, supabaseUrl } from '../../../../../lib/server/auth'
import { verifyDirectUpload } from '../../../../../lib/server/floorPlanUpload'

export const maxDuration = 30

export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}))
    const result = await verifyDirectUpload({
      token: (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, ''),
      path: body.path,
      config: { supabaseUrl, anonKey: supabaseAnonKey },
    })
    return NextResponse.json(result.body, { status: result.status })
  } catch (error) {
    console.error('[floor-plan]', JSON.stringify({
      stage: 'unexpected', code: 'unexpected_error', status: 500,
      name: String(error?.name || 'Error').slice(0, 40),
    }))
    return NextResponse.json(
      { error: 'We could not confirm the uploaded floor plan. Please upload it again.', code: 'unexpected_error' },
      { status: 500 },
    )
  }
}
