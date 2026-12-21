import Link from 'next/link'
import './green-home.css'
import GreenHomeShell, { Arrow, HexMark, SIGNUP_DESIGNER, SIGNUP_HOMEOWNER } from '../components/GreenHomeShell'
import { BridgeVisual, CreditIcon, DesignerIcon, HomeIcon, MapPinIcon, ShieldIcon, SpaceIcon } from '../components/GreenHomeVisual'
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

const FACTS = [
  { Icon: HomeIcon, title: 'Free for homeowners', body: '₹0 to post a project.' },
  { Icon: ShieldIcon, title: 'Verified designers', body: 'Designers verify before they can bid.' },
  { Icon: CreditIcon, title: 'Pay per bid', body: 'No monthly subscription for designers.' },
  { Icon: MapPinIcon, title: 'Across India', body: 'Choose your state and town or city.' },
]

const PATHS = [
  {
    key: 'homeowner',
    Icon: HomeIcon,
    eyebrow: 'For homeowners',
    title: 'Post once. Compare every bid.',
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
    title: 'Post your project',
    body: 'Share your BHK size, style, location and floor plan. Posting is always free.',
  },
  {
    title: 'Verified designers bid',
    body: 'Designers choose the projects they want and use Bid Credits to send you a quote.',
  },
  {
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

const BRIEF_TIPS = [
  { title: 'Add your floor plan', body: 'It is required when you post, so designers can quote accurately.' },
  { title: 'Give sizes if you have them', body: 'For example, “Kitchen 10 ft × 8 ft”.' },
  { title: 'Say how it should feel', body: 'For example, “Light colours, premium finish”.' },
]

const HOME_FAQS = faqsByQuestion([
  'Does it cost anything for homeowners?',
  'Is HexBridge the contractor for my project?',
  'How many bids will my project receive?',
  'Does buying Bid Credits guarantee work?',
])

function Check({ className = 'h-4 w-4', tone = 'light' }) {
  return (
    <svg
      viewBox="0 0 20 20"
      aria-hidden="true"
      className={`${className} shrink-0 ${tone === 'dark' ? 'text-[#86c65c]' : 'text-[#4f9a2a]'}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="m4 10.5 4 4 8-9" />
    </svg>
  )
}

function SectionHead({ eyebrow, title, intro, link, id }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
      <div className="max-w-2xl">
        <p className="gh-eyebrow">{eyebrow}</p>
        <h2 id={id} className="mt-3 text-[2rem] font-extrabold leading-[1.1] sm:text-[2.6rem]">
          {title}
        </h2>
        {intro ? <p className="gh-muted mt-4 text-[1.05rem] leading-relaxed">{intro}</p> : null}
      </div>
      {link ? (
        <Link href={link.href} className="gh-more">
          {link.label} <Arrow />
        </Link>
      ) : null}
    </div>
  )
}

function Node({ Icon, title, body, className }) {
  return (
    <div className={`gh-node ${className}`}>
      <p className="gh-node-title">
        <span className="gh-node-icon"><Icon className="h-4 w-4" /></span>
        {title}
      </p>
      <p className="gh-node-body">{body}</p>
    </div>
  )
}

export default function Home() {
  return (
    <GreenHomeShell>
      <div className="gh-home">
        {/* 1. Hero: what HexBridge is, who it is for, one clear first action */}
        <section aria-labelledby="hero-title" className="gh-hero px-4 pb-14 pt-10 sm:px-8 lg:pb-20 lg:pt-16">
          <div className="mx-auto grid max-w-7xl items-center gap-10 lg:grid-cols-[1.15fr_1fr] lg:gap-16">
            <div>
              <p className="gh-badge">
                <span className="gh-dot" aria-hidden="true" />
                <span>Pay-per-bid interior design marketplace<span className="hidden sm:inline"> · Across India</span></span>
              </p>
              <h1 id="hero-title" className="mt-6 text-[3.3rem] font-extrabold leading-[0.98] tracking-[-0.045em] sm:text-[5rem] xl:text-[6rem]">
                Your home
                <br />
                <span className="text-[#3b5791]">reimagined.</span>
              </h1>
              <p className="gh-muted mt-6 max-w-xl text-lg leading-relaxed sm:text-xl">
                Post your project free. Verified designers quote on it. Compare their bids and choose with confidence.
              </p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Link href={SIGNUP_HOMEOWNER} className="gh-btn gh-btn-primary gh-btn-lg">
                  Post a project — it&apos;s free <Arrow className="h-5 w-5" />
                </Link>
                <Link href={SIGNUP_DESIGNER} className="gh-btn gh-btn-secondary gh-btn-lg">
                  I&apos;m a designer
                </Link>
              </div>
              <ul className="mt-8 grid gap-2.5 text-[15px] font-medium text-[#2a3247] sm:flex sm:flex-wrap sm:gap-x-6">
                <li className="flex items-center gap-2"><Check /> ₹0 to post</li>
                <li className="flex items-center gap-2"><Check /> Verified designers only</li>
                <li className="flex items-center gap-2"><Check /> Messaging opens after you accept</li>
              </ul>
            </div>

            <div className="relative mx-auto aspect-[4/5] w-full max-w-[34rem] sm:aspect-[10/11] lg:max-w-none" aria-hidden="true">
              <div className="absolute inset-[2%]">
                <BridgeVisual />
              </div>
              <Node Icon={HomeIcon} title="Homeowner" body="Posts a project, free." className="left-0 top-[3%] sm:left-[2%]" />
              <Node Icon={DesignerIcon} title="Verified designer" body="Bids with credits. Messaging opens once accepted." className="bottom-[3%] right-0 sm:right-[2%]" />
            </div>
          </div>
        </section>

        {/* 2. Trust facts: the four things people check before they sign up */}
        <section aria-label="Why people trust HexBridge" className="gh-section-white px-4 sm:px-8">
          <ul className="mx-auto grid max-w-7xl grid-cols-1 gap-x-8 gap-y-6 py-8 sm:grid-cols-2 lg:grid-cols-4">
            {FACTS.map(({ Icon, title, body }) => (
              <li key={title} className="flex items-start gap-3.5">
                <span className="gh-icon-tile" aria-hidden="true"><Icon className="h-5 w-5" /></span>
                <div>
                  <p className="font-semibold text-[#263a66]">{title}</p>
                  <p className="gh-muted mt-0.5 text-sm">{body}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        {/* 3. Choose your path */}
        <section aria-labelledby="paths-title" className="px-4 py-16 sm:px-8 sm:py-24">
          <div className="mx-auto max-w-7xl">
            <SectionHead id="paths-title" eyebrow="Two sides, one bridge" title="Which side are you on?" />
            <div className="mt-10 grid gap-5 md:grid-cols-2">
              {PATHS.map(({ key, Icon, eyebrow, title, points, cta, more }) => {
                const dark = key === 'designer'
                return (
                  <article key={key} className={`${dark ? 'gh-card-dark gh-on-dark' : 'gh-card'} flex flex-col p-7 sm:p-10`}>
                    <div className="flex items-center gap-3">
                      <span className="gh-icon-tile" aria-hidden="true"><Icon className="h-5 w-5" /></span>
                      <p className="gh-eyebrow">{eyebrow}</p>
                    </div>
                    <h3 className="mt-6 text-[1.7rem] font-extrabold leading-tight sm:text-[2rem]">{title}</h3>
                    <ul className="mt-6 space-y-3.5">
                      {points.map((point) => (
                        <li key={point} className={`flex items-start gap-3 ${dark ? 'text-[#eef2fb]' : 'text-[#2a3247]'}`}>
                          <span className="mt-0.5"><Check className="h-5 w-5" tone={dark ? 'dark' : 'light'} /></span>
                          {point}
                        </li>
                      ))}
                    </ul>
                    <div className="mt-auto flex flex-wrap items-center gap-x-6 gap-y-4 pt-8">
                      <Link href={cta.href} className={`gh-btn gh-btn-lg ${dark ? 'gh-btn-light' : 'gh-btn-primary'}`}>
                        {cta.label} <Arrow className="h-5 w-5" />
                      </Link>
                      <Link href={more.href} className="gh-more text-sm">
                        {more.label} <Arrow />
                      </Link>
                    </div>
                  </article>
                )
              })}
            </div>
          </div>
        </section>

        {/* 4. How it works */}
        <section aria-labelledby="steps-title" className="gh-section-tint px-4 py-16 sm:px-8 sm:py-24">
          <div className="mx-auto max-w-7xl">
            <SectionHead
              id="steps-title"
              eyebrow="How HexBridge works"
              title="From brief to bids in three steps."
              intro="HexBridge connects you with designers. You agree the work and payment directly with the designer you choose."
              link={{ href: '/how-it-works', label: 'See the full process' }}
            />
            <ol className="mt-10 grid gap-5 md:grid-cols-3">
              {STEPS.map((step, index) => (
                <li key={step.title} className="gh-card p-7">
                  <span className="gh-step-number" aria-hidden="true">{index + 1}</span>
                  <h3 className="mt-5 text-xl font-bold">
                    <span className="sr-only">Step {index + 1}: </span>
                    {step.title}
                  </h3>
                  <p className="gh-muted mt-2 leading-relaxed">{step.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* 5. What you can post, and how to brief well */}
        <section aria-labelledby="spaces-title" className="px-4 py-16 sm:px-8 sm:py-24">
          <div className="mx-auto max-w-7xl">
            <SectionHead
              id="spaces-title"
              eyebrow="What you can post"
              title="One room or the whole home."
              intro={`Project sizes: ${PROJECT_TYPES.map((t) => t.label).join(' · ')}.`}
              link={{ href: '/for-homeowners', label: 'For homeowners' }}
            />
            <ul className="gh-scroll -mx-4 mt-10 flex gap-4 overflow-x-auto px-4 pb-2 lg:mx-0 lg:grid lg:grid-cols-5 lg:overflow-visible lg:px-0">
              {SPACES.map((space) => (
                <li key={space.kind} className="flex w-[15rem] shrink-0 lg:w-auto">
                  <Link href={SIGNUP_HOMEOWNER} className="gh-space flex w-full flex-col p-5">
                    <span className="gh-icon-tile" aria-hidden="true"><SpaceIcon kind={space.kind} className="h-6 w-6" /></span>
                    <p className="mt-6 font-semibold text-[#263a66]">{space.title}</p>
                    <p className="gh-muted mt-1 flex-1 text-sm">{space.note}</p>
                    <span className="gh-space-arrow mt-4 inline-flex items-center gap-1.5 text-sm font-semibold">
                      Post this <Arrow />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>

            <div className="gh-card mt-8 grid gap-6 p-7 sm:p-8 lg:grid-cols-[0.8fr_2fr] lg:items-start">
              <div>
                <p className="gh-eyebrow">Before you post</p>
                <h3 className="mt-2 text-xl font-bold">A clear brief gets clearer quotes.</h3>
              </div>
              <ul className="grid gap-5 sm:grid-cols-3">
                {BRIEF_TIPS.map((tip) => (
                  <li key={tip.title} className="flex items-start gap-3">
                    <span className="mt-0.5"><Check className="h-5 w-5" /></span>
                    <div>
                      <p className="font-semibold text-[#263a66]">{tip.title}</p>
                      <p className="gh-muted mt-1 text-sm leading-relaxed">{tip.body}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* 6. Designer pricing: the real launch packs, unchanged */}
        <section aria-labelledby="pricing-title" className="gh-section-white px-4 py-16 sm:px-8 sm:py-24">
          <div className="mx-auto grid max-w-7xl gap-10 lg:grid-cols-[0.9fr_2fr] lg:items-start">
            <div>
              <p className="gh-eyebrow">Founding Designer launch pricing</p>
              <h2 id="pricing-title" className="mt-3 text-[2rem] font-extrabold leading-[1.1] sm:text-[2.6rem]">
                Credits only when you bid.
              </h2>
              <p className="gh-muted mt-4 leading-relaxed">
                Launch pricing runs for the first 3 months. Designers who join in that window keep it for 6 months, and new
                designers receive {FREE_CREDITS_ON_VERIFICATION} free credits once their profile is complete and verified.
              </p>
              <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-4">
                <Link href={SIGNUP_DESIGNER} className="gh-btn gh-btn-primary gh-btn-lg">
                  Join as a designer <Arrow className="h-5 w-5" />
                </Link>
                <Link href="/pricing" className="gh-more text-sm">
                  Pricing details <Arrow />
                </Link>
              </div>
            </div>
            <div>
              <ul className="grid gap-4 sm:grid-cols-3">
                {BID_PACKAGES.map((pack) => (
                  <li key={pack.id} className="gh-card p-6">
                    <div className="flex items-center justify-between gap-3">
                      <p className="font-semibold text-[#263a66]">{pack.name}</p>
                      <HexMark className="h-5 w-5" />
                    </div>
                    <p className="gh-display mt-5 text-[2.1rem] font-extrabold leading-none">{formatRupees(pack.launchPrice)}</p>
                    <p className="gh-muted mt-2 text-sm">
                      Regular price <s>{formatRupees(pack.regularPrice)}</s>
                    </p>
                    <div className="mt-5 border-t border-[#e2e6ef] pt-4">
                      <p className="gh-pack-credits font-semibold">{pack.credits} Bid Credits</p>
                      <p className="gh-muted mt-0.5 text-xs">About {formatRupees(Math.round(pack.launchPrice / pack.credits))} per credit at launch</p>
                    </div>
                  </li>
                ))}
              </ul>
              <p className="gh-muted mt-4 text-sm leading-relaxed">
                Cost per bid: {BID_TIERS.map((t) => `${t.name} ${t.credits} credit${t.credits === 1 ? '' : 's'} (about ${t.launchRange} at launch)`).join(', ')}.
                The exact rupee value depends on the pack you buy.
              </p>
            </div>
          </div>
        </section>

        {/* 7. Founder note */}
        <section aria-labelledby="founder-title" className="gh-section-tint px-4 py-16 sm:px-8 sm:py-24">
          <figure className="mx-auto max-w-4xl">
            <p id="founder-title" className="gh-eyebrow">Why HexBridge exists</p>
            <blockquote className="gh-quote gh-display mt-5 pl-6 text-[1.35rem] font-semibold leading-relaxed text-[#263a66] sm:pl-8 sm:text-[1.7rem]">
              “{FOUNDER_STORY}”
            </blockquote>
            <figcaption className="mt-7 flex flex-wrap items-center justify-between gap-4 pl-6 sm:pl-8">
              <span className="flex items-center gap-2.5 font-semibold text-[#263a66]">
                <HexMark className="h-6 w-6" /> Prem, Founder, HexBridge
              </span>
              <Link href="/about" className="gh-more text-sm">
                Read our story <Arrow />
              </Link>
            </figcaption>
          </figure>
        </section>

        {/* 8. Common questions */}
        <section aria-labelledby="faq-title" className="px-4 py-16 sm:px-8 sm:py-24">
          <div className="mx-auto grid max-w-7xl gap-10 lg:grid-cols-[0.9fr_2fr]">
            <div>
              <p className="gh-eyebrow">Good to know</p>
              <h2 id="faq-title" className="mt-3 text-[2rem] font-extrabold leading-[1.1] sm:text-[2.6rem]">Common questions</h2>
              <Link href="/faq" className="gh-more mt-5">
                All questions <Arrow />
              </Link>
            </div>
            <div>
              {HOME_FAQS.map(([question, answer]) => (
                <details key={question} className="gh-faq">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 text-[1.05rem] font-semibold text-[#263a66]">
                    {question}
                    <span className="gh-faq-toggle" aria-hidden="true" />
                  </summary>
                  <p className="gh-muted max-w-2xl pb-5 leading-relaxed">{answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* 9. Final call to action, joined to the navy footer */}
        <section aria-labelledby="cta-title" className="gh-cta gh-on-dark px-4 py-16 sm:px-8 sm:py-24">
          <div className="mx-auto flex max-w-7xl flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl">
              <h2 id="cta-title" className="text-[2.2rem] font-extrabold leading-[1.08] sm:text-[3.2rem]">
                Ready to reimagine your home?
              </h2>
              <p className="mt-4 text-lg">Post your project free and compare bids from verified designers across India.</p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row">
              <Link href={SIGNUP_HOMEOWNER} className="gh-btn gh-btn-light gh-btn-lg">
                Post a project — it&apos;s free <Arrow className="h-5 w-5" />
              </Link>
              <Link href={SIGNUP_DESIGNER} className="gh-btn gh-btn-ghost gh-btn-lg">
                Join as a designer
              </Link>
            </div>
          </div>
        </section>
      </div>
    </GreenHomeShell>
  )
}
