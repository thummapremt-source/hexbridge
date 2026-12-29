// Text fields saved with a project. Pure; used by the post-project page.
// Typed briefs are saved exactly as before (trimmed). Only when the voice
// brief was used are phone numbers masked before saving, so a number
// spoken in a recording never reaches designers.
import { maskPhones } from './phone.js'

export function prepareBriefText(form, { voiceUsed = false } = {}) {
  const title = String(form?.title || '').trim()
  const description = String(form?.description || '').trim()
  const measurements = String(form?.measurements || '').trim()
  if (!voiceUsed) return { title, description, measurements }
  return {
    title: maskPhones(title).text,
    description: maskPhones(description).text,
    measurements: maskPhones(measurements).text,
  }
}
