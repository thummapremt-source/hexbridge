// Floor-plan upload, direct-upload verification and signed reads.
//
// Every Supabase call here is made AS THE SIGNED-IN USER (anon key + the
// user's own access token), so row-level security decides what is allowed:
//   - profiles: a user can read only their own row
//   - storage floor-plans: "Floor plans: owner upload" (homeowner, own
//     folder), "Floor plans: scoped select" (owner, admin, verified designer
//     on an open project, designer with an accepted bid), "Floor plans:
//     owner delete" (owner or admin)
// No service-role key is used. Nothing here logs tokens, keys or file
// contents: only stage names, our own codes and HTTP status codes.
//
// Kept free of Next.js imports so it can be tested with a mocked fetch.

export const MAX_BYTES = 10 * 1024 * 1024
// Vercel rejects function request bodies over ~4.5 MB before our code runs,
// so files above this go straight to Supabase Storage (direct upload) and
// are checked afterwards by verifyDirectUpload.
export const SERVER_UPLOAD_MAX_BYTES = 4 * 1024 * 1024

// Per-call time limits so a slow upstream never leaves the page hanging.
export const TIMEOUTS_MS = { auth: 6000, profile: 6000, storage: 15000, read: 8000 }

const TYPES = {
  'application/pdf': 'pdf',
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
}

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'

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
  session_invalid: 'Your session has expired. Please sign in again and retry.',
  auth_unreachable: 'We could not verify your sign-in right now. Please try again.',
  auth_timeout: 'Signing in took too long to confirm. Please try again.',
  profile_lookup_failed: 'We could not check your account right now. Please try again.',
  profile_not_authorised: 'We could not check your account right now. Please sign out, sign in again and retry.',
  profile_unreachable: 'We could not check your account right now. Please try again.',
  profile_timeout: 'Checking your account took too long. Please try again.',
  profile_not_found: 'We could not find your HexBridge profile. Please sign out, sign in again and retry.',
  not_homeowner: 'Only homeowner accounts can upload a floor plan.',
  rate_limited: 'Too many uploads. Please try again later.',
  no_file: 'Please choose a floor plan file.',
  file_too_large: 'The floor plan must be 10 MB or smaller.',
  unsupported_file_type: 'Please upload the floor plan as a PDF, PNG, JPG or WebP file.',
  use_direct_upload: 'This floor plan is large, so it will be uploaded directly. Please try again.',
  storage_bucket_missing: 'Floor plan storage is not ready yet. Please try again later.',
  storage_not_authorised: 'Floor plan storage could not accept the upload. Please sign out, sign in again and retry.',
  storage_unreachable: 'We could not reach floor plan storage. Please try again.',
  storage_timeout: 'The floor plan upload took too long. Please try again on a stronger connection.',
  storage_failed: 'Floor plan upload failed. Please try again.',
  invalid_path: 'This floor plan upload could not be confirmed. Please upload the file again.',
  uploaded_file_missing: 'We could not find the uploaded floor plan. Please upload it again.',
  uploaded_file_invalid: 'This file is not a valid PDF, PNG, JPG or WebP floor plan. Please upload it again.',
  verify_failed: 'We could not confirm the uploaded floor plan. Please upload it again.',
  project_not_found: 'Floor plan not found.',
  floor_plan_not_found: 'Floor plan not found.',
  access_denied: 'You do not have access to this floor plan.',
  sign_failed: 'We could not open the floor plan. Please try again.',
}

export function userMessage(code) {
  return MESSAGES[code] || MESSAGES.storage_failed
}

function fail(log, stage, code, status, extra = {}) {
  // Safe fields only: stage, our own code, an HTTP status.
  log.error('[floor-plan]', JSON.stringify({ stage, code, status, ...extra }))
  return { status, body: { error: userMessage(code), code } }
}

function isTimeout(error) {
  return error?.name === 'TimeoutError' || error?.name === 'AbortError'
}

