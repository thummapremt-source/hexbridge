export const SITE_URL = 'https://www.hexbridge.in'

export const BID_PACKAGES = [
  { name: 'Starter', bids: 1, price: 250 },
  { name: 'Silver', bids: 3, price: 675 },
  { name: 'Gold', bids: 5, price: 1000 },
  { name: 'Platinum', bids: 10, price: 1800 },
]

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
