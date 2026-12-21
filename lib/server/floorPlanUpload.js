// Floor-plan upload logic, kept free of Next.js imports so it can be tested
// with a mocked fetch. The route handler is a thin wrapper around this.
// Nothing here logs tokens, keys or file contents: only stage names, HTTP
// status codes and short error codes.
import { classifyKey, serviceHeaders } from './auth.js'

export const MAX_BYTES = 10 * 1024 * 1024

export function detectType(bytes) {
  if (bytes.length >= 5 && bytes.subarray(0, 5).toString('ascii') === '%PDF-') {
    return { mime: 'application/pdf', extension: 'pdf' }
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47
  ) return { mime: 'image/png', extension: 'png' }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { mime: 'image/jpeg', extension: 'jpg' }
  }
  if (
    bytes.length >= 12 &&
    bytes.subarray(0, 4).toString('ascii') === 'RIFF' &&
    bytes.subarray(8, 12).toString('ascii') === 'WEBP'
  ) return { mime: 'image/webp', extension: 'webp' }
  return null
}

// Customer-facing messages. The client appends "Reference: <code>" so the
// team can tell exactly which step failed without browser DevTools.
const MESSAGES = {
  server_not_configured: 'Floor plan upload is temporarily unavailable. Please try again later.',
  service_key_wrong_role: 'Floor plan upload is temporarily unavailable. Please try again later.',
  session_invalid: 'Your session has expired. Please sign in again and retry.',
  auth_unreachable: 'We could not verify your sign-in right now. Please try again.',
  profile_lookup_failed: 'We could not check your account right now. Please try again.',
  profile_not_authorised: 'We could not check your account right now. Please try again.',
  profile_unreachable: 'We could not check your account right now. Please try again.',
  profile_not_found: 'We could not find your HexBridge profile. Please sign out, sign in again and retry.',
  not_homeowner: 'Only homeowner accounts can upload a floor plan.',
  rate_limited: 'Too many uploads. Please try again later.',
  no_file: 'Please choose a floor plan file.',
  file_too_large: 'The floor plan must be 10 MB or smaller.',
  unsupported_file_type: 'Please upload the floor plan as a PDF, PNG, JPG or WebP file.',
  storage_bucket_missing: 'Floor plan storage is not ready yet. Please try again later.',
  storage_not_authorised: 'Floor plan storage could not accept the upload. Please try again later.',
  storage_unreachable: 'We could not reach floor plan storage. Please try again.',
  storage_failed: 'Floor plan upload failed. Please try again.',
}

export function userMessage(code) {
  return MESSAGES[code] || MESSAGES.storage_failed
}

function fail(log, stage, code, status, extra = {}) {
  // Safe fields only: stage, our own code, an HTTP status.
  log.error('[floor-plan-upload]', JSON.stringify({ stage, code, status, ...extra }))
  return { status, body: { error: userMessage(code), code } }
}

async function readSafeDetail(response) {
  try {
    const data = await response.json()
    const text = String(data?.message || data?.error || '').slice(0, 120)
    return { upstreamStatus: data?.statusCode ?? null, upstreamMessage: text }
  } catch {
    return {}
  }
}

