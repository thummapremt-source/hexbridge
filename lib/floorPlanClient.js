import { supabase } from './supabaseClient'

// Floor plans are private. The browser never receives a permanent public
// URL: it asks the server for a short-lived signed URL for one project.
export async function openFloorPlan(projectId) {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session?.access_token) throw new Error('Please sign in again.')
  const response = await fetch('/api/floor-plan', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${session.access_token}`,
    },
    body: JSON.stringify({ projectId }),
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok || !data.signedUrl) {
    const reference = data.code ? ` (Reference: floor_plan_view/${data.code})` : ''
    throw new Error(`${data.error || 'We could not open the floor plan. Please try again.'}${reference}`)
  }
  window.open(data.signedUrl, '_blank', 'noopener,noreferrer')
}

// Files up to this size go through /api/floor-plan/upload, which checks the
// file's magic bytes before storing it. Larger files (Vercel rejects request
// bodies over ~4.5 MB) are uploaded straight to Supabase Storage with the
// user's own session, then checked by /api/floor-plan/upload/verify, which
// deletes anything that is not a real PDF, PNG, JPG or WebP.
const SERVER_UPLOAD_MAX_BYTES = 4 * 1024 * 1024

function uploadError(message, code) {
  const error = new Error(message)
  error.reference = `floor_plan_upload/${code}`
  return error
}

function timeoutSignal(ms) {
  return typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
    ? AbortSignal.timeout(ms)
    : undefined
}

async function callApi(url, accessToken, init, timeoutMs) {
  let response
  try {
    response = await fetch(url, {
      ...init,
      headers: { ...(init.headers || {}), Authorization: `Bearer ${accessToken}` },
      signal: timeoutSignal(timeoutMs),
    })
  } catch (error) {
    if (error?.name === 'TimeoutError' || error?.name === 'AbortError') {
      throw uploadError('The floor plan upload took too long. Please try again on a stronger connection.', 'client_timeout')
    }
    throw uploadError('We could not reach HexBridge. Please check your connection and try again.', 'network_error')
  }
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    if (response.status === 413 && !data.code) {
      throw uploadError('This floor plan file is too large to upload. Please upload a file of 10 MB or less.', 'platform_body_too_large')
    }
    throw uploadError(data.error || 'Floor plan upload failed. Please try again.', data.code || `http_${response.status}`)
  }
  return data
}

// Uploads the floor plan and returns its private storage path.
export async function uploadFloorPlan(file) {
  const { data: { session } } = await supabase.auth.getSession()
  const accessToken = session?.access_token
  if (!accessToken) throw uploadError('Your session has expired. Please sign in again and retry.', 'no_session')

  if (file.size <= SERVER_UPLOAD_MAX_BYTES) {
    const form = new FormData()
    form.append('file', file)
    const data = await callApi('/api/floor-plan/upload', accessToken, { method: 'POST', body: form }, 45_000)
    if (!data.path) throw uploadError('Floor plan upload failed. Please try again.', 'no_path')
    return data.path
  }

  const jsonInit = (body) => ({
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const target = await callApi('/api/floor-plan/upload/prepare', accessToken,
    jsonInit({ type: file.type, size: file.size }), 20_000)

  let timer
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(uploadError(
      'The floor plan upload took too long. Please try again on a stronger connection.', 'direct_timeout')), 120_000)
  })
  try {
    const { error } = await Promise.race([
      supabase.storage.from('floor-plans').upload(target.path, file, {
        contentType: target.contentType,
        upsert: false,
      }),
      timeout,
    ])
    if (error) {
      const status = Number(error.statusCode || error.status) || 0
      const code = status === 413 ? 'file_too_large'
        : (status === 401 || status === 403 ? 'storage_not_authorised' : `direct_upload_failed_${status || 'unknown'}`)
      throw uploadError(
        status === 413 ? 'The floor plan must be 10 MB or smaller.' : 'Floor plan upload failed. Please try again.',
        code,
      )
    }
  } finally {
    clearTimeout(timer)
  }

  const verified = await callApi('/api/floor-plan/upload/verify', accessToken, jsonInit({ path: target.path }), 20_000)
  return verified.path
}
