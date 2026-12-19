import assert from 'node:assert'
import {
  bidCreditCost,
  foundingPriceUntil,
  isLaunchPriceEligible,
  packageQuote,
  suggestTier,
  tierLabel,
} from '../lib/pricing.js'

// Launch window: joined before/during launch
const duringLaunch = new Date('2026-12-20T10:00:00+05:30')
assert.equal(packageQuote('starter', { now: duringLaunch }).price, 499)
assert.equal(packageQuote('pro', { now: duringLaunch }).price, 999)
assert.equal(packageQuote('premium', { now: duringLaunch }).price, 1799)
assert.equal(packageQuote('premium', { now: duringLaunch }).amountPaise, 179900)
assert.equal(packageQuote('starter', { now: duringLaunch }).credits, 10)

// After launch window, no founding eligibility -> regular prices
const afterLaunch = new Date('2027-05-01T10:00:00+05:30')
assert.equal(packageQuote('starter', { now: afterLaunch }).price, 1000)
assert.equal(packageQuote('pro', { now: afterLaunch }).price, 2250)
assert.equal(packageQuote('premium', { now: afterLaunch }).price, 4000)

// Founding member: joined in window, still launch price within 6 months of joining
const joined = '2027-01-15T10:00:00+05:30'
assert.ok(foundingPriceUntil(joined) > afterLaunch)
assert.equal(packageQuote('starter', { now: afterLaunch, profileCreatedAt: joined }).price, 499)
// ...but not after the 6-month lock ends
const afterLock = new Date('2027-08-01T10:00:00+05:30')
assert.equal(packageQuote('starter', { now: afterLock, profileCreatedAt: joined }).price, 1000)
// Joined after launch window -> never founding
assert.equal(foundingPriceUntil('2027-05-01T10:00:00+05:30'), null)
assert.equal(isLaunchPriceEligible({ now: afterLaunch, profileCreatedAt: '2027-05-01' }), false)

// Tier credit costs + legacy Economy alias
assert.equal(bidCreditCost('essentials'), 1)
assert.equal(bidCreditCost('economy'), 1)
assert.equal(bidCreditCost('premium'), 2)
assert.equal(bidCreditCost('luxury'), 5)
assert.equal(bidCreditCost(null), 1)
assert.equal(tierLabel('economy'), 'Essentials')

assert.equal(packageQuote('platinum', { now: duringLaunch }), null)
// Tier suggestion: scope + budget + finish, not homeowner choice alone
assert.equal(suggestTier({ scopeType: 'single_item', budgetRupees: 75000, finishLevel: 'standard' }).tierId, 'essentials')
assert.equal(suggestTier({ scopeType: 'single_item', budgetRupees: 80000, finishLevel: 'premium' }).credits, 1)
assert.equal(suggestTier({ scopeType: 'single_item', budgetRupees: 250000, finishLevel: 'luxury' }).tierId, 'premium')
// Villa rule confirmed by Prem (19 Dec 2026): a villa alone is not Luxury.
// Tier = budget + scope + material/finish quality; Luxury requires both a
// high budget and a high-quality finish.
assert.equal(suggestTier({ scopeType: 'full_home', budgetRupees: 600000, finishLevel: 'standard' }).tierId, 'essentials')
assert.equal(suggestTier({ scopeType: 'full_home', budgetRupees: 600000, finishLevel: 'standard' }).credits, 1)
assert.equal(suggestTier({ scopeType: 'full_home', budgetRupees: 1200000, finishLevel: 'standard' }).tierId, 'premium')
assert.equal(suggestTier({ scopeType: 'full_home', budgetRupees: 1200000, finishLevel: 'standard' }).credits, 2)
assert.equal(suggestTier({ scopeType: 'full_home', budgetRupees: 2500000, finishLevel: 'standard' }).tierId, 'premium')
assert.equal(suggestTier({ scopeType: 'full_home', budgetRupees: 2500000, finishLevel: 'standard' }).credits, 2)
assert.equal(suggestTier({ scopeType: 'full_home', budgetRupees: 2500000, finishLevel: 'premium' }).tierId, 'luxury')
assert.equal(suggestTier({ scopeType: 'full_home', budgetRupees: 2500000, finishLevel: 'luxury' }).tierId, 'luxury')
assert.equal(suggestTier({ scopeType: 'full_home', budgetRupees: 2500000, finishLevel: 'luxury' }).credits, 5)
// Even a higher budget stays Premium with basic materials.
assert.equal(suggestTier({ scopeType: 'full_home', budgetRupees: 3000000, finishLevel: 'standard' }).tierId, 'premium')
assert.equal(suggestTier({ scopeType: 'one_room', budgetRupees: 900000, finishLevel: 'luxury' }).tierId, 'luxury')

console.log('pricing checks passed')
