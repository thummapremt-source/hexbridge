import Link from 'next/link'
import { Inter, Manrope } from 'next/font/google'

// Header and footer for the homepage only. Every other public page keeps
// PublicShell, so nothing else changes.
// Fonts are self-hosted by next/font at build time: no browser requests to
// Google, so the Content-Security-Policy (font-src 'self') is unchanged.

const display = Manrope({ subsets: ['latin', 'latin-ext'], display: 'swap', variable: '--gh-font-display' })
const body = Inter({ subsets: ['latin', 'latin-ext'], display: 'swap', variable: '--gh-font-body' })

const NAV = [
  ['How it works', '/how-it-works'],
  ['For homeowners', '/for-homeowners'],
  ['For designers', '/for-designers'],
  ['Pricing', '/pricing'],
  ['FAQ', '/faq'],
]

const FOOTER = [
  ['About', '/about'],
  ['How it works', '/how-it-works'],
  ['Pricing', '/pricing'],
  ['FAQ', '/faq'],
  ['Contact', '/contact'],
  ['Terms', '/terms'],
  ['Privacy', '/privacy'],
]

export const SIGNUP_HOMEOWNER = '/login?mode=signup&role=homeowner'
export const SIGNUP_DESIGNER = '/login?mode=signup&role=designer'

export function Arrow({ className = 'h-4 w-4' }) {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 10h12M11 5l5 5-5 5" />
    </svg>
  )
}

// The HexBridge mark in solid brand colours.
export function HexMark({ className = 'h-8 w-8', tone = 'light' }) {
  const outer = tone === 'dark' ? '#c9d4ee' : '#263a66'
  const inner = tone === 'dark' ? '#86c65c' : '#4f9a2a'
  return (
    <svg viewBox="0 0 40 40" aria-hidden="true" className={className}>
      <path d="M20 3 35 11.5v17L20 37 5 28.5v-17Z" fill="none" stroke={outer} strokeWidth="3.2" strokeLinejoin="round" />
      <path d="M20 12.5 26.5 16.2v7.6L20 27.5l-6.5-3.7v-7.6Z" fill={inner} />
    </svg>
  )
}

function Logo({ tone = 'light' }) {
  return (
    <Link href="/" className="flex shrink-0 items-center gap-2.5" aria-label="HexBridge home">
      <HexMark tone={tone} />
      <span className="leading-tight">
        <span className={`gh-display block text-[1.3rem] font-extrabold tracking-tight ${tone === 'dark' ? 'gh-logo-on-dark' : 'text-[#263a66]'}`}>
          HexBridge
        </span>
        <span className={`hidden text-[10px] font-semibold uppercase tracking-[0.16em] sm:block ${tone === 'dark' ? 'text-[#c9d4ee]' : 'text-[#3b5791]'}`}>
          Connecting homes &amp; designers
        </span>
      </span>
    </Link>
  )
}

export default function GreenHomeShell({ children }) {
  return (
    <div className={`gh-shell min-h-screen ${display.variable} ${body.variable}`}>
      <header className="gh-header sticky top-0 z-40">
        <div className="mx-auto flex max-w-7xl items-center gap-4 px-4 py-3 sm:px-8">
          <Logo />
          <nav aria-label="Public" className="mx-auto hidden items-center gap-8 text-[15px] font-medium lg:flex">
            {NAV.map(([label, href]) => (
              <Link key={href} href={href} className="gh-nav-link">
                {label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2 lg:ml-0">
            <Link href="/login" className="gh-nav-link hidden px-3 py-2 text-[15px] font-semibold sm:inline-flex">
              Sign in
            </Link>
            <Link href={SIGNUP_HOMEOWNER} className="gh-btn gh-btn-primary gh-btn-sm">
              Post a project <Arrow />
            </Link>
          </div>
        </div>
        <nav aria-label="Public mobile" className="gh-scroll flex gap-1 overflow-x-auto border-t border-[#e2e6ef] px-2 text-sm font-medium lg:hidden">
          <Link href="/login" className="gh-nav-link shrink-0 px-2.5 py-3 font-semibold sm:hidden">Sign in</Link>
          {NAV.map(([label, href]) => (
            <Link key={href} href={href} className="gh-nav-link shrink-0 px-2.5 py-3">
              {label}
            </Link>
          ))}
        </nav>
      </header>

      <main>{children}</main>

      <footer className="gh-footer px-4 pb-10 sm:px-8">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 border-t border-[#c9d4ee]/15 pt-10 lg:flex-row lg:items-center lg:justify-between">
          <Logo tone="dark" />
          <nav aria-label="Footer" className="flex flex-wrap gap-x-6 text-sm font-medium">
            {FOOTER.map(([label, href]) => (
              <Link key={href} href={href} className="inline-block py-3">
                {label}
              </Link>
            ))}
          </nav>
          <a
            href="https://www.instagram.com/hexbridge.in/"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 py-3 text-sm font-medium"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8">
              <rect x="3" y="3" width="18" height="18" rx="5" />
              <circle cx="12" cy="12" r="4" />
              <circle cx="17.5" cy="6.5" r="1" fill="currentColor" />
            </svg>
            Instagram @hexbridge.in
          </a>
        </div>
        <p className="mx-auto mt-8 max-w-7xl text-sm text-[#c9d4ee]/80">
          © {new Date().getFullYear()} HexBridge. The pay-per-bid interior design marketplace across India. Homeowners never pay
          to post. Designers pay only when they bid.
        </p>
      </footer>
    </div>
  )
}
