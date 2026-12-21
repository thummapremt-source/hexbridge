import Link from 'next/link'
import './pearl-home.css'
import PublicShell from '../components/PublicShell'
import PearlArchIllustration from '../components/PearlArchIllustration'
import { BID_PACKAGES, BID_TIERS, FOUNDER_STORY, formatRupees, publicMetadata } from '../lib/publicSite'
import { FREE_CREDITS_ON_VERIFICATION } from '../lib/pricing'
import { PROJECT_TYPES } from '../lib/projectTypes'

export const metadata = publicMetadata({
  title: 'HexBridge | Interior Design Marketplace Across India',
  description:
    'HexBridge is the pay-per-bid interior design marketplace for homeowners and designers across India. Homeowners post projects free; designers pay Bid Credits only when they quote.',
  path: '/',
})

// Every statement below describes how HexBridge actually works today.
// No invented numbers, ratings, designers, projects, cities or reviews.
const TRUST = [
  { title: 'Free to post', body: 'Homeowners never pay to post a project or receive bids.' },
  { title: 'Designers pay only to bid', body: 'No monthly subscription. Bid Credits are used only on projects a designer chooses.' },
  { title: 'Messaging after acceptance', body: 'Designers can message you only after you accept their bid.' },
  { title: 'Verified designer badge', body: 'Designers submit their experience, service areas and portfolio for review by HexBridge.' },
]

const STEPS = [
  {
    title: 'Post your project',
    body: 'Share your BHK size, style, location and requirements. Posting a project on HexBridge is free.',
  },
  {
    title: 'Designers bid with credits',
    body: 'Interior designers and contractors browse open projects and use Bid Credits to submit a quote. They pay only for the projects they choose to bid on.',
  },
  {
    title: 'Compare and connect',
    body: 'Compare the bids and accept the one that fits best. Messaging opens only after a bid is accepted, so your inbox is not open to everyone.',
  },
]

const BRIEF_TIPS = [
  'The rooms or items you need',
  'Approximate sizes, if you have them',
  'Your preferred style or materials',
  'Any must-have features',
]

const SIGNUP_HOMEOWNER = '/login?mode=signup&role=homeowner'
const SIGNUP_DESIGNER = '/login?mode=signup&role=designer'

function Actions({ className = '' }) {
  return (
    <div className={`flex flex-col gap-3 sm:flex-row ${className}`}>
      <Link href={SIGNUP_HOMEOWNER} className="pearl-btn pearl-btn-dark">
        Post a project — free
      </Link>
      <Link href={SIGNUP_DESIGNER} className="pearl-btn pearl-btn-glass">
        Join as a designer
      </Link>
    </div>
  )
}

function Heading({ eyebrow, title, intro }) {
  return (
    <div className="max-w-3xl">
      {eyebrow ? <p className="pearl-eyebrow">{eyebrow}</p> : null}
      <h2 className="mt-3 text-4xl font-semibold leading-[1.05] tracking-tight sm:text-5xl">{title}</h2>
      {intro ? <p className="pearl-muted mt-4 text-lg leading-relaxed">{intro}</p> : null}
    </div>
  )
}

