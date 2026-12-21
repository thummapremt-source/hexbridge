import crypto from 'crypto'
import { NextResponse } from 'next/server'
import {
  getAuthenticatedUser,
  getProfile,
  rateLimit,
  serviceHeaders,
  supabaseUrl,
} from '../../../../lib/server/auth'

const MAX_BYTES = 10 * 1024 * 1024

function detectType(bytes) {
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

export async function POST(request) {
  try {
    const user = await getAuthenticatedUser(request)
    if (!user) return NextResponse.json({ error: 'Please sign in.' }, { status: 401 })
    if (!rateLimit(`floor-plan-upload:${user.id}`, { limit: 10, windowMs: 60 * 60_000 })) {
      return NextResponse.json({ error: 'Too many uploads. Please try again later.' }, { status: 429 })
    }
    const profile = await getProfile(user.id, 'id,role')
    if (profile?.role !== 'homeowner') {
      return NextResponse.json({ error: 'Only homeowners can upload a floor plan.' }, { status: 403 })
    }

    const form = await request.formData().catch(() => null)
    const file = form?.get('file')
    if (!file || typeof file.arrayBuffer !== 'function') {
      return NextResponse.json({ error: 'Please choose a floor plan file.' }, { status: 400 })
    }
    if (file.size <= 0 || file.size > MAX_BYTES) {
      return NextResponse.json({ error: 'The floor plan must be 10 MB or smaller.' }, { status: 400 })
    }
    const bytes = Buffer.from(await file.arrayBuffer())
    const detected = detectType(bytes)
    // SVG is deliberately rejected: it can carry script. Extension and
    // browser-supplied MIME type are not trusted; magic bytes decide.
    if (!detected) {
      return NextResponse.json(
        { error: 'Please upload the floor plan as a PDF, PNG, JPG or WebP file.' },
        { status: 400 }
      )
    }

    const path = `${user.id}/${crypto.randomUUID()}.${detected.extension}`
    const uploadResponse = await fetch(
      `${supabaseUrl}/storage/v1/object/floor-plans/${path.split('/').map(encodeURIComponent).join('/')}`,
      {
        method: 'POST',
        headers: serviceHeaders({ 'Content-Type': detected.mime, 'x-upsert': 'false' }),
        body: bytes,
        cache: 'no-store',
      }
    )
    if (!uploadResponse.ok) {
      console.error('Floor plan upload failed', uploadResponse.status)
      return NextResponse.json({ error: 'Floor plan upload failed. Please try again.' }, { status: 502 })
    }
    // Store the private storage path in the legacy floor_plan_url column.
    return NextResponse.json({ path })
  } catch (error) {
    console.error('Floor plan upload error:', error)
    return NextResponse.json({ error: 'Floor plan upload failed. Please try again.' }, { status: 500 })
  }
}
