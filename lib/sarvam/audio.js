// Audio checks for voice briefs: type by content (not just the declared
// type), size, stated duration, and size-for-duration plausibility.
// WAV duration is read from its header. Audio is never stored.
import { LIMITS } from './config.js'

const MIME_FORMAT = {
  'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/wave': 'wav', 'audio/vnd.wave': 'wav',
  'audio/webm': 'webm',
  'audio/ogg': 'ogg', 'audio/opus': 'ogg',
  'audio/mpeg': 'mp3', 'audio/mp3': 'mp3',
  'audio/mp4': 'm4a', 'audio/x-m4a': 'm4a', 'audio/m4a': 'm4a', 'audio/aac': 'm4a',
}
// Browsers sometimes send no type for a picked file.
const UNTYPED = new Set(['', 'application/octet-stream'])

export const ACCEPT_ATTR = '.wav,.webm,.ogg,.oga,.opus,.mp3,.m4a,audio/wav,audio/webm,audio/ogg,audio/mpeg,audio/mp4,audio/x-m4a'

const ascii = (bytes, start, length) => String.fromCharCode(...bytes.slice(start, start + length))

export function sniffAudio(bytes) {
  if (!bytes || bytes.length < 12) return null
  if (ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 4) === 'WAVE') return 'wav'
  if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) return 'webm'
  if (ascii(bytes, 0, 4) === 'OggS') return 'ogg'
  if (ascii(bytes, 4, 4) === 'ftyp') return 'm4a'
  if (ascii(bytes, 0, 3) === 'ID3') return 'mp3'
  if (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0) return 'mp3'
  return null
}

// Seconds from a PCM WAV header, or null if it cannot be read.
export function wavDurationSeconds(bytes) {
  if (sniffAudio(bytes) !== 'wav') return null
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let byteRate = 0
  let offset = 12
  while (offset + 8 <= bytes.length) {
    const id = ascii(bytes, offset, 4)
    const size = view.getUint32(offset + 4, true)
    if (id === 'fmt ' && offset + 16 <= bytes.length) byteRate = view.getUint32(offset + 16, true)
    if (id === 'data') return byteRate > 0 ? Math.min(size, bytes.length - offset - 8) / byteRate : null
    offset += 8 + size + (size % 2)
  }
  return null
}

export function normaliseMime(type) {
  return String(type || '').split(';')[0].trim().toLowerCase()
}

// Returns { ok: true, format, seconds } or { ok: false, code }.
export function validateAudio({ bytes, size, mimeType, durationSeconds }) {
  const length = Number(size ?? bytes?.length) || 0
  if (length > LIMITS.voiceMaxBytes) return { ok: false, code: 'audio_too_large' }
  if (!bytes || length < LIMITS.voiceMinBytes) return { ok: false, code: 'audio_too_small' }

  const declared = normaliseMime(mimeType)
  const sniffed = sniffAudio(bytes)
  if (!sniffed) return { ok: false, code: 'audio_type_not_allowed' }
  if (!UNTYPED.has(declared) && MIME_FORMAT[declared] !== sniffed) {
    return { ok: false, code: 'audio_type_not_allowed' }
  }

  const stated = Number(durationSeconds)
  if (!Number.isFinite(stated) || stated < LIMITS.voiceMinSeconds) return { ok: false, code: 'audio_duration_missing' }
  if (stated > LIMITS.voiceMaxSeconds) return { ok: false, code: 'audio_too_long' }

  const perSecond = length / stated
  if (perSecond < LIMITS.minBytesPerSecond || perSecond > LIMITS.maxBytesPerSecond) {
    return { ok: false, code: 'audio_duration_implausible' }
  }

  let seconds = stated
  if (sniffed === 'wav') {
    const real = wavDurationSeconds(bytes)
    if (real == null) return { ok: false, code: 'audio_unreadable' }
    if (real > LIMITS.voiceMaxSeconds) return { ok: false, code: 'audio_too_long' }
    if (Math.abs(real - stated) > 2 + stated * 0.1) return { ok: false, code: 'audio_duration_implausible' }
    seconds = real
  }
  return { ok: true, format: sniffed, seconds: Math.round(seconds * 10) / 10 }
}

// Small valid PCM WAV (mono, 8 kHz, 8-bit). Used for the mock "Listen"
// demo tone and by tests. A soft tone, not speech.
export function makeToneWav({ seconds = 0.6, hz = 440, sampleRate = 8000 } = {}) {
  const samples = Math.max(1, Math.round(seconds * sampleRate))
  const bytes = new Uint8Array(44 + samples)
  const view = new DataView(bytes.buffer)
  const write = (offset, text) => { for (let i = 0; i < text.length; i += 1) bytes[offset + i] = text.charCodeAt(i) }
  write(0, 'RIFF'); view.setUint32(4, 36 + samples, true); write(8, 'WAVE')
  write(12, 'fmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true)
  view.setUint32(24, sampleRate, true); view.setUint32(28, sampleRate, true); view.setUint16(32, 1, true); view.setUint16(34, 8, true)
  write(36, 'data'); view.setUint32(40, samples, true)
  for (let i = 0; i < samples; i += 1) {
    const fade = Math.min(1, i / 400, (samples - i) / 400)
    bytes[44 + i] = 128 + Math.round(40 * fade * Math.sin((2 * Math.PI * hz * i) / sampleRate))
  }
  return bytes
}
