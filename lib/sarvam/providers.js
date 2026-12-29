// Sarvam provider interface. SERVER ONLY: import from lib/server/ and
// app/api/ only (scripts/check-sarvam.mjs fails if a client file does).
//
//   transcribe({ bytes, format, seconds, languageCode }) -> { original, english, suggestions, demo }
//   translate({ text, source, target })                  -> { text, source, target, demo, fixture }
//   speak({ text, languageCode })                        -> { audio: Uint8Array, mimeType, demo }
//
// Phase 0 ships only MockSarvamProvider. RealSarvamProvider is a disabled
// stub: it holds the key privately and refuses every call. It has no
// network code.
import { createHash } from 'node:crypto'
import { SARVAM_MODELS } from './config.js'
import { TRANSLATION_FIXTURES, VOICE_FIXTURES } from './fixtures.js'
import { makeToneWav } from './audio.js'
import { maskPhones } from './phone.js'

export class ProviderDisabledError extends Error {
  constructor() {
    super('Sarvam provider is disabled in Phase 0.')
    this.name = 'ProviderDisabledError'
    this.code = 'provider_disabled'
  }
}

const normalise = (text) => maskPhones(String(text || '')).text.replace(/\s+/g, ' ').trim()

// Cache key: content hash + language pair + model. No raw text in the key.
export function translationCacheKey({ text, source, target, model = SARVAM_MODELS.translate }) {
  const hash = createHash('sha256').update(normalise(text), 'utf8').digest('hex')
  return `tr:${model}:${source || 'auto'}>${target}:${hash}`
}
export function speechCacheKey({ text, languageCode, model = SARVAM_MODELS.tts }) {
  const hash = createHash('sha256').update(normalise(text), 'utf8').digest('hex')
  return `tts:${model}:${languageCode}:${hash}`
}

export function detectLanguage(text) {
  const value = String(text || '')
  if (/[\u0C00-\u0C7F]/.test(value)) return 'te-IN'
  if (/[\u0900-\u097F]/.test(value)) return 'hi-IN'
  return 'en-IN'
}

const FIXTURE_INDEX = new Map()
for (const fixture of TRANSLATION_FIXTURES) {
  for (const [code, text] of Object.entries(fixture.texts)) {
    FIXTURE_INDEX.set(normalise(text), { fixture, code })
  }
}

export class MockSarvamProvider {
  name = 'mock'
  demo = true
  requiresDurableLedger = false

  constructor({ delayMs = 0 } = {}) {
    this.delayMs = delayMs
  }

  async #wait() {
    if (this.delayMs > 0) await new Promise((resolve) => setTimeout(resolve, this.delayMs))
  }

  // Ignores the audio content entirely: returns the sample for the chosen
  // language, so the UI must say "Demo mode: sample transcript".
  async transcribe({ languageCode }) {
    await this.#wait()
    const fixture = VOICE_FIXTURES[languageCode] || VOICE_FIXTURES['en-IN']
    return {
      original: fixture.original,
      english: fixture.english,
      languageCode: fixture.languageCode,
      suggestions: { ...fixture.suggestions },
      demo: true,
    }
  }

  async translate({ text, source, target }) {
    await this.#wait()
    const from = source && source !== 'auto' ? source : detectLanguage(text)
    if (from === target) return { text: String(text), source: from, target, demo: true, fixture: 'same-language' }
    const hit = FIXTURE_INDEX.get(normalise(text))
    if (hit && hit.fixture.texts[target]) {
      return { text: hit.fixture.texts[target], source: hit.code, target, demo: true, fixture: hit.fixture.id }
    }
    // No sample for this text: return the original unchanged and say so.
    return { text: String(text), source: from, target, demo: true, fixture: null }
  }

  async speak() {
    await this.#wait()
    return { audio: makeToneWav(), mimeType: 'audio/wav', demo: true }
  }
}

export class RealSarvamProvider {
  name = 'real'
  demo = false
  requiresDurableLedger = true
  #apiKey

  constructor(env = process.env) {
    // Server-only secret. Never logged, returned or serialised.
    this.#apiKey = typeof env.SARVAM_API_KEY === 'string' ? env.SARVAM_API_KEY : ''
  }

  get configured() {
    return this.#apiKey.length > 0
  }

  toJSON() {
    return { name: this.name, configured: this.configured }
  }

  async transcribe() { throw new ProviderDisabledError() }
  async translate() { throw new ProviderDisabledError() }
  async speak() { throw new ProviderDisabledError() }
}

export function getProvider(flags, env = process.env) {
  return flags.provider === 'real' ? new RealSarvamProvider(env) : new MockSarvamProvider()
}
