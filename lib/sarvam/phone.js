// Phone masking for AI-derived text. Pure, safe for client and server.
//
// Masks Indian phone shapes: 10 digits, optionally +91 / 0 prefixed, in
// 1-4 groups of 2+ digits (98765 43210, 987-654-3210, +91 9876543210,
// 040 2345 6789). Also counts Devanagari and Telugu digits.
// Leaves money (₹6,50,000: commas), sizes (10 ft × 8 ft) and short
// numbers alone. Known gap: spelled-out digits ("nine eight seven ...").

export const PHONE_MASK = '[phone hidden]'

const D = '[0-9\u0966-\u096F\u0C66-\u0C6F]'
const RUN = new RegExp(`\\+?${D}+(?:[ .\\-()]{1,2}${D}+)*`, 'g')
const DIGIT = new RegExp(D, 'g')

function isPhone(run) {
  const groups = run.replace(/^\+/, '').split(/[ .\-()]+/).filter(Boolean)
  const digits = (run.match(DIGIT) || []).length
  if (digits < 10 || digits > 13) return false
  if (groups.length > 4) return false
  return groups.every((group) => group.length >= 2)
}

export function maskPhones(text) {
  if (typeof text !== 'string' || !text) return { text: typeof text === 'string' ? text : '', count: 0 }
  let count = 0
  const masked = text.replace(RUN, (run) => {
    // Keep a trailing separator the run swallowed (e.g. "43210)").
    const trimmed = run.replace(/[ .\-()]+$/, '')
    const tail = run.slice(trimmed.length)
    if (!isPhone(trimmed)) return run
    count += 1
    return PHONE_MASK + tail
  })
  return { text: masked, count }
}

export function hasPhone(text) {
  return maskPhones(text).count > 0
}
