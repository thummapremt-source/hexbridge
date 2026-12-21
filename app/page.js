import Link from 'next/link'
import './green-home.css'
import GreenHomeShell, { Arrow, HexMark, SIGNUP_DESIGNER, SIGNUP_HOMEOWNER } from '../components/GreenHomeShell'
import { BridgeVisual, ChatIcon, DesignerIcon, HomeIcon, QuoteIcon, ShieldIcon, SpaceIcon } from '../components/GreenHomeVisual'
import { BID_PACKAGES, BID_TIERS, FOUNDER_STORY, formatRupees, publicMetadata } from '../lib/publicSite'
import { FREE_CREDITS_ON_VERIFICATION } from '../lib/pricing'
import { PROJECT_TYPES } from '../lib/projectTypes'
import { faqsByQuestion } from '../lib/faqs'

export const metadata = publicMetadata({
  title: 'HexBridge | Interior Design Marketplace Across India',
  description:
    'HexBridge is the pay-per-bid interior design marketplace for homeowners and designers across India. Homeowners post projects free; designers pay Bid Credits only when they quote.',
  path: '/',
})

// Every statement below describes how HexBridge works today.
// No invented numbers, ratings, designers, projects, cities or reviews,
// and no room photos: HexBridge is a marketplace, not a design firm.

