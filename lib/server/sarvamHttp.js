// Thin Next.js adapter for the /api/sarvam/* routes. SERVER ONLY.
import { NextResponse } from 'next/server'
import { rateLimit, supabaseAnonKey, supabaseUrl } from './auth'
import { sarvamMessage } from './sarvam'

export function bearer(request) {
  return (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '')
}

export function sarvamDeps(name) {
  return {
    config: { supabaseUrl, anonKey: supabaseAnonKey },
    rateLimit: (userId) => rateLimit(`sarvam-${name}:${userId}`, { limit: 30, windowMs: 60_000 }),
  }
}

export function send(result) {
  return NextResponse.json(result.body, { status: result.status, headers: result.headers })
}

export function unexpected(name, error) {
  console.error('[sarvam]', JSON.stringify({
    stage: 'unexpected', route: name, code: 'unexpected_error', status: 500,
    name: String(error?.name || 'Error').slice(0, 40),
  }))
  return NextResponse.json(
    { error: sarvamMessage('unexpected_error'), code: 'unexpected_error' },
    { status: 500, headers: { 'Cache-Control': 'no-store' } },
  )
}
