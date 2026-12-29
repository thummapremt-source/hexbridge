import Link from 'next/link'
import Logo from './Logo'
import PoweredBySarvam from './sarvam/PoweredBySarvam'
import { readFlags } from '../lib/sarvam/config'

const NAV = [
  ['How it works', '/how-it-works'],
  ['For homeowners', '/for-homeowners'],
  ['For designers', '/for-designers'],
  ['Pricing', '/pricing'],
  ['FAQ', '/faq'],
]

const FOOTER = [
  ['About', '/about'],
  ['Contact', '/contact'],
  ['Terms', '/terms'],
  ['Privacy', '/privacy'],
]

export function CtaButtons({ className = '' }) {
  return (
    <div className={`flex flex-col gap-3 sm:flex-row ${className}`}>
      <Link
        href="/login?mode=signup&role=homeowner"
        className="inline-flex min-h-12 items-center justify-center rounded-xl bg-[#06392f] px-6 py-3 text-center font-bold text-white shadow-lg shadow-[#06392f]/25 ring-2 ring-[#c9a86a] transition hover:bg-[#0b4f40]"
      >
        Post a project — free
      </Link>
      <Link
        href="/login?mode=signup&role=designer"
        className="inline-flex min-h-12 items-center justify-center rounded-xl border border-[#06392f]/20 bg-white px-6 py-3 text-center font-bold text-[#06392f] transition hover:border-[#c9a86a]"
      >
        Join as a designer
      </Link>
    </div>
  )
}

export function PageHero({ eyebrow, title, intro, children }) {
  return (
    <section className="bg-[#06392f] px-4 py-14 text-white sm:px-8 sm:py-20">
      <div className="mx-auto max-w-5xl">
        <p className="text-sm font-bold uppercase tracking-[0.2em] text-[#c9a86a]">{eyebrow}</p>
        <h1 className="mt-4 max-w-3xl text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">{title}</h1>
        <p className="mt-5 max-w-3xl text-lg leading-relaxed text-slate-200">{intro}</p>
        {children}
      </div>
    </section>
  )
}

export function Section({ title, children, tone = 'light' }) {
  return (
    <section className={`px-4 py-12 sm:px-8 sm:py-16 ${tone === 'white' ? 'bg-white' : 'bg-[#e6efea]'}`}>
      <div className="mx-auto max-w-5xl">
        {title ? <h2 className="text-3xl font-semibold tracking-tight text-[#06392f]">{title}</h2> : null}
        <div className={title ? 'mt-6' : ''}>{children}</div>
      </div>
    </section>
  )
}

export default function PublicShell({ children }) {
  return (
    <div className="min-h-screen bg-white text-[#06392f]">
      <header className="sticky top-0 z-40 border-b-2 border-[#c9a86a]/60 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 sm:px-8">
          <Link href="/" className="mr-auto flex items-center gap-2.5 leading-tight" aria-label="HexBridge home">
            <Logo className="h-10 w-10 shrink-0" />
            <span>
              <span className="block text-xl font-bold tracking-tight">HexBridge</span>
              <span className="block text-[11px] font-semibold uppercase tracking-[0.18em] text-[#0b5c4a]">
                Connecting homes &amp; designers
              </span>
            </span>
          </Link>
          <nav aria-label="Public" className="order-3 flex w-full flex-wrap gap-x-5 gap-y-2 text-sm font-semibold text-slate-600 lg:order-2 lg:w-auto">
            {NAV.map(([label, href]) => (
              <Link key={href} href={href} className="py-1 hover:text-[#0b5c4a]">
                {label}
              </Link>
            ))}
          </nav>
          <Link
            href="/login"
            className="order-2 rounded-lg bg-[#06392f] px-4 py-2 text-sm font-bold text-white transition hover:bg-[#0b4f40] hover:ring-2 hover:ring-[#c9a86a] lg:order-3"
          >
            Sign in
          </Link>
        </div>
      </header>

      <main>{children}</main>

      <footer className="bg-[#06392f] px-4 py-12 text-slate-200 sm:px-8">
        <div className="mx-auto grid max-w-6xl gap-10 md:grid-cols-[1.4fr_1fr_1fr]">
          <div>
            <p className="flex items-center gap-2.5 text-xl font-bold text-white">
              <Logo tone="light" className="h-9 w-9 shrink-0" />
              HexBridge
            </p>
            <p className="mt-3 max-w-md leading-relaxed">
              The pay-per-bid interior design marketplace for homeowners and designers across India.
              Homeowners post free. Designers pay only when they bid.
            </p>
          </div>
          <nav aria-label="Explore" className="grid content-start gap-2 text-sm font-semibold">
            <p className="mb-1 text-xs uppercase tracking-[0.18em] text-[#c9a86a]">Explore</p>
            {NAV.map(([label, href]) => (
              <Link key={href} href={href} className="hover:text-white">
                {label}
              </Link>
            ))}
          </nav>
          <nav aria-label="Company" className="grid content-start gap-2 text-sm font-semibold">
            <p className="mb-1 text-xs uppercase tracking-[0.18em] text-[#c9a86a]">Company</p>
            {FOOTER.map(([label, href]) => (
              <Link key={href} href={href} className="hover:text-white">
                {label}
              </Link>
            ))}
            <a
              href="https://www.instagram.com/hexbridge.in/"
              target="_blank"
              rel="noreferrer"
              className="hover:text-white"
            >
              Instagram @hexbridge.in
            </a>
          </nav>
        </div>
        <p className="mx-auto mt-10 max-w-6xl border-t border-[#c9a86a]/40 pt-6 text-sm text-slate-400">
          © {new Date().getFullYear()} HexBridge. Homeowners never pay to post. Designers pay only when they bid.
        </p>
        {readFlags().showPoweredBy && (
          <PoweredBySarvam tone="dark" className="mx-auto mt-3 max-w-6xl" />
        )}
      </footer>
    </div>
  )
}
