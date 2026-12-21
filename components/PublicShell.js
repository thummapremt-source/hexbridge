import Link from 'next/link'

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
        className="inline-flex min-h-12 items-center justify-center rounded-xl bg-[#d4a843] px-6 py-3 text-center font-bold text-[#1a2a3a] shadow-lg shadow-[#d4a843]/25 transition hover:bg-[#e1b951]"
      >
        Post a project — free
      </Link>
      <Link
        href="/login?mode=signup&role=designer"
        className="inline-flex min-h-12 items-center justify-center rounded-xl border border-[#1a2a3a]/20 bg-white px-6 py-3 text-center font-bold text-[#1a2a3a] transition hover:border-[#d4a843]"
      >
        Join as a designer
      </Link>
    </div>
  )
}

export function PageHero({ eyebrow, title, intro, children }) {
  return (
    <section className="bg-[#1a2a3a] px-4 py-14 text-white sm:px-8 sm:py-20">
      <div className="mx-auto max-w-5xl">
        <p className="text-sm font-bold uppercase tracking-[0.2em] text-[#d4a843]">{eyebrow}</p>
        <h1 className="mt-4 max-w-3xl text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">{title}</h1>
        <p className="mt-5 max-w-3xl text-lg leading-relaxed text-slate-200">{intro}</p>
        {children}
      </div>
    </section>
  )
}

export function Section({ title, children, tone = 'light' }) {
  return (
    <section className={`px-4 py-12 sm:px-8 sm:py-16 ${tone === 'white' ? 'bg-white' : ''}`}>
      <div className="mx-auto max-w-5xl">
        {title ? <h2 className="text-3xl font-semibold tracking-tight text-[#1a2a3a]">{title}</h2> : null}
        <div className={title ? 'mt-6' : ''}>{children}</div>
      </div>
    </section>
  )
}

// variant="pearl" is the homepage look: light green background,
// frosted header and a black pill sign-in. Other pages keep the default.
export default function PublicShell({ children, variant = 'default' }) {
  const pearl = variant === 'pearl'
  return (
    <div className={pearl ? 'min-h-screen bg-[#e8f6dc] text-[#12240a]' : 'min-h-screen bg-[#f3f4f6] text-[#1a2a3a]'}>
      <header
        className={pearl
          ? 'sticky top-0 z-40 border-b border-white/70 bg-white/65 backdrop-blur-xl'
          : 'sticky top-0 z-40 border-b border-black/5 bg-white/95 backdrop-blur'}
      >
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 sm:px-8">
          <Link href="/" className="mr-auto leading-tight" aria-label="HexBridge home">
            <span className="block text-xl font-bold tracking-tight">HexBridge</span>
            <span className={`${pearl ? 'hidden sm:block' : 'block'} text-[11px] font-semibold uppercase tracking-[0.18em] ${pearl ? 'text-[#3b6e1d]' : 'text-[#8c6a22]'}`}>
              Connecting homes &amp; designers
            </span>
          </Link>
          <nav aria-label="Public" className="order-3 flex w-full flex-wrap gap-x-5 gap-y-2 text-sm font-semibold text-slate-600 lg:order-2 lg:w-auto">
            {NAV.map(([label, href]) => (
              <Link key={href} href={href} className={pearl ? 'py-1 hover:text-[#12240a]' : 'py-1 hover:text-[#8c6a22]'}>
                {label}
              </Link>
            ))}
          </nav>
          <Link
            href="/login"
            className={pearl
              ? 'order-2 rounded-full bg-[#050805] px-5 py-2 text-sm font-semibold text-[#ffffff] transition hover:bg-[#234512] lg:order-3'
              : 'order-2 rounded-lg bg-[#1a2a3a] px-4 py-2 text-sm font-bold text-white transition hover:bg-[#243447] lg:order-3'}
          >
            Sign in
          </Link>
        </div>
      </header>

      <main>{children}</main>

      <footer
        className={pearl
          ? 'border-t border-white/80 bg-white/55 px-4 py-12 text-[#3d5230] backdrop-blur-xl sm:px-8'
          : 'bg-[#1a2a3a] px-4 py-12 text-slate-200 sm:px-8'}
      >
        <div className="mx-auto grid max-w-6xl gap-10 md:grid-cols-[1.4fr_1fr_1fr]">
          <div>
            <p className={pearl ? 'text-xl font-bold text-[#12240a]' : 'text-xl font-bold text-white'}>HexBridge</p>
            <p className="mt-3 max-w-md leading-relaxed">
              The pay-per-bid interior design marketplace for homeowners and designers across India.
              Homeowners post free. Designers pay only when they bid.
            </p>
          </div>
          <nav aria-label="Explore" className="grid content-start gap-2 text-sm font-semibold">
            <p className={`mb-1 text-xs uppercase tracking-[0.18em] ${pearl ? 'text-[#3b6e1d]' : 'text-[#d4a843]'}`}>Explore</p>
            {NAV.map(([label, href]) => (
              <Link key={href} href={href} className={pearl ? 'hover:text-[#12240a]' : 'hover:text-white'}>
                {label}
              </Link>
            ))}
          </nav>
          <nav aria-label="Company" className="grid content-start gap-2 text-sm font-semibold">
            <p className={`mb-1 text-xs uppercase tracking-[0.18em] ${pearl ? 'text-[#3b6e1d]' : 'text-[#d4a843]'}`}>Company</p>
            {FOOTER.map(([label, href]) => (
              <Link key={href} href={href} className={pearl ? 'hover:text-[#12240a]' : 'hover:text-white'}>
                {label}
              </Link>
            ))}
            <a
              href="https://www.instagram.com/hexbridge.in/"
              target="_blank"
              rel="noreferrer"
              className={pearl ? 'hover:text-[#12240a]' : 'hover:text-white'}
            >
              Instagram @hexbridge.in
            </a>
          </nav>
        </div>
        <p className={`mx-auto mt-10 max-w-6xl border-t pt-6 text-sm ${pearl ? 'border-[#12240a]/10 text-[#4d6340]' : 'border-white/10 text-slate-400'}`}>
          © {new Date().getFullYear()} HexBridge. Homeowners never pay to post. Designers pay only when they bid.
        </p>
      </footer>
    </div>
  )
}
