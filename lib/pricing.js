// Single source of truth for HexBridge pricing (Phase 2, approved 19 Dec 2026).
// Used by the public pricing page, Buy Bids, Admin display, bid flow and the
// server-side Razorpay order route. Do not duplicate these numbers elsewhere.
//
// Launch model (live on the public site since 19 Dec 2026):
// - Founding Designer launch pricing for the first 3 months.
// - Designers who join during that window keep launch pricing for 6 months
//   from their join date.
// - 2 free credits after profile completion and verification (grant path is
//   in supabase/phase2-pricing-alignment.sql, pending DB approval).

export const LAUNCH_START_DATE = '2026-12-19T00:00:00+05:30'
export const LAUNCH_WINDOW_MONTHS = 3
export const FOUNDING_PRICE_LOCK_MONTHS = 6
export const FREE_CREDITS_ON_VERIFICATION = 2

// Recommended rules not yet explicitly approved by Prem. Kept as named
// constants for the pending decision; not enforced in code yet.
export const PENDING_RULES = {
  maxBidsPerProject: 5,
  paidCreditExpiryMonths: 6,
  creditRefundNoResponseDays: 7,
}

export const CREDIT_PACKAGES = [
  { id: 'starter', name: 'Starter', credits: 10, launchPrice: 499, regularPrice: 1000 },
  { id: 'pro', name: 'Pro', credits: 25, launchPrice: 999, regularPrice: 2250 },
  { id: 'premium', name: 'Premium', credits: 50, launchPrice: 1799, regularPrice: 4000 },
]

export const BID_TIER_COSTS = [
  { id: 'essentials', name: 'Essentials', credits: 1, launchRange: '₹36–₹50' },
  { id: 'premium', name: 'Premium', credits: 2, launchRange: '₹72–₹100' },
  { id: 'luxury', name: 'Luxury', credits: 5, launchRange: '₹180–₹250' },
]

// Stored project_tier values may include the old "economy" label; map it to
// Essentials so UI and credit cost stay consistent without a data migration.
const TIER_ALIASES = {
  economy: 'essentials',
  essential: 'essentials',
  essentials: 'essentials',
  premium: 'premium',
  luxury: 'luxury',
}

export function normalizeTierId(value) {
  if (!value) return 'essentials'
  return TIER_ALIASES[String(value).trim().toLowerCase()] || 'essentials'
}

export function tierForProject(projectTier) {
  const id = normalizeTierId(projectTier)
  return BID_TIER_COSTS.find((tier) => tier.id === id) || BID_TIER_COSTS[0]
}

export function bidCreditCost(projectTier) {
  return tierForProject(projectTier).credits
}

export function tierLabel(projectTier) {
  return tierForProject(projectTier).name
}

export function getPackage(packageId) {
  return CREDIT_PACKAGES.find((pack) => pack.id === packageId) || null
}

function addMonths(date, months) {
  const result = new Date(date)
  result.setMonth(result.getMonth() + months)
  return result
}

export function launchWindowEnd() {
  return addMonths(new Date(LAUNCH_START_DATE), LAUNCH_WINDOW_MONTHS)
}

export function isLaunchWindowOpen(now = new Date()) {
  const start = new Date(LAUNCH_START_DATE)
  return now >= start && now < launchWindowEnd()
}

// A designer who joined (profile created) inside the launch window keeps
// launch pricing for FOUNDING_PRICE_LOCK_MONTHS from their join date.
export function foundingPriceUntil(profileCreatedAt) {
  if (!profileCreatedAt) return null
  const joined = new Date(profileCreatedAt)
  if (Number.isNaN(joined.getTime())) return null
  const start = new Date(LAUNCH_START_DATE)
  if (joined < start || joined >= launchWindowEnd()) return null
  return addMonths(joined, FOUNDING_PRICE_LOCK_MONTHS)
}

export function isLaunchPriceEligible({ now = new Date(), profileCreatedAt = null } = {}) {
  if (isLaunchWindowOpen(now)) return true
  const until = foundingPriceUntil(profileCreatedAt)
  return Boolean(until && now < until)
}

// Price a designer actually pays for a package right now.
export function priceForPackage(pack, options = {}) {
  if (!pack) return null
  return isLaunchPriceEligible(options) ? pack.launchPrice : pack.regularPrice
}

