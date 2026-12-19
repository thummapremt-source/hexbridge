export const SITE_URL = 'https://www.hexbridge.in'

export const BID_PACKAGES = [
  { name: 'Starter', credits: 10, launchPrice: 499, regularPrice: 1000 },
  { name: 'Pro', credits: 25, launchPrice: 999, regularPrice: 2250 },
  { name: 'Premium', credits: 50, launchPrice: 1799, regularPrice: 4000 },
]

export const BID_TIERS = [
  { name: 'Essentials', credits: 1, launchRange: '₹36–₹50' },
  { name: 'Premium', credits: 2, launchRange: '₹72–₹100' },
  { name: 'Luxury', credits: 5, launchRange: '₹180–₹250' },
]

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

export function formatRupees(amount) {
  return `₹${amount.toLocaleString('en-IN')}`
}
