// Homeowner contact (name + phone) for the designer whose bid was accepted.
//
// Made AS THE SIGNED-IN DESIGNER (anon key + their own access token). The
// phone comes only from the database function
// public.get_homeowner_contact_after_acceptance(p_project_id), applied in
// supabase/security-phase1-fixes.sql. It is SECURITY DEFINER, executable by
// authenticated users only, and returns a row only when the caller
// (auth.uid()) has an ACCEPTED bid on that exact project; otherwise it
// raises "Contact unlocks after the homeowner accepts your bid."
// Profiles RLS stays own-row only, so no other path exposes a phone.
// No service-role key is used. Logs carry only stage, our code and an HTTP
// status: never tokens, keys, names or phone numbers.
//
// Kept free of Next.js imports so it can be tested with a mocked fetch.

export const TIMEOUTS_MS = { auth: 6000, rpc: 6000 }

const PROJECT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const MESSAGES = {
  server_not_configured: 'Contact details are temporarily unavailable. Please try again later.',
  session_invalid: 'Your session has expired. Please sign in again.',
  auth_unreachable: 'We could not verify your sign-in right now. Please try again.',
  auth_timeout: 'Signing in took too long to confirm. Please try again.',
  rate_limited: 'Too many requests. Please wait a minute.',
  invalid_project: 'Contact is not available.',
  not_accepted: 'Contact unlocks after the homeowner accepts your bid.',
  contact_not_authorised: 'We could not load the contact right now. Please sign out, sign in again and retry.',
  contact_function_missing: 'Contact details are temporarily unavailable. Please try again later.',
  contact_lookup_failed: 'We could not load the contact right now. Please try again.',
  contact_unreachable: 'We could not load the contact right now. Please try again.',
  contact_timeout: 'Loading the contact took too long. Please try again.',
  contact_not_found: 'Contact is not available.',
}

export function contactMessage(code) {
  return MESSAGES[code] || MESSAGES.contact_lookup_failed
}

function fail(log, stage, code, status, extra = {}) {
  log.error('[project-contact]', JSON.stringify({ stage, code, status, ...extra }))
  return { status, body: { error: contactMessage(code), code } }
}

function isTimeout(error) {
  return error?.name === 'TimeoutError' || error?.name === 'AbortError'
}

function userHeaders(config, token, extra = {}) {
  return { apikey: config.anonKey, Authorization: `Bearer ${token || ''}`, ...extra }
}

// PostgREST error body: only our own known fields are inspected, and only
// the Postgres error code is logged (never the message text).
async function readPgError(response) {
  try {
    const data = await response.json()
    return {
      pgCode: typeof data?.code === 'string' ? data.code.slice(0, 10) : null,
      message: String(data?.message || ''),
    }
  } catch {
    return { pgCode: null, message: '' }
  }
}

export async function getProjectContact({
  token,
  projectId,
  config,
  fetchImpl = fetch,
  log = console,
  rateLimit = () => true,
}) {
  const { supabaseUrl, anonKey } = config || {}
  const missing = [
    !supabaseUrl && 'NEXT_PUBLIC_SUPABASE_URL',
    !anonKey && 'NEXT_PUBLIC_SUPABASE_ANON_KEY',
  ].filter(Boolean)
  if (missing.length > 0) return fail(log, 'config', 'server_not_configured', 503, { missing })
  if (!token) return fail(log, 'auth', 'session_invalid', 401, { reason: 'no_token' })

  let user
  try {
    const response = await fetchImpl(`${supabaseUrl}/auth/v1/user`, {
      headers: userHeaders(config, token),
      cache: 'no-store',
      signal: AbortSignal.timeout(TIMEOUTS_MS.auth),
    })
    if (!response.ok) return fail(log, 'auth', 'session_invalid', 401, { upstream: response.status })
    user = await response.json().catch(() => null)
  } catch (error) {
    if (isTimeout(error)) return fail(log, 'auth', 'auth_timeout', 504)
    return fail(log, 'auth', 'auth_unreachable', 502)
  }
  if (!user?.id) return fail(log, 'auth', 'session_invalid', 401, { reason: 'no_user' })

  if (!rateLimit(user.id)) return fail(log, 'rate_limit', 'rate_limited', 429)

  if (typeof projectId !== 'string' || !PROJECT_ID.test(projectId)) {
    return fail(log, 'input', 'invalid_project', 400)
  }

  let response
  try {
    response = await fetchImpl(`${supabaseUrl}/rest/v1/rpc/get_homeowner_contact_after_acceptance`, {
      method: 'POST',
      headers: userHeaders(config, token, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ p_project_id: projectId }),
      cache: 'no-store',
      signal: AbortSignal.timeout(TIMEOUTS_MS.rpc),
    })
  } catch (error) {
    if (isTimeout(error)) return fail(log, 'rpc', 'contact_timeout', 504)
    return fail(log, 'rpc', 'contact_unreachable', 502)
  }

  if (!response.ok) {
    const { pgCode, message } = await readPgError(response)
    // The function's own "not accepted" exception: plpgsql RAISE -> P0001.
    if (pgCode === 'P0001' && /accepts your bid/i.test(message)) {
      return fail(log, 'rpc', 'not_accepted', 403, { upstream: response.status, pgCode })
    }
    if (pgCode === 'PGRST202' || pgCode === '42883' || response.status === 404) {
      return fail(log, 'rpc', 'contact_function_missing', 503, { upstream: response.status, pgCode })
    }
    if (response.status === 401 || response.status === 403 || pgCode === '42501') {
      return fail(log, 'rpc', 'contact_not_authorised', 403, { upstream: response.status, pgCode })
    }
    return fail(log, 'rpc', 'contact_lookup_failed', 502, { upstream: response.status, pgCode })
  }

  const rows = await response.json().catch(() => null)
  const row = Array.isArray(rows) ? rows[0] : null
  if (!row) return fail(log, 'rpc', 'contact_not_found', 404)
  return {
    status: 200,
    body: {
      fullName: typeof row.full_name === 'string' ? row.full_name : null,
      phone: typeof row.phone === 'string' ? row.phone : null,
    },
  }
}
