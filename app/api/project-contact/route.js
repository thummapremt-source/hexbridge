import { NextResponse } from 'next/server'
import { rateLimit, supabaseAnonKey, supabaseUrl } from '../../../lib/server/auth'
import { getProjectContact } from '../../../lib/server/projectContact'

// Homeowner phone is revealed only to the designer whose bid was accepted
// for that exact project. It is enforced in the database function called
// as the signed-in designer (see lib/server/projectContact.js); no
// service-role key is used. It is never selected in browse/bid.
export const maxDuration = 20

function bearer(request) {
  return (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '')
}

export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}))
    const result = await getProjectContact({
      token: bearer(request),
      projectId: body?.projectId,
      config: { supabaseUrl, anonKey: supabaseAnonKey },
      rateLimit: (userId) => rateLimit(`project-contact:${userId}`, { limit: 30, windowMs: 60_000 }),
    })
    return NextResponse.json(result.body, {
      status: result.status,
      headers: { 'Cache-Control': 'no-store' },
    })
  } catch (error) {
    console.error('[project-contact]', JSON.stringify({
      stage: 'unexpected', code: 'unexpected_error', status: 500,
      name: String(error?.name || 'Error').slice(0, 40),
    }))
    return NextResponse.json(
      { error: 'Contact is not available.', code: 'unexpected_error' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    )
  }
}
