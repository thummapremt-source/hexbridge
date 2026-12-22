import Link from 'next/link'
import PublicShell, { CtaButtons, Section } from '../components/PublicShell'
import { BID_PACKAGES, BID_TIERS, FOUNDER_STORY, formatRupees, publicMetadata } from '../lib/publicSite'
import { FREE_CREDITS_ON_VERIFICATION } from '../lib/pricing'

export const metadata = publicMetadata({
  title: 'HexBridge | Interior Design Marketplace Across India',
  description:
    'HexBridge is the pay-per-bid interior design marketplace for homeowners and designers across India. Homeowners post projects free; designers pay Bid Credits only when they quote.',
  path: '/',
})

const STEPS = [
  {
    title: '1. Homeowner posts a project',
    body: 'Share your BHK size, style, location and requirements. Posting a project on HexBridge is free.',
  },
  {
    title: '2. Designers bid with credits',
    body: 'Interior designers and contractors browse open projects and use Bid Credits to submit a quote. They pay only for the projects they choose to bid on.',
  },
  {
    title: '3. Compare and connect',
    body: 'The homeowner compares the bids and accepts the one that fits best. Messaging opens only after a bid is accepted, so your inbox is not open to everyone.',
  },
]

export default function Home() {
  return (
    <PublicShell>
      <section className="border-b-2 border-[#c9a86a]/60 bg-[#e6efea] px-4 py-16 text-[#06392f] sm:px-8 sm:py-24">
        <div className="mx-auto max-w-6xl">
          <p className="flex items-center gap-3 text-sm font-bold uppercase tracking-[0.2em] text-[#06392f]">
            <span aria-hidden="true" className="inline-block h-0.5 w-10 bg-[#c9a86a]" />
            Across India
          </p>
          <h1 className="mt-5 max-w-4xl text-4xl font-semibold leading-tight tracking-tight text-[#06392f] sm:text-6xl">
            Get interior design quotes without the spam calls.
          </h1>
          <p className="mt-6 max-w-3xl text-lg leading-relaxed text-slate-700 sm:text-xl">
            HexBridge is a pay-per-bid marketplace for interior design. Homeowners post a project free.
            Designers pay Bid Credits only when they quote — so every bid comes from someone who chose your project.
          </p>
          <CtaButtons className="mt-9" />
          <p className="mt-5 text-sm text-slate-600">
            Already have an account?{' '}
            <Link href="/login" className="font-bold text-[#06392f] underline decoration-[#c9a86a] decoration-2 underline-offset-4">
              Sign in
            </Link>
          </p>
        </div>
      </section>

      <Section title="Built for both sides of the project" tone="white">
        <div className="grid gap-5 md:grid-cols-2">
          <article className="rounded-2xl border border-slate-200 border-t-4 border-t-[#c9a86a] bg-[#e6efea] p-6 sm:p-8">
            <p className="text-sm font-bold uppercase tracking-[0.18em] text-[#0b5c4a]">For homeowners</p>
            <h3 className="mt-3 text-2xl font-semibold">Post free. Compare bids. Choose.</h3>
            <p className="mt-3 leading-relaxed text-slate-600">
              Describe your home once instead of repeating it on call after call. Designers who want the work
              spend credits to quote, and you decide whose bid to accept.
            </p>
            <Link href="/for-homeowners" className="mt-5 inline-block font-bold text-[#0b5c4a] underline underline-offset-4">
              How it works for homeowners
            </Link>
          </article>
          <article className="rounded-2xl border border-slate-200 border-t-4 border-t-[#c9a86a] bg-[#e6efea] p-6 sm:p-8">
            <p className="text-sm font-bold uppercase tracking-[0.18em] text-[#0b5c4a]">For designers</p>
            <h3 className="mt-3 text-2xl font-semibold">Pay per bid, not per month.</h3>
            <p className="mt-3 leading-relaxed text-slate-600">
              No subscription to sit in a directory. Browse real project requirements and spend Bid Credits
              only on the homes that fit your studio.
            </p>
            <Link href="/for-designers" className="mt-5 inline-block font-bold text-[#0b5c4a] underline underline-offset-4">
              How it works for designers
            </Link>
          </article>
        </div>
      </Section>

      <Section title="Three steps from brief to project">
        <div className="grid gap-5 md:grid-cols-3">
          {STEPS.map((step) => (
            <article key={step.title} className="rounded-2xl border-t-4 border-t-[#c9a86a] bg-white p-6 shadow-sm ring-1 ring-black/5 sm:p-7">
              <h3 className="text-xl font-semibold">{step.title}</h3>
              <p className="mt-3 leading-relaxed text-slate-600">{step.body}</p>
            </article>
          ))}
        </div>
        <p className="mt-8 text-lg font-bold">Homeowners never pay to post. Designers pay only when they bid.</p>
        <Link href="/how-it-works" className="mt-3 inline-block font-bold text-[#0b5c4a] underline underline-offset-4">
          See the full process
        </Link>
      </Section>

      <Section title="Founding Designer launch pricing" tone="white">
        <p className="max-w-3xl leading-relaxed text-slate-600">
          As a new platform, HexBridge is offering launch pricing for the first 3 months, so bids cost far less than buying leads elsewhere.
          Designers who join in that window keep launch pricing for 6 months, and new designers receive {FREE_CREDITS_ON_VERIFICATION} free
          credits once their profile is complete and verified. Posting a project remains free for homeowners.
        </p>
        <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {BID_PACKAGES.map((pack) => (
            <article key={pack.name} className="rounded-2xl border border-slate-200 border-t-4 border-t-[#c9a86a] p-5">
              <h3 className="font-bold">{pack.name}</h3>
              <p className="mt-3 text-3xl font-semibold">{formatRupees(pack.launchPrice)}</p>
              <p className="mt-1 text-sm text-slate-600">
                Regular price <s>{formatRupees(pack.regularPrice)}</s>
              </p>
              <p className="mt-2 text-sm font-semibold text-[#0b5c4a]">{pack.credits} Bid Credits</p>
            </article>
          ))}
        </div>
        <p className="mt-5 max-w-3xl text-sm leading-relaxed text-slate-600">
          Cost per bid: {BID_TIERS.map((t) => `${t.name} ${t.credits} credit${t.credits === 1 ? '' : 's'} (about ${t.launchRange} at launch)`).join(', ')}.
          The exact rupee value depends on the pack you buy.
        </p>
        <Link href="/pricing" className="mt-6 inline-block font-bold text-[#0b5c4a] underline underline-offset-4">
          View pricing details
        </Link>
      </Section>

      <Section title="Built by a designer who waited for his first site">
        <figure className="max-w-3xl">
          <blockquote className="text-lg leading-relaxed text-slate-700">“{FOUNDER_STORY}”</blockquote>
          <figcaption className="mt-4 font-bold text-[#0b5c4a]">— Prem, Founder, HexBridge</figcaption>
        </figure>
        <Link href="/about" className="mt-5 inline-block font-bold text-[#0b5c4a] underline underline-offset-4">
          Read our story
        </Link>
      </Section>

      <section className="bg-[#06392f] px-4 py-14 text-white sm:px-8">
        <div className="mx-auto max-w-5xl">
          <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">
            For homeowners and designers across India.
          </h2>
          <p className="mt-4 max-w-3xl text-lg leading-relaxed text-[#e6efea]">
            Select your state and town or city when you post a project. Designers browse open projects and bid on work within their service areas.
            Create an account to post a project or start bidding.
          </p>
          <CtaButtons className="mt-8" />
        </div>
      </section>
    </PublicShell>
  )
}
