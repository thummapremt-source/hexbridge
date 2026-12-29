'use client'

// Voice brief for the homeowner post flow (Sarvam Phase 0, mock only).
// Renders nothing unless the server says voice is on for this user, so
// with SARVAM_ENABLED off the typed form is exactly as before. The typed
// form below always stays visible and usable.
import { useEffect, useRef, useState } from 'react'
import { CONSENT_TEXT, DEMO_TRANSCRIPT_BANNER, LANGUAGES, LIMITS, TRANSCRIPT_LABEL } from '../../lib/sarvam/config'
import { getSarvamStatus, transcribeVoice } from '../../lib/sarvam/client'
import { SUGGESTION_FIELDS, suggestionDisplay } from '../../lib/sarvam/suggestions'
import { ACCEPT_ATTR as ACCEPT } from '../../lib/sarvam/audio'
import PoweredBySarvam from './PoweredBySarvam'

const MAX = LIMITS.voiceMaxSeconds

const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`

// Reads an uploaded file's length in the browser, giving up after 5 s.
function readDuration(file) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file)
    const audio = new Audio()
    const done = (value) => { clearTimeout(timer); URL.revokeObjectURL(url); resolve(value) }
    const timer = setTimeout(() => done(null), 5000)
    audio.preload = 'metadata'
    audio.onloadedmetadata = () => done(Number.isFinite(audio.duration) ? audio.duration : null)
    audio.onerror = () => done(null)
    audio.src = url
  })
}

export default function VoiceBrief({ onUseText, onApply, onVoiceUsed }) {
  const [status, setStatus] = useState(null)
  const [consent, setConsent] = useState(false)
  const [language, setLanguage] = useState('te-IN')
  const [recording, setRecording] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [clip, setClip] = useState(null) // { blob, name, seconds }
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)
  const [original, setOriginal] = useState('')
  const [english, setEnglish] = useState('')
  const [decided, setDecided] = useState({})
  const recorderRef = useRef(null)
  const streamRef = useRef(null)
  const timerRef = useRef(null)
  const startRef = useRef(0)

  useEffect(() => {
    let live = true
    getSarvamStatus().then((value) => { if (live) setStatus(value) })
    return () => {
      live = false
      clearInterval(timerRef.current)
      streamRef.current?.getTracks().forEach((track) => track.stop())
    }
  }, [])

  if (!status?.voice) return null

  const stopRecording = () => {
    clearInterval(timerRef.current)
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop()
  }

  const startRecording = async () => {
    setError('')
    if (!consent) { setError('Please tick the note above before recording.'); return }
    if (typeof window === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Recording is not supported in this browser. You can upload a recording or type your brief below.')
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      streamRef.current = stream
      const recorder = new MediaRecorder(stream)
      const chunks = []
      recorder.ondataavailable = (event) => { if (event.data?.size) chunks.push(event.data) }
      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop())
        const seconds = Math.min(MAX, (Date.now() - startRef.current) / 1000)
        const type = (recorder.mimeType || 'audio/webm').split(';')[0]
        setClip({ blob: new Blob(chunks, { type }), name: type.includes('mp4') ? 'voice-brief.m4a' : 'voice-brief.webm', seconds })
        setRecording(false)
      }
      recorderRef.current = recorder
      startRef.current = Date.now()
      setElapsed(0)
      setClip(null)
      recorder.start()
      setRecording(true)
      timerRef.current = setInterval(() => {
        const seconds = (Date.now() - startRef.current) / 1000
        setElapsed(seconds)
        if (seconds >= MAX) stopRecording() // 3-minute cap
      }, 250)
    } catch {
      setError('We could not use your microphone. You can upload a recording or type your brief below.')
    }
  }

  const pickFile = async (event) => {
    setError('')
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (file.size > LIMITS.voiceMaxBytes) { setError('The recording must be 5 MB or smaller.'); return }
    const seconds = await readDuration(file)
    if (!seconds) { setError('We could not read the length of this recording. Please try another file or type your brief below.'); return }
    if (seconds > MAX) { setError('Recordings can be up to 3 minutes long.'); return }
    setClip({ blob: file, name: file.name, seconds })
  }

  const send = async () => {
    if (!clip || busy) return
    if (!consent) { setError('Please tick the note above before sending.'); return }
    setBusy(true)
    setError('')
    const response = await transcribeVoice({
      blob: clip.blob,
      fileName: clip.name,
      languageCode: language,
      durationSeconds: Math.max(1, Math.round(clip.seconds * 10) / 10),
      consent,
    })
    setBusy(false)
    if (!response.ok) { setError(`${response.error} You can keep typing your brief below.`); return }
    setResult(response.data)
    setOriginal(response.data.original || '')
    setEnglish(response.data.english || '')
    setDecided({})
    onVoiceUsed?.()
  }

  const decide = (key, choice) => {
    const field = SUGGESTION_FIELDS.find((item) => item.key === key)
    if (choice === 'use' && field) onApply?.(field.formField, result.suggestions[key])
    setDecided((current) => ({ ...current, [key]: choice }))
  }

  const suggestions = result
    ? SUGGESTION_FIELDS.filter((field) => result.suggestions?.[field.key] !== undefined)
    : []

  return (
    <section aria-labelledby="voice-brief-title" className="rounded-2xl border border-[#06392f]/25 bg-white p-4 sm:p-5" data-testid="voice-brief">
      <h2 id="voice-brief-title" className="text-base font-bold text-[#06392f]">Prefer to speak? Describe your project by voice</h2>
      <p className="mt-1 text-xs text-gray-600">Up to 3 minutes. Then check the text, confirm each detail, and add your floor plan below.</p>

      <label className="mt-4 flex items-start gap-3 rounded-lg border border-[#c9a86a]/60 bg-[#e6efea] p-3 text-sm text-[#06392f]">
        <input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} className="mt-1 h-4 w-4" />
        <span>{CONSENT_TEXT}</span>
      </label>

      <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
        <div>
          <label htmlFor="voice-language" className="mb-1 block text-sm font-semibold text-[#06392f]">Language you will speak</label>
          <select
            id="voice-language"
            value={language}
            onChange={(event) => setLanguage(event.target.value)}
            className="w-full rounded-xl border border-[#06392f]/25 bg-white px-3 py-2.5 text-[#06392f]"
          >
            {LANGUAGES.map((item) => <option key={item.code} value={item.code}>{item.label}</option>)}
          </select>
        </div>
        <div className="flex flex-wrap gap-2">
          {recording ? (
            <button type="button" onClick={stopRecording} className="rounded-xl bg-red-600 px-4 py-2.5 text-sm font-bold text-white">
              Stop · {clock(elapsed)} / 3:00
            </button>
          ) : (
            <button type="button" onClick={startRecording} disabled={!consent || busy} className="rounded-xl bg-[#06392f] px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">
              Record
            </button>
          )}
          <label className={`cursor-pointer rounded-xl border border-[#06392f]/40 px-4 py-2.5 text-sm font-bold text-[#06392f] ${!consent || busy || recording ? 'pointer-events-none opacity-50' : ''}`}>
            Upload recording
            <input type="file" accept={ACCEPT} onChange={pickFile} className="sr-only" disabled={!consent || busy || recording} data-testid="voice-upload" />
          </label>
        </div>
      </div>

      {clip && !recording && (
        <div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-gray-700">
          <span>Ready: {clock(clip.seconds)} recording</span>
          <button type="button" onClick={send} disabled={busy || !consent} className="rounded-xl bg-[#06392f] px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
            {busy ? 'Converting…' : 'Convert to text'}
          </button>
        </div>
      )}

      {error && <p role="alert" className="mt-3 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      {result && (
        <div className="mt-5 space-y-4" data-testid="voice-result">
          {result.demo && (
            <p role="status" className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-900">
              {DEMO_TRANSCRIPT_BANNER}
            </p>
          )}
          <p className="text-xs font-semibold text-[#0b5c4a]">{TRANSCRIPT_LABEL}</p>
          {result.phonesHidden && (
            <p className="text-xs text-gray-600">Phone numbers are hidden. Designers get your number only after you accept their bid.</p>
          )}
          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <label htmlFor="voice-original" className="mb-1 block text-sm font-semibold text-[#06392f]">What you said</label>
              <textarea id="voice-original" rows={7} value={original} onChange={(event) => setOriginal(event.target.value)} className="w-full rounded-xl border border-[#06392f]/25 px-3 py-2 text-sm text-[#06392f]" />
            </div>
            <div>
              <label htmlFor="voice-english" className="mb-1 block text-sm font-semibold text-[#06392f]">English text</label>
              <textarea id="voice-english" rows={7} value={english} onChange={(event) => setEnglish(event.target.value)} className="w-full rounded-xl border border-[#06392f]/25 px-3 py-2 text-sm text-[#06392f]" />
            </div>
          </div>
          <button
            type="button"
            onClick={() => onUseText?.(english)}
            disabled={!english.trim()}
            className="rounded-xl border border-[#06392f]/40 px-4 py-2 text-sm font-bold text-[#06392f] disabled:opacity-50"
          >
            Add the English text to my project details
          </button>

          {suggestions.length > 0 && (
            <div className="rounded-xl border border-[#06392f]/15 bg-[#e6efea] p-3">
              <p className="text-sm font-semibold text-[#06392f]">Details we picked up. Confirm each one you want to use.</p>
              <ul className="mt-2 divide-y divide-[#06392f]/10">
                {suggestions.map((field) => (
                  <li key={field.key} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                    <span className="min-w-0">
                      <span className="font-semibold text-[#06392f]">{field.label}:</span>{' '}
                      <span className="text-gray-700">{suggestionDisplay(field.key, result.suggestions[field.key])}</span>
                    </span>
                    {decided[field.key] ? (
                      <span className="text-xs font-semibold text-gray-600">
                        {decided[field.key] === 'use' ? 'Added. You can still change it below.' : 'Skipped'}
                      </span>
                    ) : (
                      <span className="flex gap-2">
                        <button type="button" onClick={() => decide(field.key, 'use')} className="rounded-lg bg-[#06392f] px-3 py-1.5 text-xs font-bold text-white">Use this</button>
                        <button type="button" onClick={() => decide(field.key, 'skip')} className="rounded-lg border border-[#06392f]/30 px-3 py-1.5 text-xs font-bold text-[#06392f]">Skip</button>
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {status.showPoweredBy && <PoweredBySarvam className="mt-4" />}
    </section>
  )
}
