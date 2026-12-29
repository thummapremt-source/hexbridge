// Structured suggestions from a voice brief. Pure; safe for client and
// server. Only these fields can ever be suggested, and each one must be
// confirmed by the homeowner before it fills the form. There is no budget
// field and no tier: the tier is always worked out from scope + finish.
import { FINISH_LEVELS, SCOPE_TYPES } from '../pricing.js'
import { PROJECT_TYPES } from '../projectTypes.js'
import { INDIAN_STATES } from '../indianStates.js'
import { maskPhones } from './phone.js'

export const SUGGESTION_FIELDS = Object.freeze([
  { key: 'home_size', label: 'Home size', formField: 'project_type' },
  { key: 'rooms', label: 'Rooms and sizes', formField: 'measurements' },
  { key: 'scope_type', label: 'Work needed', formField: 'scope_type' },
  { key: 'finish_level', label: 'Finish', formField: 'finish_level' },
  { key: 'state', label: 'State', formField: 'state' },
  { key: 'city_area', label: 'Town or city', formField: 'mandal' },
  { key: 'timeline_days', label: 'Timeline', formField: 'timeline_days' },
])

const clean = (value, max = 300) => maskPhones(String(value || '')).text.replace(/\s+/g, ' ').trim().slice(0, max)

// Drops anything unknown (budget, tier, credits, price...) and any value
// that is not one of the form's own options.
export function sanitiseSuggestions(raw) {
  const input = raw && typeof raw === 'object' ? raw : {}
  const out = {}
  if (PROJECT_TYPES.some((t) => t.value === input.home_size)) out.home_size = input.home_size
  if (SCOPE_TYPES.some((s) => s.id === input.scope_type)) out.scope_type = input.scope_type
  if (FINISH_LEVELS.some((f) => f.id === input.finish_level)) out.finish_level = input.finish_level
  if (INDIAN_STATES.includes(input.state)) out.state = input.state
  const rooms = clean(input.rooms, 600)
  if (rooms) out.rooms = rooms
  const city = clean(input.city_area, 80)
  if (city) out.city_area = city
  const days = Math.round(Number(input.timeline_days))
  if (Number.isFinite(days) && days >= 1 && days <= 365) out.timeline_days = days
  return out
}

export function suggestionDisplay(key, value) {
  if (key === 'home_size') return PROJECT_TYPES.find((t) => t.value === value)?.label || String(value)
  if (key === 'scope_type') return SCOPE_TYPES.find((s) => s.id === value)?.name || String(value)
  if (key === 'finish_level') return FINISH_LEVELS.find((f) => f.id === value)?.name || String(value)
  if (key === 'timeline_days') return `${value} days`
  return String(value)
}