function userHeaders(config, token, extra = {}) {
  return { apikey: config.anonKey, Authorization: `Bearer ${token || ''}`, ...extra }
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

function storageFailureCode(status, detail) {
  if (status === 404 || /bucket not found/i.test(detail.upstreamMessage || '')) return 'storage_bucket_missing'
  if (status === 401 || status === 403 || /row-level security/i.test(detail.upstreamMessage || '')) {
    return 'storage_not_authorised'
  }
  if (status === 413) return 'file_too_large'
  return 'storage_failed'
}

function encodePath(path) {
  return path.split('/').map(encodeURIComponent).join('/')
}

// Sign-in check plus own-profile read, both as the user.
async function authorize({ token, config, fetchImpl, log, rateLimit, requireHomeowner }) {
  const { supabaseUrl, anonKey } = config
  const missing = [
    !supabaseUrl && 'NEXT_PUBLIC_SUPABASE_URL',
    !anonKey && 'NEXT_PUBLIC_SUPABASE_ANON_KEY',
  ].filter(Boolean)
  if (missing.length > 0) return { failure: fail(log, 'config', 'server_not_configured', 503, { missing }) }
  if (!token) return { failure: fail(log, 'auth', 'session_invalid', 401, { reason: 'no_token' }) }

  let user
  try {
    const response = await fetchImpl(`${supabaseUrl}/auth/v1/user`, {
      headers: userHeaders(config, token),
      cache: 'no-store',
      signal: AbortSignal.timeout(TIMEOUTS_MS.auth),
    })
    if (!response.ok) return { failure: fail(log, 'auth', 'session_invalid', 401, { upstream: response.status }) }
    user = await response.json().catch(() => null)
  } catch (error) {
    return { failure: fail(log, 'auth', isTimeout(error) ? 'auth_timeout' : 'auth_unreachable', 503) }
  }
  if (!user?.id) return { failure: fail(log, 'auth', 'session_invalid', 401) }

  if (rateLimit && !rateLimit(user.id)) return { failure: fail(log, 'rate', 'rate_limited', 429) }

  let profile
  try {
    // RLS "Profiles: own or admin select" returns the caller's own row only.
    const response = await fetchImpl(
      `${supabaseUrl}/rest/v1/profiles?id=eq.${encodeURIComponent(user.id)}&select=${encodeURIComponent('id,role,verification_status')}`,
      { headers: userHeaders(config, token), cache: 'no-store', signal: AbortSignal.timeout(TIMEOUTS_MS.profile) },
    )
    if (!response.ok) {
      const code = response.status === 401 || response.status === 403
        ? 'profile_not_authorised'
        : 'profile_lookup_failed'
      return { failure: fail(log, 'profile', code, 503, { upstream: response.status, ...(await readSafeDetail(response)) }) }
    }
    const rows = await response.json().catch(() => [])
    profile = Array.isArray(rows) ? rows[0] || null : null
  } catch (error) {
    return { failure: fail(log, 'profile', isTimeout(error) ? 'profile_timeout' : 'profile_unreachable', 503) }
  }
  if (!profile && requireHomeowner) return { failure: fail(log, 'profile', 'profile_not_found', 403) }
  if (requireHomeowner && profile.role !== 'homeowner') {
    return { failure: fail(log, 'profile', 'not_homeowner', 403, { role: String(profile.role).slice(0, 20) }) }
  }
  return { user, profile }
}

// 1. Server-side upload for files up to SERVER_UPLOAD_MAX_BYTES. Magic bytes
//    are checked BEFORE anything is stored.
export async function processFloorPlanUpload({
  token,
  file,
  config,
  rateLimit = () => true,
  fetchImpl = fetch,
  log = console,
  newId = () => globalThis.crypto.randomUUID(),
}) {
  const auth = await authorize({ token, config, fetchImpl, log, rateLimit, requireHomeowner: true })
  if (auth.failure) return auth.failure
  const { user } = auth

  if (!file || typeof file.arrayBuffer !== 'function') return fail(log, 'file', 'no_file', 400)
  if (file.size <= 0 || file.size > MAX_BYTES) {
    return fail(log, 'file', 'file_too_large', 413, { size: file.size })
  }
  if (file.size > SERVER_UPLOAD_MAX_BYTES) {
    return fail(log, 'file', 'use_direct_upload', 413, { size: file.size })
  }
  const bytes = Buffer.from(await file.arrayBuffer())
  const detected = detectType(bytes)
  // SVG is rejected on purpose (it can carry script). Magic bytes decide;
  // the file name and browser-supplied MIME type are not trusted.
  if (!detected) return fail(log, 'file', 'unsupported_file_type', 400)

  const path = `${user.id}/${newId()}.${detected.extension}`
  try {
    const response = await fetchImpl(`${config.supabaseUrl}/storage/v1/object/floor-plans/${encodePath(path)}`, {
      method: 'POST',
      headers: userHeaders(config, token, { 'Content-Type': detected.mime, 'x-upsert': 'false' }),
      body: bytes,
      cache: 'no-store',
      signal: AbortSignal.timeout(TIMEOUTS_MS.storage),
    })
    if (!response.ok) {
      const detail = await readSafeDetail(response)
      const code = storageFailureCode(response.status, detail)
      return fail(log, 'storage', code, code === 'file_too_large' ? 413 : (code === 'storage_bucket_missing' ? 503 : 502), {
        upstream: response.status,
        ...detail,
      })
    }
  } catch (error) {
    return fail(log, 'storage', isTimeout(error) ? 'storage_timeout' : 'storage_unreachable', 502)
  }

  // The private storage path is stored in the legacy floor_plan_url column.
  return { status: 200, body: { path } }
}

// 2a. Direct upload, step 1: decide the private path for a large file.
//     The browser then uploads to Supabase Storage with the user's own
//     session (RLS "owner upload"; bucket limits: 10 MB, PDF/PNG/JPG/WebP).
export async function prepareDirectUpload({
  token,
  declaredType,
  size,
  config,
  rateLimit = () => true,
  fetchImpl = fetch,
  log = console,
  newId = () => globalThis.crypto.randomUUID(),
}) {
  const auth = await authorize({ token, config, fetchImpl, log, rateLimit, requireHomeowner: true })
  if (auth.failure) return auth.failure
  const extension = TYPES[declaredType]
  if (!extension) return fail(log, 'file', 'unsupported_file_type', 400)
  if (!Number.isFinite(size) || size <= 0 || size > MAX_BYTES) {
    return fail(log, 'file', 'file_too_large', 413, { size: Number(size) || null })
  }
  return {
    status: 200,
    body: { path: `${auth.user.id}/${newId()}.${extension}`, contentType: declaredType },
  }
}

// 2b. Direct upload, step 2: read the first bytes of what was uploaded and
//     check they match the declared type. Anything else is deleted.
export async function verifyDirectUpload({
  token,
  path,
  config,
  fetchImpl = fetch,
  log = console,
}) {
  const auth = await authorize({ token, config, fetchImpl, log, requireHomeowner: true })
  if (auth.failure) return auth.failure
  const { user } = auth

  const match = typeof path === 'string'
    ? path.match(new RegExp(`^(${UUID})/${UUID}\\.(pdf|png|jpg|webp)$`, 'i'))
    : null
  if (!match || match[1].toLowerCase() !== user.id.toLowerCase()) {
    return fail(log, 'verify', 'invalid_path', 400)
  }
  const extension = match[2].toLowerCase()
  const objectUrl = `${config.supabaseUrl}/storage/v1/object/authenticated/floor-plans/${encodePath(path)}`

  let head
  try {
    // RLS "scoped select" lets the owner read their own file.
    const response = await fetchImpl(objectUrl, {
      headers: userHeaders(config, token, { Range: 'bytes=0-15' }),
      cache: 'no-store',
      signal: AbortSignal.timeout(TIMEOUTS_MS.read),
    })
    if (response.status === 404 || response.status === 400) {
      return fail(log, 'verify', 'uploaded_file_missing', 404, { upstream: response.status })
    }
    if (!response.ok) {
      return fail(log, 'verify', 'verify_failed', 502, { upstream: response.status })
    }
    head = await readFirstBytes(response, 16)
  } catch (error) {
    return fail(log, 'verify', isTimeout(error) ? 'storage_timeout' : 'verify_failed', 502)
  }

  const detected = detectType(head)
  if (!detected || detected.extension !== extension) {
    // Remove the file the user just uploaded (RLS "owner delete").
    try {
      await fetchImpl(`${config.supabaseUrl}/storage/v1/object/floor-plans/${encodePath(path)}`, {
        method: 'DELETE',
        headers: userHeaders(config, token),
        cache: 'no-store',
        signal: AbortSignal.timeout(TIMEOUTS_MS.storage),
      })
    } catch {
      log.error('[floor-plan]', JSON.stringify({ stage: 'verify', note: 'cleanup_delete_failed' }))
    }
    return fail(log, 'verify', 'uploaded_file_invalid', 400)
  }
  return { status: 200, body: { path } }
}

async function readFirstBytes(response, count) {
  if (!response.body || typeof response.body.getReader !== 'function') {
    const all = Buffer.from(await response.arrayBuffer())
    return all.subarray(0, count)
  }
  const reader = response.body.getReader()
  const chunks = []
  let total = 0
  try {
    while (total < count) {
      const { done, value } = await reader.read()
      if (done) break
      chunks.push(Buffer.from(value))
      total += value.length
    }
  } finally {
    // Stop the download as soon as we have enough bytes.
    reader.cancel().catch(() => {})
  }
  return Buffer.concat(chunks).subarray(0, count)
}

// 3. Short-lived signed URL for viewing a floor plan. The project and the
//    file are read as the user, so RLS decides; the app checks below repeat
//    the same rules as a second gate.
export function floorPlanPath(value) {
  if (!value || typeof value !== 'string') return null
  const marker = '/floor-plans/'
  const index = value.indexOf(marker)
  const raw = index >= 0 ? value.slice(index + marker.length) : value
  let decoded
  try {
    decoded = decodeURIComponent(raw.split('?')[0])
  } catch {
    return null
  }
  if (!decoded || decoded.includes('..') || decoded.startsWith('/') || decoded.includes('\\')) return null
  return decoded
}

export async function createFloorPlanSignedUrl({
  token,
  projectId,
  config,
  rateLimit = () => true,
  fetchImpl = fetch,
  log = console,
}) {
  if (typeof projectId !== 'string' || !new RegExp(`^${UUID}$`, 'i').test(projectId)) {
    return fail(log, 'read', 'project_not_found', 404)
  }
  const auth = await authorize({ token, config, fetchImpl, log, rateLimit, requireHomeowner: false })
  if (auth.failure) return auth.failure
  const { user, profile } = auth
  const isAdmin = user?.app_metadata?.role === 'admin'

  let project
  try {
    // RLS "Projects: scoped select": owner, admin, designers (open), accepted designer.
    const response = await fetchImpl(
      `${config.supabaseUrl}/rest/v1/projects?id=eq.${encodeURIComponent(projectId)}&select=id,homeowner_id,status,floor_plan_url`,
      { headers: userHeaders(config, token), cache: 'no-store', signal: AbortSignal.timeout(TIMEOUTS_MS.profile) },
    )
    if (!response.ok) return fail(log, 'read', 'project_not_found', 404, { upstream: response.status })
    const rows = await response.json().catch(() => [])
    project = Array.isArray(rows) ? rows[0] : null
  } catch (error) {
    return fail(log, 'read', isTimeout(error) ? 'profile_timeout' : 'profile_unreachable', 503)
  }
  const path = floorPlanPath(project?.floor_plan_url)
  if (!project) return fail(log, 'read', 'project_not_found', 404)
  if (!path) return fail(log, 'read', 'floor_plan_not_found', 404)

  let allowed = isAdmin || project.homeowner_id === user.id
  if (!allowed && profile?.role === 'designer') {
    if (project.status === 'open' && profile.verification_status === 'verified') {
      allowed = true
    } else {
      try {
        // RLS "Bids: scoped select" returns only the caller's own bids.
        const response = await fetchImpl(
          `${config.supabaseUrl}/rest/v1/bids?project_id=eq.${encodeURIComponent(projectId)}&designer_id=eq.${encodeURIComponent(user.id)}&status=eq.accepted&select=id`,
          { headers: userHeaders(config, token), cache: 'no-store', signal: AbortSignal.timeout(TIMEOUTS_MS.profile) },
        )
        const bids = response.ok ? await response.json().catch(() => []) : []
        allowed = Array.isArray(bids) && bids.length > 0
      } catch {
        allowed = false
      }
    }
  }
  if (!allowed) return fail(log, 'read', 'access_denied', 403)

  try {
    // Signing as the user: Storage checks RLS "Floor plans: scoped select".
    const response = await fetchImpl(`${config.supabaseUrl}/storage/v1/object/sign/floor-plans/${encodePath(path)}`, {
      method: 'POST',
      headers: userHeaders(config, token, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ expiresIn: 300 }),
      cache: 'no-store',
      signal: AbortSignal.timeout(TIMEOUTS_MS.read),
    })
    const data = await response.json().catch(() => ({}))
    if (!response.ok || !data.signedURL) {
      return fail(log, 'read', response.status === 403 || response.status === 400 ? 'access_denied' : 'sign_failed',
        response.status === 403 || response.status === 400 ? 403 : 502, { upstream: response.status })
    }
    const signedUrl = data.signedURL.startsWith('http')
      ? data.signedURL
      : `${config.supabaseUrl}/storage/v1${data.signedURL}`
    return { status: 200, body: { signedUrl, expiresInSeconds: 300 } }
  } catch (error) {
    return fail(log, 'read', isTimeout(error) ? 'storage_timeout' : 'sign_failed', 502)
  }
}
