import { BID_TIER_COSTS, CREDIT_PACKAGES, formatRupees } from './pricing'

export const SITE_URL = 'https://www.hexbridge.in'

// Pricing lives in lib/pricing.js (single source of truth). These aliases
// keep existing public-page imports working.
export const BID_PACKAGES = CREDIT_PACKAGES
export const BID_TIERS = BID_TIER_COSTS
export { formatRupees }

export const FOUNDER_STORY =
  'I am an interior designer. After graduation, I sat at home for almost a year waiting for my first site. I had the skill, but I had no way to reach homeowners. Many new designers face the same gap after college, while homeowners struggle to find a designer they can trust. HexBridge is built to close that gap.'

export function publicMetadata({ title, description, path }) {
  const socialTitle = title.includes('HexBridge') ? title : `${title} | HexBridge`
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      title: socialTitle,
      description,
      url: path,
      siteName: 'HexBridge',
      locale: 'en_IN',
      type: 'website',
    },
    twitter: {
      card: 'summary',
      title: socialTitle,
      description,
    },
  }
}