const PATHS = [
  {
    key: 'homeowner',
    Icon: HomeIcon,
    eyebrow: 'For homeowners',
    title: 'Post once, compare every bid.',
    points: [
      'Post your project free, once',
      'Compare bids from verified designers',
      'Messaging opens only after you accept a bid',
    ],
    cta: { href: SIGNUP_HOMEOWNER, label: 'Post a project — free' },
    more: { href: '/for-homeowners', label: 'How it works for homeowners' },
  },
  {
    key: 'designer',
    Icon: DesignerIcon,
    eyebrow: 'For designers',
    title: 'Pay per bid, not per month.',
    points: [
      'No monthly subscription',
      'Bid with credits on the projects you choose',
      `${FREE_CREDITS_ON_VERIFICATION} free credits once your profile is verified`,
    ],
    cta: { href: SIGNUP_DESIGNER, label: 'Join as a designer' },
    more: { href: '/for-designers', label: 'How it works for designers' },
  },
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

const SPACES = [
  { kind: 'living', title: 'Living room', note: 'Sofa wall, TV unit, false ceiling' },
  { kind: 'kitchen', title: 'Modular kitchen', note: 'Cabinets, counters and storage' },
  { kind: 'bedroom', title: 'Bedroom', note: 'Bed wall, wardrobes and lighting' },
  { kind: 'wardrobe', title: 'Wardrobes & storage', note: 'Single-item work is welcome' },
  { kind: 'home', title: 'Full home', note: '1 BHK to 5+ BHK interiors' },
]

const BRIEF_EXAMPLES = [
  { quote: '“Light colours, premium finish”', note: 'Say how you want it to feel' },
  { quote: '“Kitchen 10 ft × 8 ft”', note: 'Add sizes if you have them' },
  { quote: '“Wardrobes in three bedrooms”', note: 'List every room or item' },
]

const HOME_FAQS = faqsByQuestion([
  'Does it cost anything for homeowners?',
  'Is HexBridge the contractor for my project?',
  'How many bids will my project receive?',
  'Does buying Bid Credits guarantee work?',
])

function StepIcon({ name }) {
  const common = {
    viewBox: '0 0 48 48',
    className: 'h-11 w-11',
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

function Check({ className = 'h-4 w-4' }) {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className={`${className} shrink-0 text-[#3b6e1d]`} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="m4 10.5 4 4 8-9" />
    </svg>
  )
}

function SectionHead({ eyebrow, title, intro, link, id }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-2xl">
        <p className="gh-eyebrow">{eyebrow}</p>
        <h2 id={id} className="mt-2 text-3xl font-semibold tracking-tight sm:text-[2.25rem] sm:leading-tight">{title}</h2>
        {intro ? <p className="gh-muted mt-3 leading-relaxed">{intro}</p> : null}
      </div>
      {link ? (
        <Link href={link.href} className="gh-more">
          {link.label} <Arrow />
        </Link>
      ) : null}
    </div>
  )
}

function HeroCard({ Icon, title, body, className, bar = false }) {
  return (
    <div className={`gh-glass absolute w-[12.5rem] rounded-2xl p-4 sm:w-[13.5rem] ${className}`}>
      <div className="flex items-center gap-2.5">
        <span className="gh-icon-tile text-[#3b6e1d]" aria-hidden="true"><Icon /></span>
        <p className="font-semibold leading-tight">{title}</p>
      </div>
      <p className="gh-muted mt-2 text-sm leading-snug">{body}</p>
      {bar ? <span className="gh-bar mt-3" aria-hidden="true" /> : null}
    </div>
  )
}

export default function Home() {
  return (
    <GreenHomeShell>
      <div className="gh-home">
        {/* 1. Hero: what HexBridge is and who it is for */}
        <section aria-labelledby="hero-title" className="px-4 pb-12 pt-10 sm:px-8 lg:pb-16 lg:pt-14">
          <div className="mx-auto grid max-w-7xl items-center gap-12 lg:grid-cols-[1fr_1.02fr]">
            <div>
              <p className="gh-chip">
                <span className="gh-orb-dot" aria-hidden="true" />
                Pay-per-bid interior design marketplace · Across India
              </p>
              <h1 id="hero-title" className="mt-7 text-[3.7rem] font-semibold leading-[0.92] tracking-[-0.045em] sm:text-[6rem] xl:text-[7.4rem]">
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
                  I&apos;m a designer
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

            <div className="relative mx-auto aspect-[6/7] w-full max-w-[32rem] lg:max-w-none" aria-hidden="true">
              <div className="gh-orb absolute right-[4%] top-[2%] h-24 w-24 sm:h-32 sm:w-32" />
              <div className="gh-orb gh-orb-small absolute bottom-[30%] left-[2%] h-14 w-14 sm:h-16 sm:w-16" />
              <div className="absolute inset-[6%]">
                <BridgeVisual />
              </div>
              <HeroCard Icon={HomeIcon} title="Homeowners" body="Post your project free and compare bids." className="gh-float left-0 top-[4%]" />
              <HeroCard Icon={ShieldIcon} title="Verified designers" body="Verified before they can bid." className="gh-float-late right-0 top-[24%] hidden sm:block lg:-right-4" />
              <HeroCard Icon={ChatIcon} title="Your inbox stays closed" body="Messaging opens after you accept a bid." className="gh-float -left-2 bottom-[14%] hidden sm:block lg:-left-6" />
              <HeroCard Icon={DesignerIcon} title="Designers" body="Bid with credits on the projects they choose." className="gh-float-late bottom-[2%] right-0" bar />
            </div>
          </div>
        </section>

        {/* 2. Trust facts */}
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

        {/* 3. Choose your path */}
        <section aria-labelledby="paths-title" className="px-4 py-12 sm:px-8 sm:py-16">
          <div className="mx-auto max-w-7xl">
            <SectionHead id="paths-title" eyebrow="Two sides, one bridge" title="Which side are you on?" />
            <div className="mt-8 grid gap-5 md:grid-cols-2">
              {PATHS.map(({ key, Icon, eyebrow, title, points, cta, more }) => (
                <article key={key} className={`gh-path gh-path-${key} rounded-[2rem] p-7 sm:p-9`}>
                  <div className="flex items-center gap-3">
                    <span className="gh-space-icon" aria-hidden="true"><Icon className="h-7 w-7" /></span>
                    <p className="gh-eyebrow">{eyebrow}</p>
                  </div>
                  <h3 className="mt-5 text-2xl font-semibold tracking-tight sm:text-[1.9rem]">{title}</h3>
                  <ul className="mt-5 space-y-3">
                    {points.map((point) => (
                      <li key={point} className="flex items-start gap-3 text-[#24361a]">
                        <span className="mt-0.5"><Check className="h-5 w-5" /></span>
                        {point}
                      </li>
                    ))}
                  </ul>
                  <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-4">
                    <Link href={cta.href} className={`gh-btn gh-btn-lg ${key === 'homeowner' ? 'gh-btn-dark' : 'gh-btn-glass'}`}>
                      {cta.label} <Arrow className="h-5 w-5" />
                    </Link>
                    <Link href={more.href} className="gh-more text-sm">
                      {more.label} <Arrow />
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* 4. How it works */}
        <section aria-labelledby="steps-title" className="gh-band px-4 py-12 sm:px-8 sm:py-16">
          <div className="mx-auto grid max-w-7xl items-center gap-8 lg:grid-cols-[0.85fr_2fr]">
            <div>
              <p className="gh-eyebrow">How HexBridge works</p>
              <h2 id="steps-title" className="mt-2 text-3xl font-semibold leading-tight tracking-tight sm:text-[2.25rem]">
                From brief to bids,
                <br /> in three simple steps.
              </h2>
              <p className="gh-muted mt-3 leading-relaxed">HexBridge connects you with designers. You agree the work and payment directly with the designer you choose.</p>
              <Link href="/how-it-works" className="gh-more mt-4">
                See the full process <Arrow />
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

        {/* 5. What you can post */}
        <section aria-labelledby="spaces-title" className="px-4 py-12 sm:px-8 sm:py-16">
          <div className="mx-auto max-w-7xl">
            <SectionHead
              id="spaces-title"
              eyebrow="What you can post"
              title="One room or the whole home."
              intro={`Project sizes: ${PROJECT_TYPES.map((t) => t.label).join(' · ')}.`}
              link={{ href: '/for-homeowners', label: 'For homeowners' }}
            />
            <ul className="gh-scroll mt-8 flex gap-4 overflow-x-auto pb-2 lg:grid lg:grid-cols-5 lg:overflow-visible">
              {SPACES.map((space) => (
                <li key={space.kind} className="flex w-[14.5rem] shrink-0 lg:w-auto">
                  <Link href={SIGNUP_HOMEOWNER} className="gh-space group flex w-full flex-col p-5">
                    <span className="gh-space-icon" aria-hidden="true"><SpaceIcon kind={space.kind} /></span>
                    <div className="mt-5 flex flex-1 items-end justify-between gap-3">
                      <div>
                        <p className="font-semibold">{space.title}</p>
                        <p className="gh-muted mt-0.5 text-sm">{space.note}</p>
                      </div>
                      <span className="gh-ring-icon shrink-0 transition group-hover:translate-x-0.5" aria-hidden="true"><Arrow className="h-3.5 w-3.5" /></span>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* 6. Brief tips */}
        <section aria-labelledby="brief-title" className="px-4 pb-12 sm:px-8 sm:pb-16">
          <div className="mx-auto max-w-7xl">
            <SectionHead
              id="brief-title"
              eyebrow="Before you post"
              title="A clear brief gets clearer quotes."
              intro="A floor plan is required when you post, so designers can quote accurately. These details help too:"
              link={{ href: '/how-it-works', label: 'How to post' }}
            />
            <ul className="mt-8 grid gap-4 md:grid-cols-3">
              {BRIEF_EXAMPLES.map((item) => (
                <li key={item.quote} className="gh-glass gh-brief rounded-3xl p-6">
                  <span className="gh-icon-tile text-[#3b6e1d]" aria-hidden="true"><QuoteIcon /></span>
                  <p className="mt-5 text-xl font-semibold leading-snug tracking-tight">{item.quote}</p>
                  <p className="gh-muted mt-2 text-sm">{item.note}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* 7. Designer pricing */}
        <section aria-labelledby="pricing-title" className="gh-band px-4 py-12 sm:px-8 sm:py-16">
          <div className="mx-auto grid max-w-7xl gap-8 lg:grid-cols-[0.9fr_2fr] lg:items-center">
            <div>
              <p className="gh-eyebrow">Founding Designer launch pricing</p>
              <h2 id="pricing-title" className="mt-2 text-3xl font-semibold leading-tight tracking-tight sm:text-[2.25rem]">
                Credits only when you bid.
              </h2>
              <p className="gh-muted mt-3 leading-relaxed">
                Launch pricing runs for the first 3 months. Designers who join in that window keep it for 6 months, and new
                designers receive {FREE_CREDITS_ON_VERIFICATION} free credits once their profile is complete and verified.
              </p>
              <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-4">
                <Link href={SIGNUP_DESIGNER} className="gh-btn gh-btn-dark gh-btn-lg">
                  Join as a designer <Arrow className="h-5 w-5" />
                </Link>
                <Link href="/pricing" className="gh-more text-sm">
                  Pricing details <Arrow />
                </Link>
              </div>
            </div>
            <div>
              <ul className="grid gap-3 sm:grid-cols-3">
                {BID_PACKAGES.map((pack) => (
                  <li key={pack.id} className="gh-glass rounded-3xl p-5">
                    <div className="flex items-center justify-between gap-3">
                      <p className="font-semibold">{pack.name}</p>
                      <HexMark className="h-6 w-6" />
                    </div>
                    <p className="mt-4 text-3xl font-semibold tracking-tight">{formatRupees(pack.launchPrice)}</p>
                    <p className="gh-muted text-sm">
                      Regular price <s>{formatRupees(pack.regularPrice)}</s>
                    </p>
                    <p className="mt-3 text-sm font-semibold text-[#3b6e1d]">{pack.credits} Bid Credits</p>
                    <p className="gh-muted text-xs">About {formatRupees(Math.round(pack.launchPrice / pack.credits))} per credit at launch</p>
                  </li>
                ))}
              </ul>
              <p className="gh-muted mt-3 text-xs leading-relaxed">
                Cost per bid: {BID_TIERS.map((t) => `${t.name} ${t.credits} credit${t.credits === 1 ? '' : 's'} (about ${t.launchRange} at launch)`).join(', ')}.
                The exact rupee value depends on the pack you buy.
              </p>
            </div>
          </div>
        </section>

        {/* 8. Founder story */}
        <section aria-labelledby="founder-title" className="px-4 py-12 sm:px-8 sm:py-16">
          <figure className="gh-holo-card relative mx-auto max-w-5xl overflow-hidden rounded-[2rem] p-8 sm:p-12">
            <div className="gh-orb gh-orb-small absolute -right-6 -top-6 h-28 w-28" aria-hidden="true" />
            <p id="founder-title" className="gh-eyebrow">Why HexBridge exists</p>
            <blockquote className="mt-4 text-xl font-medium leading-relaxed tracking-tight text-[#12240a] sm:text-2xl">
              “{FOUNDER_STORY}”
            </blockquote>
            <figcaption className="mt-6 flex flex-wrap items-center justify-between gap-4">
              <span className="flex items-center gap-2 font-semibold">
                <HexMark className="h-6 w-6" /> Prem, Founder, HexBridge
              </span>
              <Link href="/about" className="gh-more text-sm">
                Read our story <Arrow />
              </Link>
            </figcaption>
          </figure>
        </section>

        {/* 9. Common questions */}
        <section aria-labelledby="faq-title" className="px-4 pb-12 sm:px-8 sm:pb-16">
          <div className="mx-auto max-w-5xl">
            <SectionHead id="faq-title" eyebrow="Good to know" title="Common questions" link={{ href: '/faq', label: 'All questions' }} />
            <div className="mt-7 space-y-3">
              {HOME_FAQS.map(([question, answer]) => (
                <details key={question} className="gh-faq gh-glass rounded-2xl">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 font-semibold sm:px-6">
                    {question}
                    <span className="gh-faq-toggle" aria-hidden="true" />
                  </summary>
                  <p className="gh-muted px-5 pb-5 leading-relaxed sm:px-6">{answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* 10. Final call to action */}
        <section aria-labelledby="cta-title" className="px-4 pb-14 sm:px-8">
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
              <h2 id="cta-title" className="text-3xl font-semibold tracking-tight sm:text-5xl">Ready to reimagine your home?</h2>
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
