// Sarvam Phase 0 settings. Server-side source of truth for flags, fixed
// models, caps and rates. The client never chooses a model, limit or cap.
//
// This file reads only on/off flags. The API key is read in exactly one
// place, RealSarvamProvider in lib/sarvam/providers.js, and is never
// logged, returned or prefixed NEXT_PUBLIC_.

// Fixed server-side. Not taken from the request or from env.
export const SARVAM_MODELS = Object.freeze({
  stt: 'saaras:v4',
  translate: 'mayura:v1',
  tts: 'bulbul:v4-flash',
})

// Per user, per day (India time). Documents: cap setting only; there is
// no documents route in Phase 0.
export const DAILY_CAPS = Object.freeze({
  voice: 5,
  translate: 20,
  tts: 10,
  documents: 5,
})

export const LIMITS = Object.freeze({
  voiceMaxSeconds: 180,
  voiceMinSeconds: 1,
  voiceMaxBytes: 5 * 1024 * 1024,
  voiceMinBytes: 1024,
  // Bytes per second a real recording can plausibly have:
  // ~500 B/s (very low bitrate speech) up to 200 KB/s (48 kHz stereo WAV).
  minBytesPerSecond: 500,
  maxBytesPerSecond: 200_000,
  textMaxChars: 2000,
  providerTimeoutMs: 20_000,
  authTimeoutMs: 6_000,
})

export const LANGUAGES = Object.freeze([
  { code: 'te-IN', label: 'Telugu' },
  { code: 'hi-IN', label: 'Hindi' },
  { code: 'en-IN', label: 'English' },
  { code: 'mixed', label: 'Mixed (for example, Telugu and English)' },
])
export const TARGET_LANGUAGES = Object.freeze(['en-IN', 'hi-IN', 'te-IN'])

// Official Sarvam pay-as-you-go rates, checked by Muse on 29 Dec 2026,
// EXCLUDING GST. Used only for the ledger's estimated_rs_excl_gst field.
// Estimate only, not an invoice. No other prices are assumed.
export const RATES_RS_EXCL_GST = Object.freeze({
  sttPerMinute: 0.49,
  ttsPer1000Chars: 2.0,
  translatePer1000Chars: 2.0,
  checkedOn: '2026-12-29',
  label: 'Estimate, excluding GST',
})

export function estimateRs(api, units) {
  const n = Number(units) || 0
  let rs = 0
  if (api === 'stt') rs = (n / 60) * RATES_RS_EXCL_GST.sttPerMinute
  else if (api === 'translate') rs = (n / 1000) * RATES_RS_EXCL_GST.translatePer1000Chars
  else if (api === 'tts') rs = (n / 1000) * RATES_RS_EXCL_GST.ttsPer1000Chars
  return Math.round(rs * 10_000) / 10_000
}

const truthy = (value) => /^(1|true|on|yes)$/i.test(String(value || '').trim())

// SARVAM_ENABLED must be exactly "true" to turn anything on.
// SARVAM_KILL_SWITCH overrides everything (any truthy value).
// Mock mode never runs on Vercel Production, so a demo transcript can
// never be shown to the public as if Sarvam were live.
export function readFlags(env = process.env) {
  const enabled = String(env.SARVAM_ENABLED || '').trim() === 'true'
  const killSwitch = truthy(env.SARVAM_KILL_SWITCH)
  const provider = String(env.SARVAM_PROVIDER || 'mock').trim() === 'real' ? 'real' : 'mock'
  const isProduction = String(env.VERCEL_ENV || '').trim() === 'production'
  let reason = 'on'
  if (killSwitch) reason = 'kill_switch'
  else if (!enabled) reason = 'flag_off'
  else if (provider === 'mock' && isProduction) reason = 'mock_not_in_production'
  const active = reason === 'on'
  return {
    enabled,
    killSwitch,
    provider,
    active,
    reason,
    demo: provider === 'mock',
    showPoweredBy: active && String(env.SARVAM_SHOW_POWERED_BY || '').trim() === 'true',
  }
}

export const CONSENT_TEXT =
  'Your voice will be converted to text by Sarvam AI. You can review and edit before posting.'
export const TRANSCRIPT_LABEL =
  'AI transcription — please check names, numbers and measurements.'
export const DEMO_TRANSCRIPT_BANNER = 'Demo mode: sample transcript, not your recording.'
