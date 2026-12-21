// Server-only helpers. Never import this file from a client component.
export const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/$/, '')
export const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim()
export const AUTH_TIMEOUT_MS = 10_000

// No server route uses the Supabase service key. Every database call runs
// as the signed-in user (row-level security applies) or, for the Razorpay
// webhook, as anon with a signed grant voucher. Do not add a service-key
// helper back here; scripts/check-razorpay.mjs fails if one appears in
// app/ or lib/.

export async function getAuthenticatedUser(request) {
  const token = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '')
  if (!token || !supabaseUrl || !supabaseAnonKey) return null
  try {
    const response = await fetch(`${supabaseUrl}/auth/v1/user`, {
      headers: { apikey: supabaseAnonKey, Authorization: `Bearer ${token}` },
      cache: 'no-store',
      signal: AbortSignal.timeout(AUTH_TIMEOUT_MS),
    })
    if (!response.ok) return null
    const user = await response.json().catch(() => null)
    return user?.id ? { ...user, accessToken: token } : null
  } catch {
    return null
  }
}

export function isAdminUser(user) {
  return user?.app_metadata?.role === 'admin'
}

// Reads the signed-in user's own profile with their own token. Row-level
// security ("Profiles: own or admin select") allows exactly this row.
export async function getOwnProfile(user, select = 'id,role,created_at') {
  if (!user?.id || !user.accessToken || !supabaseUrl || !supabaseAnonKey) return null
  try {
    const response = await fetch(
      `${supabaseUrl}/rest/v1/profiles?id=eq.${encodeURIComponent(user.id)}&select=${encodeURIComponent(select)}`,
      {
        headers: { apikey: supabaseAnonKey, Authorization: `Bearer ${user.accessToken}` },
        cache: 'no-store',
        signal: AbortSignal.timeout(AUTH_TIMEOUT_MS),
      }
    )
    if (!response.ok) return null
    const rows = await response.json().catch(() => [])
    return Array.isArray(rows) ? rows[0] || null : null
  } catch {
    return null
  }
}

// Best-effort in-memory limiter for a single server instance. This is a
// first line of defence for paid AI/payment endpoints; durable limits
// belong in Supabase/edge config before large-scale outreach.
const buckets = new Map()
export function rateLimit(key, { limit = 20, windowMs = 60_000 } = {}) {
  const now = Date.now()
  const bucket = (buckets.get(key) || []).filter((time) => now - time < windowMs)
  if (bucket.length >= limit) {
    buckets.set(key, bucket)
    return false
  }
  bucket.push(now)
  buckets.set(key, bucket)
  if (buckets.size > 5000) {
    for (const [bucketKey, times] of buckets) {
      if (!times.some((time) => now - time < windowMs)) buckets.delete(bucketKey)
    }
  }
  return true
}

export function clientIp(request) {
  return (
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    request.headers.get('x-real-ip') ||
    'unknown'
  )
}