export async function processFloorPlanUpload({
  token,
  file,
  config,
  rateLimit = () => true,
  fetchImpl = fetch,
  log = console,
  newId = () => globalThis.crypto.randomUUID(),
}) {
  const { supabaseUrl, anonKey, serviceKey } = config

  // Stage: configuration (names and key kind only, never values).
  const missing = [
    !supabaseUrl && 'NEXT_PUBLIC_SUPABASE_URL',
    !anonKey && 'NEXT_PUBLIC_SUPABASE_ANON_KEY',
    !serviceKey && 'SUPABASE_SERVICE_ROLE_KEY',
  ].filter(Boolean)
  if (missing.length > 0) {
    return fail(log, 'config', 'server_not_configured', 503, { missing })
  }
  // Block only keys that are certainly wrong (anon/publishable). An
  // unrecognised format is logged and allowed, so a valid key in a newer
  // format is never refused by this check.
  const keyInfo = classifyKey(serviceKey)
  if (keyInfo.kind === 'unrecognised') {
    log.error('[floor-plan-upload]', JSON.stringify({ stage: 'config', note: 'service_key_format_unrecognised' }))
  }
  if (keyInfo.kind === 'sb_publishable' || (keyInfo.kind === 'legacy_jwt' && !keyInfo.ok)) {
    return fail(log, 'config', 'service_key_wrong_role', 503, {
      serviceKeyKind: keyInfo.kind,
      serviceKeyRole: keyInfo.role,
    })
  }

  // Stage: sign-in check.
  let user
  try {
    const response = await fetchImpl(`${supabaseUrl}/auth/v1/user`, {
      headers: { apikey: anonKey, Authorization: `Bearer ${token || ''}` },
      cache: 'no-store',
    })
    if (!response.ok) return fail(log, 'auth', 'session_invalid', 401, { upstream: response.status })
    user = await response.json().catch(() => null)
  } catch {
    return fail(log, 'auth', 'auth_unreachable', 503)
  }
  if (!user?.id) return fail(log, 'auth', 'session_invalid', 401)

  if (!rateLimit(user.id)) return fail(log, 'rate', 'rate_limited', 429)

  // Stage: profile / role.
  let profile
  try {
    const response = await fetchImpl(
      `${supabaseUrl}/rest/v1/profiles?id=eq.${encodeURIComponent(user.id)}&select=${encodeURIComponent('id,role')}`,
      { headers: serviceHeaders({}, serviceKey), cache: 'no-store' },
    )
    if (!response.ok) {
      const code = response.status === 401 || response.status === 403
        ? 'profile_not_authorised'
        : 'profile_lookup_failed'
      return fail(log, 'profile', code, 503, { upstream: response.status, ...(await readSafeDetail(response)) })
    }
    const rows = await response.json().catch(() => [])
    profile = Array.isArray(rows) ? rows[0] || null : null
  } catch {
    return fail(log, 'profile', 'profile_unreachable', 503)
  }
  if (!profile) return fail(log, 'profile', 'profile_not_found', 403)
  if (profile.role !== 'homeowner') {
    return fail(log, 'profile', 'not_homeowner', 403, { role: String(profile.role).slice(0, 20) })
  }

  // Stage: file checks.
  if (!file || typeof file.arrayBuffer !== 'function') return fail(log, 'file', 'no_file', 400)
  if (file.size <= 0 || file.size > MAX_BYTES) {
    return fail(log, 'file', 'file_too_large', 413, { size: file.size })
  }
  const bytes = Buffer.from(await file.arrayBuffer())
  const detected = detectType(bytes)
  // SVG is rejected on purpose (it can carry script). Magic bytes decide;
  // the file name and browser-supplied MIME type are not trusted.
  if (!detected) return fail(log, 'file', 'unsupported_file_type', 400)

  // Stage: storage upload to the private floor-plans bucket.
  const path = `${user.id}/${newId()}.${detected.extension}`
  const url = `${supabaseUrl}/storage/v1/object/floor-plans/${path.split('/').map(encodeURIComponent).join('/')}`
  try {
    const response = await fetchImpl(url, {
      method: 'POST',
      headers: serviceHeaders({ 'Content-Type': detected.mime, 'x-upsert': 'false' }, serviceKey),
      body: bytes,
      cache: 'no-store',
    })
    if (!response.ok) {
      const detail = await readSafeDetail(response)
      const bucketMissing = response.status === 404 || /bucket not found/i.test(detail.upstreamMessage || '')
      let code = 'storage_failed'
      if (bucketMissing) code = 'storage_bucket_missing'
      else if (response.status === 401 || response.status === 403) code = 'storage_not_authorised'
      else if (response.status === 413) code = 'file_too_large'
      return fail(log, 'storage', code, code === 'file_too_large' ? 413 : (bucketMissing ? 503 : 502), {
        upstream: response.status,
        ...detail,
      })
    }
  } catch {
    return fail(log, 'storage', 'storage_unreachable', 502)
  }

  // The private storage path is stored in the legacy floor_plan_url column.
  return { status: 200, body: { path } }
}
