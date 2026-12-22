import './globals.css'
import { SITE_URL } from '../lib/publicSite'

export const metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: 'HexBridge - Connecting Homes & Designers',
    template: '%s | HexBridge',
  },
  description:
    'HexBridge is the pay-per-bid interior design marketplace for homeowners and designers across India. Homeowners post for free; designers pay only when they bid.',
  openGraph: {
    title: 'HexBridge - Connecting Homes & Designers',
    description:
      'Homeowners post interior design projects for free. Designers use Bid Credits only when they quote.',
    url: '/',
    siteName: 'HexBridge',
    locale: 'en_IN',
    type: 'website',
  },
  twitter: {
    card: 'summary',
    title: 'HexBridge - Connecting Homes & Designers',
    description:
      'Homeowners post interior design projects for free. Designers use Bid Credits only when they quote.',
  },
  robots: { index: true, follow: true },
  icons: { icon: '/icon.svg' },
}

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#06392f',
}

export default function RootLayout({ children }) {
  return (
    <html lang="en-IN">
      <body>{children}</body>
    </html>
  )
}
