import Link from 'next/link'

// Header and footer for the green holographic homepage only. Every other
// public page keeps PublicShell, so nothing else changes.

const NAV = [
  ['How it works', '/how-it-works'],
  ['For homeowners', '/for-homeowners'],
  ['Pricing', '/pricing'],
  ['FAQ', '/faq'],
  ['About', '/about'],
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

export function HexMark({ className = 'h-9 w-9' }) {
  return (
    <svg viewBox="0 0 40 40" aria-hidden="true" className={className}>
      <defs>
        <linearGradient id="gh-mark" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#bce29f" />
          <stop offset="0.5" stopColor="#57a02b" />
          <stop offset="1" stopColor="#3b6e1d" />
        </linearGradient>
      </defs>
      <path d="M20 3 35 11.5v17L20 37 5 28.5v-17Z" fill="none" stroke="url(#gh-mark)" strokeWidth="3" strokeLinejoin="round" />
      <path d="M20 11 27.5 15.3v8.4L20 28l-7.5-4.3v-8.4Z" fill="url(#gh-mark)" opacity="0.35" />
    </svg>
  )
}

function Logo() {
  return (
    <Link href="/" className="flex shrink-0 items-center gap-2.5" aria-label="HexBridge home">
      <HexMark />
      <span className="leading-tight">
        <span className="block text-[1.35rem] font-semibold tracking-tight text-[#12240a]">HexBridge</span>
        <span className="hidden text-[10px] font-semibold uppercase tracking-[0.16em] text-[#3b6e1d] sm:block">
          Connecting homes &amp; designers
        </span>
      </span>
    </Link>
  )
}

export default function GreenHomeShell({ children }) {
  return (
    <div className="min-h-screen bg-[#e8f6dc] text-[#12240a]">
      <header className="gh-header sticky top-0 z-40">
        <div className="mx-auto flex max-w-7xl items-center gap-4 px-4 py-3 sm:px-8">
          <Logo />
          <nav aria-label="Public" className="mx-auto hidden items-center gap-7 text-[15px] font-medium text-[#24361a] lg:flex">
            {NAV.map(([label, href]) => (
              <Link key={href} href={href} className="hover:text-[#3b6e1d]">
                {label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2 lg:ml-0">
            <Link href="/login" className="hidden px-3 py-2 text-[15px] font-medium text-[#24361a] hover:text-[#3b6e1d] sm:inline-flex">
              Sign in
            </Link>
            <Link href="/for-designers" className="gh-btn gh-btn-outline hidden md:inline-flex">
              For designers
            </Link>
            <Link href={SIGNUP_HOMEOWNER} className="gh-btn gh-btn-dark gh-btn-sm">
              Post a project <Arrow />
            </Link>
          </div>
        </div>
        <nav aria-label="Public mobile" className="gh-scroll flex gap-1 overflow-x-auto px-2 pb-1.5 text-sm font-medium text-[#24361a] lg:hidden">
          <Link href="/login" className="shrink-0 px-2 py-3 sm:hidden">Sign in</Link>
          <Link href="/for-designers" className="shrink-0 px-2 py-3 md:hidden">For designers</Link>
          {NAV.map(([label, href]) => (
            <Link key={href} href={href} className="shrink-0 px-2 py-3">
              {label}
            </Link>
          ))}
        </nav>
      </header>

      <main>{children}</main>

      <footer className="gh-footer px-4 py-8 sm:px-8">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <Logo />
          <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-2 text-sm font-medium text-[#24361a]">
            {FOOTER.map(([label, href]) => (
              <Link key={href} href={href} className="hover:text-[#3b6e1d]">
                {label}
              </Link>
            ))}
          </nav>
          <a
            href="https://www.instagram.com/hexbridge.in/"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 text-sm font-medium text-[#24361a] hover:text-[#3b6e1d]"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8">
              <rect x="3" y="3" width="18" height="18" rx="5" />
              <circle cx="12" cy="12" r="4" />
              <circle cx="17.5" cy="6.5" r="1" fill="currentColor" />
            </svg>
            Instagram @hexbridge.in
          </a>
        </div>
        <p className="mx-auto mt-6 max-w-7xl border-t border-[#12240a]/10 pt-5 text-sm text-[#4d6340]">
          © {new Date().getFullYear()} HexBridge. The pay-per-bid interior design marketplace across India. Homeowners never pay
          to post. Designers pay only when they bid.
        </p>
      </footer>
    </div>
  )
}
