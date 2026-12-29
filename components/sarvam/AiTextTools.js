'use client'

// Translate + Listen for a project brief or a message (Sarvam Phase 0,
// mock only). Sends only the item's id: the server loads the text as the
// signed-in user. Renders nothing unless translation is on.
import { useEffect, useRef, useState } from 'react'
import { getSarvamStatus, listenText, translateText } from '../../lib/sarvam/client'

const TARGETS = [
  { code: 'en-IN', label: 'English' },
  { code: 'hi-IN', label: 'Hindi' },
  { code: 'te-IN', label: 'Telugu' },
]

function playBase64(base64, mimeType) {
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
  const url = URL.createObjectURL(new Blob([bytes], { type: mimeType || 'audio/wav' }))
  const audio = new Audio(url)
  audio.onended = () => URL.revokeObjectURL(url)
  return audio.play().catch(() => { URL.revokeObjectURL(url); throw new Error('play_failed') })
}

export default function AiTextTools({ source, tone = 'light' }) {
  const [status, setStatus] = useState(null)
  const [target, setTarget] = useState('en-IN')
  const [translation, setTranslation] = useState(null)
  const [showOriginal, setShowOriginal] = useState(false)
  const [busy, setBusy] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const live = useRef(true)

  useEffect(() => {
    live.current = true
    getSarvamStatus().then((value) => { if (live.current) setStatus(value) })
    return () => { live.current = false }
  }, [])

  if (!status?.translate || !source?.id) return null

  const muted = tone === 'dark' ? 'text-gray-300' : 'text-gray-500'
  const button = tone === 'dark'
    ? 'rounded-md border border-white/40 px-2 py-1 text-xs font-semibold text-white disabled:opacity-50'
    : 'rounded-md border border-[#06392f]/30 px-2 py-1 text-xs font-semibold text-[#06392f] disabled:opacity-50'

  const translate = async () => {
    setBusy('translate'); setError(''); setNote('')
    const response = await translateText({ source, target })
    if (!live.current) return
    setBusy('')
    if (!response.ok) { setError(response.error); return }
    setTranslation(response.data)
    setShowOriginal(false)
    if (response.data.demo && !response.data.sample) setNote('Demo mode: no sample translation for this text, so the original is shown.')
    else if (response.data.demo) setNote('Demo mode: sample translation.')
  }

  const listen = async () => {
    setBusy('listen'); setError('')
    const language = translation && !showOriginal ? translation.target : 'original'
    const response = await listenText({ source, language })
    if (!live.current) return
    setBusy('')
    if (!response.ok) { setError(response.error); return }
    if (response.data.demo) setNote('Demo mode: a short tone plays instead of real speech.')
    try { await playBase64(response.data.audioBase64, response.data.mimeType) } catch { setError('We could not play the audio on this device.') }
  }

  return (
    <div className="mt-2" data-testid="ai-text-tools">
      <div className="flex flex-wrap items-center gap-2">
        <label className="sr-only" htmlFor={`target-${source.kind}-${source.id}`}>Translate to</label>
        <select
          id={`target-${source.kind}-${source.id}`}
          value={target}
          onChange={(event) => setTarget(event.target.value)}
          className={`rounded-md border px-1.5 py-1 text-xs ${tone === 'dark' ? 'border-white/40 bg-transparent text-white' : 'border-[#06392f]/30 bg-white text-[#06392f]'}`}
        >
          {TARGETS.map((item) => <option key={item.code} value={item.code} className="text-[#06392f]">{item.label}</option>)}
        </select>
        <button type="button" onClick={translate} disabled={Boolean(busy)} className={button}>
          {busy === 'translate' ? 'Translating…' : 'Translate'}
        </button>
        <button type="button" onClick={listen} disabled={Boolean(busy)} className={button}>
          {busy === 'listen' ? 'Loading…' : 'Listen'}
        </button>
      </div>
      {translation && (
        <div className={`mt-2 rounded-md border px-2 py-1.5 text-sm ${tone === 'dark' ? 'border-white/30' : 'border-[#06392f]/15 bg-[#f4f8f6]'}`}>
          <button type="button" onClick={() => setShowOriginal((value) => !value)} className={`text-xs font-semibold underline ${tone === 'dark' ? 'text-white' : 'text-[#0b5c4a]'}`}>
            {showOriginal ? 'Original — view AI translation' : 'AI translation — view original'}
          </button>
          <p className="mt-1 whitespace-pre-wrap">{showOriginal ? translation.original : translation.text}</p>
        </div>
      )}
      {note && <p className={`mt-1 text-xs ${muted}`}>{note}</p>}
      {error && <p role="alert" className="mt-1 text-xs text-red-500">{error}</p>}
    </div>
  )
}