export function packageQuote(packageId, options = {}) {
  const pack = getPackage(packageId)
  if (!pack) return null
  const launch = isLaunchPriceEligible(options)
  const price = launch ? pack.launchPrice : pack.regularPrice
  return {
    packageId: pack.id,
    name: pack.name,
    credits: pack.credits,
    price,
    amountPaise: price * 100,
    launchPrice: pack.launchPrice,
    regularPrice: pack.regularPrice,
    isLaunchPrice: launch,
    perCredit: price / pack.credits,
  }
}

export function formatRupees(amount) {
  return `₹${Number(amount).toLocaleString('en-IN')}`
}

// --- Tier validation (Prem, 19 Dec 2026) ---------------------------------
// Tier is suggested from scope + budget + finish level, never from the
// homeowner's choice alone. A single wardrobe at ₹70–80k is Essentials
// (1 credit), not Luxury. Prem confirmed on 19 Dec 2026 that a villa alone
// is not Luxury either: Luxury requires both a high budget and a
// high-quality finish. Other bands below remain PROVISIONAL until Prem
// confirms them; they are named constants so they can be tuned in one place.
export const TIER_BANDS_PROVISIONAL = true
export const SCOPE_TYPES = [
  { id: 'single_item', name: 'Single item (e.g. one wardrobe, TV unit)' },
  { id: 'one_room', name: 'One room' },
  { id: 'full_home', name: 'Full home' },
  { id: 'commercial', name: 'Commercial space' },
]
export const FINISH_LEVELS = [
  { id: 'standard', name: 'Standard finish' },
  { id: 'premium', name: 'Premium finish / materials' },
  { id: 'luxury', name: 'Luxury finish / imported materials' },
]

export function suggestTier({ scopeType = 'full_home', budgetRupees = 0, finishLevel = 'standard' } = {}) {
  const budget = Number(budgetRupees) || 0
  const finish = FINISH_LEVELS.some((f) => f.id === finishLevel) ? finishLevel : 'standard'
  let tierId = 'essentials'
  let reason = 'Small scope and budget, so this is Essentials work.'

  if (scopeType === 'single_item') {
    // Single-item work is Essentials unless a high finish and a clearly
    // higher budget justify Premium. It is never Luxury on its own.
    if (finish !== 'standard' && budget >= 150000) {
      tierId = 'premium'
      reason = 'Single item, but premium/luxury finish and budget justify Premium.'
    } else {
      reason = 'Single-item / small work is Essentials, so designers pay 1 credit to bid.'
    }
  } else if (scopeType === 'one_room') {
    if (finish === 'luxury' && budget >= 800000) {
      tierId = 'luxury'
      reason = 'One room with luxury finish and a high budget.'
    } else if (budget >= 300000 || (finish !== 'standard' && budget >= 200000)) {
      tierId = 'premium'
      reason = 'One room with premium scope, finish or budget.'
    }
  } else if (scopeType === 'commercial') {
    if (budget >= 3000000 && finish !== 'standard') {
      tierId = 'luxury'
      reason = 'Large commercial scope with high budget and finish.'
    } else if (budget >= 1000000 || finish !== 'standard') {
      tierId = 'premium'
      reason = 'Commercial scope with premium budget or finish.'
    }
  } else {
    // full_home (default). A villa/full home with basic materials is not
    // Luxury at any budget: Luxury needs high budget AND premium finish.
    if (budget >= 2000000 && finish !== 'standard') {
      tierId = 'luxury'
      reason = 'Full home with luxury-level budget and finish.'
    } else if (budget >= 700000 || finish !== 'standard') {
      tierId = 'premium'
      reason = 'Full home with premium budget or finish.'
    }
  }

  const tier = BID_TIER_COSTS.find((t) => t.id === tierId)
  return { tierId, tierName: tier.name, credits: tier.credits, reason, provisional: TIER_BANDS_PROVISIONAL }
}

export function scopeLabel(scopeType) {
  return SCOPE_TYPES.find((s) => s.id === scopeType)?.name || null
}

export function finishLabel(finishLevel) {
  return FINISH_LEVELS.find((f) => f.id === finishLevel)?.name || null
}
