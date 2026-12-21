import Link from 'next/link'
import './green-home.css'
import GreenHomeShell, { Arrow, HexMark, SIGNUP_DESIGNER, SIGNUP_HOMEOWNER } from '../components/GreenHomeShell'
import { HomePicture } from '../components/GreenHomeArt'
import { HAS_HOME_PHOTOS } from '../lib/homePhotos'
import { BID_PACKAGES, BID_TIERS, FOUNDER_STORY, formatRupees, publicMetadata } from '../lib/publicSite'
import { FREE_CREDITS_ON_VERIFICATION } from '../lib/pricing'
import { PROJECT_TYPES } from '../lib/projectTypes'

export const metadata = publicMetadata({
  title: 'HexBridge | Interior Design Marketplace Across India',
  description:
    'HexBridge is the pay-per-bid interior design marketplace for homeowners and designers across India. Homeowners post projects free; designers pay Bid Credits only when they quote.',
  path: '/',
})

// Every statement below describes how HexBridge works today.
// No invented numbers, ratings, designers, projects, cities or reviews.

const SPACES = [
  { kind: 'living', title: 'Living room', note: 'Sofa wall, TV unit, false ceiling' },
  { kind: 'kitchen', title: 'Modular kitchen', note: 'Cabinets, counters and storage' },
  { kind: 'bedroom', title: 'Bedroom', note: 'Bed wall, wardrobes and lighting' },
  { kind: 'wardrobe', title: 'Wardrobes & storage', note: 'Single-item work is welcome' },
  { kind: 'home', title: 'Full home', note: '1 BHK to 5+ BHK interiors' },
]

const STEPS = [
  {
    icon: 'post',
    title: 'Post your project',
    body: 'Share your BHK size, style, location and floor plan. Posting is always free.',
  },
  {
    icon: 'people',
    title: 'Verified designers bid',
    body: 'Designers choose the projects they want and use Bid Credits to send you a quote.',
  },
  {
    icon: 'hex',
    title: 'Compare and choose',
    body: 'Compare the bids and accept the one that fits. Messaging opens after you accept.',
  },
]

const BRIEF_EXAMPLES = [
  { kind: 'living', quote: '“Light colours, premium finish”', note: 'Say how you want it to feel' },
  { kind: 'kitchen', quote: '“Kitchen 10 ft × 8 ft”', note: 'Add sizes if you have them' },
  { kind: 'bedroom', quote: '“Wardrobes in three bedrooms”', note: 'List every room or item' },
]

function StepIcon({ name }) {
  const common = {
    viewBox: '0 0 48 48',
    className: 'h-12 w-12',
    fill: 'none',
    stroke: '#3b6e1d',
    strokeWidth: 2,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': true,
  }
  if (name === 'post') {
    return (
      <svg {...common}>
        <path d="M14 6h14l8 8v26a2 2 0 0 1-2 2H14a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2Z" />
        <path d="M28 6v8h8M24 22v12M18 28h12" stroke="#57a02b" />
      </svg>
    )
  }
  if (name === 'people') {
    return (
      <svg {...common}>
        <circle cx="24" cy="15" r="6" />
        <circle cx="12" cy="19" r="4.5" stroke="#57a02b" />
        <circle cx="36" cy="19" r="4.5" stroke="#57a02b" />
        <path d="M14 38c0-6 4.5-10 10-10s10 4 10 10" />
        <path d="M4 36c0-4.5 3.2-7.5 8-7.5M44 36c0-4.5-3.2-7.5-8-7.5" stroke="#57a02b" />
      </svg>
    )
  }
  return (
    <svg {...common}>
      <path d="M24 4 41 14v20L24 44 7 34V14Z" />
      <path d="m17 24 5 5 9-10" stroke="#57a02b" />
    </svg>
  )
}

function Check() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className="h-4 w-4 shrink-0 text-[#3b6e1d]" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="m4 10.5 4 4 8-9" />
    </svg>
  )
}

function SectionHead({ eyebrow, title, link }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="gh-eyebrow">{eyebrow}</p>
        <h2 className="mt-2 text-3xl font-semibold tracking-tight sm:text-[2.1rem]">{title}</h2>
      </div>
      {link ? (
        <Link href={link.href} className="gh-more">
          {link.label} <Arrow />
        </Link>
      ) : null}
    </div>
  )
}

