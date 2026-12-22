import Link from 'next/link'
import PublicShell, { PageHero, Section } from '../../components/PublicShell'
import { FOUNDER_STORY, publicMetadata } from '../../lib/publicSite'
import { BID_TIER_COSTS, CREDIT_PACKAGES, FREE_CREDITS_ON_VERIFICATION, formatRupees } from '../../lib/pricing'

export const metadata = publicMetadata({
  title: 'Interior Design Projects for Designers Across India',
  description:
    'Interior designers and contractors across India can join HexBridge and pay Bid Credits only for projects they choose to quote on — no monthly listing subscription.',
  path: '/for-designers',
})

export default function ForDesignersPage() {
  return (
    <PublicShell>
      <PageHero
        eyebrow="For designers & contractors"
        title="Pay for the projects you bid on. Nothing else."
        intro="HexBridge is a pay-per-bid marketplace for designers across India. Browse homeowner requirements, choose the projects that fit your studio, and spend Bid Credits only when you quote."
      >
        <Link
          href="/login?mode=signup&role=designer"
          className="mt-8 inline-flex min-h-12 items-center justify-center rounded-xl bg-[#06392f] px-6 py-3 font-bold text-white ring-2 ring-[#a9d3c0] transition hover:bg-[#0b4f40]"
        >
          Join as a designer
        </Link>
      </PageHero>
      <Section title="A fairer way to find interior projects" tone="white">
        <div className="grid gap-5 md:grid-cols-3">
          {[
            ['No monthly subscription', 'You are not paying to sit in a directory whether or not suitable projects appear.'],
            ['Choose your projects', 'Read the full requirement first, then decide whether the home, location and scope suit your team.'],
            ['Direct connection after acceptance', 'When a homeowner accepts your bid, messaging opens so you can discuss the project directly.'],
          ].map(([title, body]) => (
            <article key={title} className="rounded-2xl border border-slate-200 p-6">
              <h2 className="text-xl font-semibold">{title}</h2>
              <p className="mt-3 leading-relaxed text-slate-600">{body}</p>
            </article>
          ))}
        </div>
        <figure className="mt-10 max-w-3xl rounded-3xl border border-[#06392f]/50 bg-[#e6efea] p-6 sm:p-8">
          <h2 className="text-2xl font-semibold text-[#06392f]">From our founder</h2>
          <blockquote className="mt-4 text-lg leading-relaxed text-slate-700">“{FOUNDER_STORY}”</blockquote>
          <figcaption className="mt-4 font-bold text-[#0b5c4a]">— Prem, Founder, HexBridge</figcaption>
        </figure>
        <div className="mt-10 max-w-3xl space-y-4 leading-relaxed text-slate-600">
          <h2 className="text-2xl font-semibold text-[#06392f]">Founding Designer launch offer</h2>
          <p>
            As a new platform, HexBridge is offering launch pricing for the first 3 months, so bids cost far less than buying leads elsewhere.
            Packs: {CREDIT_PACKAGES.map((pack) => `${pack.name}, ${pack.credits} credits for ${formatRupees(pack.launchPrice)}`).join('; ')}.
            Designers who join during the first 3 months keep launch pricing for 6 months, and new designers
            receive {FREE_CREDITS_ON_VERIFICATION} free credits once their profile is complete and verified.
          </p>
          <p>
            Cost per bid: {BID_TIER_COSTS.map((t) => `${t.name} ${t.credits} credit${t.credits === 1 ? '' : 's'}`).join(', ')}. Buying credits
            does not guarantee projects or accepted bids.
          </p>
          <h2 className="pt-4 text-2xl font-semibold text-[#06392f]">Bid with your eyes open</h2>
          <p>
            Check the project location, size, style and requirements before spending credits. A focused bid that
            explains your approach, inclusions and next step gives the homeowner more to compare than a price alone.
          </p>
          <p>
            HexBridge is open to designers across India. Project availability varies by state, town and city, so check the location before bidding. See the current Bid Credit packs on the{' '}
            <Link href="/pricing" className="font-bold text-[#0b5c4a] underline underline-offset-4">
              pricing page
            </Link>
            .
          </p>
        </div>
      </Section>
    </PublicShell>
  )
}
