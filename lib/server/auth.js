// Server-only helpers. Never import this file from a client component.
export const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/$/, '')
export const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim()
export const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()

// Says what kind of Supabase key a value is, without ever returning or
// logging the key itself. For legacy JWT keys only the public "role" claim
// is read. Used to spot the common mistake of putting the anon or
// publishable key into SUPABASE_SERVICE_ROLE_KEY.
export function classifyKey(key) {
  if (!key) return { kind: 'missing', ok: false }
  if (key.startsWith('sb_secret_')) return { kind: 'sb_secret', ok: true }
  if (key.startsWith('sb_publishable_')) return { kind: 'sb_publishable', ok: false }
  const parts = key.split('.')
  if (parts.length === 3) {
    try {
      const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'))
      return {
        kind: 'legacy_jwt',
        role: typeof payload.role === 'string' ? payload.role : 'unknown',
        ok: payload.role === 'service_role',
      }
    } catch {
      return { kind: 'unrecognised', ok: false }
    }
  }
  return { kind: 'unrecognised', ok: false }
}

export function serviceHeaders(extra = {}, key = serviceRoleKey) {
  const headers = { apikey: key, ...extra }
  // Legacy service-role JWTs are sent as apikey + Bearer. New sb_secret_
  // keys must be sent only as apikey.
  if (key && !key.startsWith('sb_secret_')) {
    headers.Authorization = `Bearer ${key}`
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