export default function Home() {
  return (
    <GreenHomeShell>
      <div className="gh-home">
        {/* Hero */}
        <section className="px-4 pb-12 pt-10 sm:px-8 lg:pb-16 lg:pt-14">
          <div className="mx-auto grid max-w-7xl items-center gap-12 lg:grid-cols-[1fr_1.02fr]">
            <div>
              <p className="gh-chip">
                <span className="gh-orb-dot" aria-hidden="true" />
                Pay-per-bid interior design marketplace · Across India
              </p>
              <h1 className="mt-7 text-[3.7rem] font-semibold leading-[0.92] tracking-[-0.045em] sm:text-[6rem] xl:text-[7.4rem]">
                Your home
                <br />
                <span className="gh-holo-text">reimagined.</span>
              </h1>
              <p className="gh-muted mt-7 max-w-xl text-lg leading-relaxed sm:text-xl">
                Post your project free. Verified designers quote on it.
                <br className="hidden sm:block" /> Compare their bids, all in one place.
              </p>
              <div className="mt-9 flex flex-col gap-3 sm:flex-row">
                <Link href={SIGNUP_HOMEOWNER} className="gh-btn gh-btn-dark gh-btn-lg">
                  Post a project — it&apos;s free <Arrow className="h-5 w-5" />
                </Link>
                <Link href={SIGNUP_DESIGNER} className="gh-btn gh-btn-glass gh-btn-lg">
                  <span className="gh-ring-icon" aria-hidden="true"><Arrow className="h-3.5 w-3.5" /></span>
                  Join as a designer
                </Link>
              </div>
              <ul className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-3 text-sm font-medium text-[#24361a]">
                <li className="flex items-center gap-2"><Check /> ₹0 to post</li>
                <li aria-hidden="true" className="hidden h-5 w-px bg-[#12240a]/15 sm:block" />
                <li className="flex items-center gap-2"><Check /> Verified designers</li>
                <li aria-hidden="true" className="hidden h-5 w-px bg-[#12240a]/15 sm:block" />
                <li className="flex items-center gap-2"><Check /> Messaging after you accept</li>
              </ul>
            </div>

            <div className="relative mx-auto w-full max-w-[34rem] lg:max-w-none">
              <div className="gh-halo -bottom-10 -left-10 h-64 w-64" aria-hidden="true" />
              <div className="gh-arch relative mx-auto aspect-[4/5] w-[84%] sm:w-[80%]">
                <HomePicture slot="hero" hero sizes="(min-width: 1024px) 38vw, 84vw" />
              </div>
              <div className="gh-orb absolute -right-4 top-[20%] h-40 w-40 sm:-right-8 sm:h-64 sm:w-64" aria-hidden="true" />

              <div className="gh-glass gh-float absolute right-[2%] top-[3%] w-[11.5rem] rounded-2xl p-3.5 sm:w-[12.5rem]">
                <div className="flex items-center gap-2.5">
                  <span className="gh-orb-dot gh-orb-dot-lg" aria-hidden="true" />
                  <p className="font-semibold">Free to post</p>
                </div>
                <p className="gh-muted mt-1.5 text-sm leading-snug">Homeowners never pay to post.</p>
                <span className="gh-bar mt-2.5" aria-hidden="true" />
              </div>

              <div className="gh-glass gh-float-late absolute -right-2 top-[52%] hidden w-[12.5rem] rounded-2xl p-3.5 sm:block lg:-right-6">
                <div className="flex items-center gap-2.5">
                  <span className="gh-icon-tile" aria-hidden="true"><HexMark className="h-6 w-6" /></span>
                  <p className="text-sm font-semibold leading-tight">Verified designers</p>
                </div>
                <p className="gh-muted mt-1.5 text-sm leading-snug">Verified before they can bid.</p>
              </div>

              <div className="gh-glass gh-float absolute -left-1 bottom-[16%] w-[11.5rem] rounded-2xl p-3.5 sm:-left-6 sm:w-[12rem]">
                <p className="font-semibold">Post once</p>
                <p className="gh-muted mt-1 flex items-end justify-between gap-2 text-sm leading-snug">
                  Designers who want the work quote you.
                  <Arrow className="h-4 w-4 shrink-0 text-[#12240a]" />
                </p>
              </div>

              <div className="gh-glass gh-float-late absolute -bottom-3 right-[10%] hidden w-[13rem] rounded-2xl p-3.5 sm:block">
                <p className="text-sm font-semibold">Your inbox stays closed</p>
                <p className="gh-muted mt-1 text-sm leading-snug">Messaging opens after you accept a bid.</p>
              </div>
            </div>
          </div>
        </section>

        {/* Fact strip */}
        <div className="gh-strip px-4 sm:px-8">
          <div className="mx-auto flex max-w-7xl flex-col gap-3 py-4 lg:flex-row lg:items-center lg:justify-between">
            <p className="text-sm text-[#24361a]">
              <span className="gh-eyebrow mr-3">Across India</span>
              Select your state and town or city. Designers bid within their service areas.
            </p>
            <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm font-medium text-[#24361a]">
              <li className="flex items-center gap-2"><Check /> Free for homeowners</li>
              <li className="flex items-center gap-2"><Check /> Pay per bid for designers</li>
              <li className="flex items-center gap-2"><Check /> No monthly subscription</li>
            </ul>
          </div>
        </div>

        {/* Spaces */}
        <section className="px-4 py-12 sm:px-8 sm:py-14">
          <div className="mx-auto max-w-7xl">
            <SectionHead eyebrow="Explore by space" title="Every room, in one brief." link={{ href: '/for-homeowners', label: 'For homeowners' }} />
            <ul className="gh-scroll mt-7 flex gap-4 overflow-x-auto pb-2 lg:grid lg:grid-cols-5 lg:overflow-visible">
              {SPACES.map((space) => (
                <li key={space.kind} className="flex w-[15.5rem] shrink-0 lg:w-auto">
                  <Link href={SIGNUP_HOMEOWNER} className="gh-space group flex w-full flex-col">
                    <div className="relative aspect-[4/3] overflow-hidden">
                      <HomePicture slot={space.kind} uid={`space-${space.kind}`} sizes="(min-width: 1024px) 20vw, 248px" />
                    </div>
                    <div className="flex flex-1 items-center justify-between gap-3 px-4 py-3">
                      <div>
                        <p className="font-semibold">{space.title}</p>
                        <p className="gh-muted text-sm">{space.note}</p>
                      </div>
                      <span className="gh-ring-icon shrink-0 transition group-hover:translate-x-0.5" aria-hidden="true"><Arrow className="h-3.5 w-3.5" /></span>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
            <p className="gh-muted mt-5 text-sm">
              Project sizes: {PROJECT_TYPES.map((t) => t.label).join(' · ')}. Pictures are for inspiration, not HexBridge projects.
            </p>
          </div>
        </section>

        {/* Three steps */}
        <section className="gh-band px-4 py-12 sm:px-8 sm:py-14">
          <div className="mx-auto grid max-w-7xl items-center gap-8 lg:grid-cols-[0.85fr_2fr]">
            <div>
              <p className="gh-eyebrow">How HexBridge works</p>
              <h2 className="mt-2 text-3xl font-semibold leading-tight tracking-tight sm:text-[2.1rem]">
                From idea to interiors,
                <br /> in three simple steps.
              </h2>
              <p className="gh-muted mt-3 leading-relaxed">Free for homeowners. No monthly subscription for designers.</p>
              <Link href="/how-it-works" className="gh-more mt-4">
                See how it works <Arrow />
              </Link>
            </div>
            <ol className="grid gap-4 md:grid-cols-3">
              {STEPS.map((step, index) => (
                <li key={step.title} className="gh-glass relative rounded-3xl p-6 text-center">
                  <span className="gh-step-number" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
                  <div className="mt-2 flex justify-center"><StepIcon name={step.icon} /></div>
                  <h3 className="mt-3 text-lg font-semibold">{step.title}</h3>
                  <p className="gh-muted mt-2 text-sm leading-relaxed">{step.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Inspiration */}
        <section className="px-4 py-12 sm:px-8 sm:py-14">
          <div className="mx-auto max-w-7xl">
            <SectionHead eyebrow="Real inspiration" title="It starts with a clear brief." link={{ href: '/how-it-works', label: 'How to post' }} />
            <ul className="mt-7 grid gap-4 md:grid-cols-3">
              {BRIEF_EXAMPLES.map((item, index) => (
                <li key={item.kind} className="gh-feature relative aspect-[16/10] overflow-hidden rounded-3xl">
                  <HomePicture slot={item.kind} uid={`brief-${item.kind}`} sizes="(min-width: 768px) 33vw, 100vw" />
                  <div className="gh-feature-shade absolute inset-0" aria-hidden="true" />
                  {index === 0 ? <p className="gh-tag absolute left-4 top-4">{HAS_HOME_PHOTOS ? 'Brief examples' : 'Brief examples · Illustrations'}</p> : null}
                  <div className="absolute inset-x-4 bottom-4 text-white">
                    <p className="text-lg font-semibold leading-tight">{item.quote}</p>
                    <p className="text-sm text-white/90">{item.note}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Designers */}
        <section className="px-4 pb-12 sm:px-8 sm:pb-14">
          <div className="mx-auto grid max-w-7xl gap-6 lg:grid-cols-[0.8fr_2.1fr_1.35fr]">
            <div className="self-center">
              <p className="gh-eyebrow">For designers</p>
              <h2 className="mt-2 text-3xl font-semibold leading-tight tracking-tight">Pay per bid, not per month.</h2>
              <p className="gh-muted mt-3 text-sm leading-relaxed">
                Founding Designer launch pricing runs for the first 3 months. Join in that window and keep it for 6 months, plus{' '}
                {FREE_CREDITS_ON_VERIFICATION} free credits once your profile is complete and verified.
              </p>
              <Link href="/for-designers" className="gh-more mt-4">
                How it works for designers <Arrow />
              </Link>
            </div>

            <div>
              <ul className="grid gap-3 sm:grid-cols-3">
                {BID_PACKAGES.map((pack) => (
                  <li key={pack.id} className="gh-glass flex flex-col rounded-3xl p-5">
                    <div className="flex items-center gap-3">
                      <span className="gh-icon-tile" aria-hidden="true"><HexMark className="h-6 w-6" /></span>
                      <div>
                        <p className="font-semibold">{pack.name}</p>
                        <p className="gh-muted text-xs">{pack.credits} Bid Credits</p>
                      </div>
                    </div>
                    <p className="mt-4 text-3xl font-semibold tracking-tight">{formatRupees(pack.launchPrice)}</p>
                    <p className="gh-muted text-xs">
                      Regular price <s>{formatRupees(pack.regularPrice)}</s>
                    </p>
                    <p className="gh-muted text-xs">About {formatRupees(Math.round(pack.launchPrice / pack.credits))} per credit at launch</p>
                    <Link href={SIGNUP_DESIGNER} className="gh-btn gh-btn-outline gh-btn-xs mt-4 self-start">
                      Join as a designer
                    </Link>
                  </li>
                ))}
              </ul>
              <p className="gh-muted mt-3 text-xs leading-relaxed">
                Cost per bid: {BID_TIERS.map((t) => `${t.name} ${t.credits} credit${t.credits === 1 ? '' : 's'} (about ${t.launchRange} at launch)`).join(', ')}.
                The exact rupee value depends on the pack you buy.{' '}
                <Link href="/pricing" className="font-semibold text-[#12240a] underline decoration-[#86c65c] underline-offset-2">
                  Pricing details
                </Link>
              </p>
            </div>

            <figure className="gh-holo-card rounded-3xl p-6">
              <p className="gh-eyebrow">Why HexBridge exists</p>
              <blockquote className="mt-3 text-[0.95rem] leading-relaxed text-[#12240a]">“{FOUNDER_STORY}”</blockquote>
              <figcaption className="mt-4 flex items-center gap-2 text-sm font-semibold">
                <HexMark className="h-5 w-5" /> Prem, Founder, HexBridge
              </figcaption>
              <Link href="/about" className="gh-more mt-3 text-sm">
                Read our story <Arrow />
              </Link>
            </figure>
          </div>
        </section>

        {/* CTA */}
        <section className="px-4 pb-14 sm:px-8">
          <div className="gh-cta relative mx-auto max-w-7xl overflow-hidden rounded-[2.5rem] px-6 py-14 text-center sm:py-16">
            <svg className="gh-waves" viewBox="0 0 1200 400" preserveAspectRatio="none" aria-hidden="true">
              <defs>
                <linearGradient id="gh-wave-a" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0" stopColor="#bce29f" />
                  <stop offset="0.5" stopColor="#ffffff" />
                  <stop offset="1" stopColor="#86c65c" />
                </linearGradient>
                <linearGradient id="gh-wave-b" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0" stopColor="#ffffff" />
                  <stop offset="0.5" stopColor="#57a02b" />
                  <stop offset="1" stopColor="#e8f6dc" />
                </linearGradient>
              </defs>
              <path d="M-50 300 C 200 150, 420 380, 650 230 S 1050 80, 1260 220" stroke="url(#gh-wave-a)" strokeWidth="90" fill="none" opacity="0.75" />
              <path d="M-50 120 C 220 260, 480 40, 720 150 S 1080 330, 1260 120" stroke="url(#gh-wave-b)" strokeWidth="50" fill="none" opacity="0.4" />
              <path d="M-50 380 C 300 300, 600 420, 1260 330" stroke="#ffffff" strokeWidth="40" fill="none" opacity="0.6" />
            </svg>
            <div className="relative">
              <h2 className="text-3xl font-semibold tracking-tight sm:text-5xl">Ready to reimagine your home?</h2>
              <p className="gh-muted mx-auto mt-3 max-w-xl text-base sm:text-lg">
                Post your project free and compare bids from verified designers across India.
              </p>
              <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
                <Link href={SIGNUP_HOMEOWNER} className="gh-btn gh-btn-dark gh-btn-lg">
                  Post a project — it&apos;s free <Arrow className="h-5 w-5" />
                </Link>
                <Link href={SIGNUP_DESIGNER} className="gh-btn gh-btn-glass gh-btn-lg">
                  Join as a designer
                </Link>
              </div>
              <p className="gh-muted mt-4 text-sm">Free to post. Messaging opens only after you accept a bid.</p>
            </div>
          </div>
        </section>
      </div>
    </GreenHomeShell>
  )
}
