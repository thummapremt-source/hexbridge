// Server-only helpers. Never import this file from a client component.
export const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/$/, '')
export const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim()
export const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()

export function serviceHeaders(extra = {}) {
  const headers = { apikey: serviceRoleKey, ...extra }
  // Legacy service-role JWTs are sent as apikey + Bearer. New sb_secret_
  // keys must be sent only as apikey.
  if (serviceRoleKey && !serviceRoleKey.startsWith('sb_secret_')) {
    headers.Authorization = `Bearer ${serviceRoleKey}`
  }
  return headers
}

export async function getAuthenticatedUser(request) {
  const token = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '')
  if (!token || !supabaseUrl || !supabaseAnonKey) return null
  const response = await fetch(`${supabaseUrl}/auth/v1/user`, {
    headers: { apikey: supabaseAnonKey, Authorization: `Bearer ${token}` },
    cache: 'no-store',
  })
  if (!response.ok) return null
  const user = await response.json().catch(() => null)
  return user?.id ? { ...user, accessToken: token } : null
}

export function isAdminUser(user) {
  return user?.app_metadata?.role === 'admin'
}

export async function getProfile(userId, select = 'id,role,created_at,verification_status') {
  if (!supabaseUrl || !serviceRoleKey) return null
  const response = await fetch(
    `${supabaseUrl}/rest/v1/profiles?id=eq.${encodeURIComponent(userId)}&select=${encodeURIComponent(select)}`,
    { headers: serviceHeaders(), cache: 'no-store' }
  )
  if (!response.ok) return null
  const rows = await response.json().catch(() => [])
  return Array.isArray(rows) ? rows[0] || null : null
}

export async function serviceRest(path, options = {}) {
  if (!supabaseUrl || !serviceRoleKey) return null
  return fetch(`${supabaseUrl}/rest/v1/${path}`, {
    ...options,
    headers: serviceHeaders(options.headers || {}),
    cache: 'no-store',
  })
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
