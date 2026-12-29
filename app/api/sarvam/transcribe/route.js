import { NextResponse } from 'next/server'
import { LIMITS } from '../../../../lib/sarvam/config'
import { handleTranscribe, sarvamMessage } from '../../../../lib/server/sarvam'
import { bearer, sarvamDeps, send, unexpected } from '../../../../lib/server/sarvamHttp'

// Voice brief -> transcript. Homeowners only. The upload is read only
// after sign-in, role and flags pass, and the audio is never stored.
export const maxDuration = 30

export async function POST(request) {
  try {
    const declared = Number(request.headers.get('content-length') || 0)
    if (declared > LIMITS.voiceMaxBytes + 64 * 1024) {
      return NextResponse.json(
        { error: sarvamMessage('audio_too_large'), code: 'audio_too_large' },
        { status: 413, headers: { 'Cache-Control': 'no-store' } },
      )
    }
    const readInput = async () => {
      const form = await request.formData()
      const file = form.get('audio')
      if (!file || typeof file.arrayBuffer !== 'function') return {}
      if (file.size > LIMITS.voiceMaxBytes) throw Object.assign(new Error('too large'), { code: 'audio_too_large' })
      return {
        audio: { bytes: new Uint8Array(await file.arrayBuffer()), size: file.size, mimeType: file.type },
        languageCode: String(form.get('languageCode') || ''),
        durationSeconds: Number(form.get('durationSeconds')),
        idempotencyKey: String(form.get('idempotencyKey') || ''),
        consent: String(form.get('consent') || ''),
      }
    }
    return send(await handleTranscribe({ token: bearer(request), input: readInput, deps: sarvamDeps('transcribe') }))
  } catch (error) {
    return unexpected('transcribe', error)
  }
}