export default function Home() {
  return (
    <PublicShell variant="pearl">
      <div className="pearl-home">
        {/* Hero */}
        <section className="px-5 pb-16 pt-12 sm:px-8 sm:pb-24 sm:pt-20">
          <div className="mx-auto grid max-w-6xl items-center gap-14 lg:grid-cols-[1.05fr_0.95fr]">
            <div>
              <p className="pearl-glass inline-flex rounded-full px-4 py-2 text-sm font-semibold">
                Interior design marketplace · Across India
              </p>
              <h1 className="mt-7 text-[3.4rem] font-semibold leading-[0.95] tracking-[-0.04em] sm:text-8xl lg:text-[6.5rem]">
                Your home
                <br />
                <span className="pearl-holo-text">reimagined.</span>
              </h1>
              <p className="pearl-muted mt-7 max-w-xl text-lg leading-relaxed sm:text-xl">
                Post your project free. Designers choose the projects they want to quote on, and you compare their bids
                in one place before you decide.
              </p>
              <Actions className="mt-9" />
              <p className="pearl-muted mt-5 text-sm">
                Designers pay only when they bid. Messaging opens only after you accept a bid.
              </p>
            </div>

            <div className="relative mx-auto w-full max-w-[26rem] lg:max-w-none">
              <div className="pearl-halo -right-10 -top-8 h-56 w-56 bg-violet-200" />
              <div className="pearl-halo -bottom-10 -left-8 h-56 w-56 bg-cyan-200" />
              <div className="pearl-halo bottom-24 right-0 h-40 w-40 bg-pink-200" />
              <div className="pearl-arch aspect-[4/5] w-full">
                <PearlArchIllustration />
              </div>
              <div className="pearl-glass pearl-float absolute -left-3 top-[18%] max-w-[13.5rem] rounded-2xl p-4 sm:-left-8">
                <p className="text-sm font-semibold">Post once</p>
                <p className="pearl-muted mt-1 text-sm leading-snug">Designers who want the work quote your project.</p>
              </div>
              <div className="pearl-glass pearl-float-late absolute -right-3 bottom-[14%] max-w-[13.5rem] rounded-2xl p-4 sm:-right-8">
                <p className="text-sm font-semibold">Your inbox stays closed</p>
                <p className="pearl-muted mt-1 text-sm leading-snug">Messaging opens after you accept a bid.</p>
              </div>
            </div>
          </div>
        </section>

        {/* Trust facts */}
        <section className="px-5 pb-8 sm:px-8 sm:pb-10">
          <div className="mx-auto grid max-w-6xl gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {TRUST.map((item) => (
              <article key={item.title} className="pearl-glass rounded-3xl p-6">
                <span aria-hidden="true" className="block h-1.5 w-10 rounded-full bg-gradient-to-r from-cyan-300 via-violet-300 to-pink-300" />
                <h2 className="mt-4 text-lg font-semibold">{item.title}</h2>
                <p className="pearl-muted mt-2 text-sm leading-relaxed">{item.body}</p>
              </article>
            ))}
          </div>
        </section>

        {/* Spaces */}
        <section className="px-5 py-12 sm:px-8 sm:py-16">
          <div className="mx-auto max-w-6xl">
            <Heading
              eyebrow="Spaces"
              title="One room or the whole home."
              intro="Choose the size of your project when you post it. Each project is also given a tier from its scope and finish level, so designers know what they are quoting on."
            />
            <ul className="mt-10 flex flex-wrap gap-3">
              {PROJECT_TYPES.map((type) => (
                <li key={type.value} className="pearl-glass rounded-full px-5 py-3 text-base font-semibold">
                  {type.label}
                </li>
              ))}
            </ul>
            <Link href="/faq" className="pearl-link mt-8 inline-block">
              How Essentials, Premium and Luxury tiers work
            </Link>
          </div>
        </section>

        {/* Three steps */}
        <section className="px-5 py-12 sm:px-8 sm:py-16">
          <div className="mx-auto max-w-6xl">
            <Heading eyebrow="How it works" title="Three calm steps." />
            <ol className="mt-10 grid gap-5 md:grid-cols-3">
              {STEPS.map((step, index) => (
                <li key={step.title} className="pearl-glass rounded-3xl p-7">
                  <span className="pearl-number" aria-hidden="true">{index + 1}</span>
                  <h3 className="mt-5 text-xl font-semibold">{step.title}</h3>
                  <p className="pearl-muted mt-3 leading-relaxed">{step.body}</p>
                </li>
              ))}
            </ol>
            <Link href="/how-it-works" className="pearl-link mt-8 inline-block">
              See the full process
            </Link>
          </div>
        </section>

        {/* Real inspiration */}
        <section className="px-5 py-12 sm:px-8 sm:py-16">
          <div className="mx-auto grid max-w-6xl gap-6 lg:grid-cols-[1.25fr_0.75fr]">
            <figure className="pearl-holo-edge rounded-[2rem] p-8 sm:p-12">
              <p className="pearl-eyebrow">Why HexBridge exists</p>
              <blockquote className="mt-5 text-2xl font-medium leading-snug tracking-tight sm:text-3xl">
                “{FOUNDER_STORY}”
              </blockquote>
              <figcaption className="mt-6 font-semibold">Prem, Founder, HexBridge</figcaption>
              <Link href="/about" className="pearl-link mt-5 inline-block">
                Read our story
              </Link>
            </figure>
            <article className="pearl-glass self-start rounded-[2rem] p-8">
              <p className="pearl-eyebrow">Inspiration starts with your brief</p>
              <h3 className="mt-3 text-2xl font-semibold leading-tight">A clear brief helps designers quote accurately.</h3>
              <ul className="mt-5 space-y-3">
                {BRIEF_TIPS.map((tip) => (
                  <li key={tip} className="flex gap-3 leading-relaxed">
                    <span aria-hidden="true" className="mt-2 h-2 w-2 shrink-0 rounded-full bg-gradient-to-br from-cyan-300 to-violet-400" />
                    <span>{tip}</span>
                  </li>
                ))}
              </ul>
            </article>
          </div>
        </section>

        {/* Designers */}
        <section className="px-5 py-12 sm:px-8 sm:py-16">
          <div className="mx-auto max-w-6xl">
            <Heading
              eyebrow="For designers"
              title="Pay per bid, not per month."
              intro={`No subscription to sit in a directory. Browse real project requirements and spend Bid Credits only on the homes that fit your studio. Founding Designer launch pricing runs for the first 3 months; designers who join in that window keep it for 6 months, and new designers receive ${FREE_CREDITS_ON_VERIFICATION} free credits once their profile is complete and verified.`}
            />
            <div className="mt-10 grid gap-4 sm:grid-cols-3">
              {BID_PACKAGES.map((pack) => (
                <article key={pack.id} className="pearl-glass rounded-3xl p-6">
                  <h3 className="font-semibold">{pack.name}</h3>
                  <p className="mt-3 text-4xl font-semibold tracking-tight">{formatRupees(pack.launchPrice)}</p>
                  <p className="pearl-muted mt-1 text-sm">
                    Regular price <s>{formatRupees(pack.regularPrice)}</s>
                  </p>
                  <p className="mt-3 text-sm font-semibold">{pack.credits} Bid Credits</p>
                </article>
              ))}
            </div>
            <p className="pearl-muted mt-5 max-w-3xl text-sm leading-relaxed">
              Cost per bid: {BID_TIERS.map((t) => `${t.name} ${t.credits} credit${t.credits === 1 ? '' : 's'} (about ${t.launchRange} at launch)`).join(', ')}.
              The exact rupee value depends on the pack you buy.
            </p>
            <div className="mt-6 flex flex-wrap gap-x-6 gap-y-3">
              <Link href="/for-designers" className="pearl-link">How it works for designers</Link>
              <Link href="/pricing" className="pearl-link">View pricing details</Link>
            </div>
          </div>
        </section>

        {/* CTA */}
        <section className="px-5 pb-20 pt-8 sm:px-8 sm:pb-24">
          <div className="pearl-holo-edge relative mx-auto max-w-6xl overflow-hidden rounded-[2.5rem] px-7 py-14 text-center sm:px-14 sm:py-20">
            <div className="pearl-halo -left-10 -top-10 h-64 w-64 bg-cyan-200" />
            <div className="pearl-halo -bottom-16 -right-10 h-72 w-72 bg-violet-200" />
            <h2 className="mx-auto max-w-3xl text-4xl font-semibold leading-[1.05] tracking-tight sm:text-6xl">
              For homeowners and designers <span className="pearl-holo-text">across India.</span>
            </h2>
            <p className="pearl-muted mx-auto mt-5 max-w-2xl text-lg leading-relaxed">
              Select your state and town or city when you post a project. Designers browse open projects and bid on work
              within their service areas.
            </p>
            <Actions className="mt-9 justify-center" />
          </div>
        </section>
      </div>
    </PublicShell>
  )
}
