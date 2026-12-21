import Link from 'next/link'
import PublicShell, { PageHero, Section } from '../../components/PublicShell'
import { BID_PACKAGES, BID_TIERS, formatRupees, publicMetadata } from '../../lib/publicSite'

export const metadata = publicMetadata({
  title: 'HexBridge Pricing — Free for Homeowners, Pay Per Bid for Designers',
  description:
    'HexBridge pricing in India: homeowners post interior design projects free. Founding Designer launch pricing for the first 3 months: Starter 10 credits ₹499, Pro 25 credits ₹999, Premium 50 credits ₹1,799.',
  path: '/pricing',
})

export default function PricingPage() {
  return (
    <PublicShell>
      <PageHero
        eyebrow="Pricing"
        title="Homeowners post free. Designers pay per bid."
        intro="As a new platform, HexBridge is offering launch pricing for the first 3 months, so bids cost far less than buying leads elsewhere. Homeowners post for free. Designers pay only when they quote."
      />
      <Section title="Founding Designer pricing — first 3 months" tone="white">
        <p className="max-w-3xl leading-relaxed text-slate-600">
          Designers who join during the first 3 months keep this launch pricing for 6 months. New designers also
          receive <strong className="text-[#1a2a3a]">2 free credits</strong> once their profile is complete and
          verified.
        </p>
        <div className="mt-7 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {BID_PACKAGES.map((pack) => (
            <article key={pack.name} className="rounded-2xl border border-slate-200 p-6">
              <p className="text-sm font-bold uppercase tracking-[0.16em] text-[#8c6a22]">Launch price</p>
              <h2 className="mt-2 text-lg font-bold">{pack.name}</h2>
              <p className="mt-4 text-4xl font-semibold">{formatRupees(pack.launchPrice)}</p>
              <p className="mt-1 text-slate-600">
                Regular price <s>{formatRupees(pack.regularPrice)}</s>
              </p>
              <p className="mt-3 font-semibold text-[#1a2a3a]">{pack.credits} Bid Credits</p>
              <p className="mt-1 text-sm text-slate-600">
                About {formatRupees(Math.round(pack.launchPrice / pack.credits))} per credit at launch
              </p>
            </article>
          ))}
        </div>

        <div className="mt-10 max-w-3xl">
          <h2 className="text-2xl font-semibold">What one bid costs</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            {BID_TIERS.map((tier) => (
              <article key={tier.name} className="rounded-2xl bg-[#f8f7f3] p-5">
                <h3 className="font-bold">{tier.name}</h3>
                <p className="mt-2 text-2xl font-semibold">
                  {tier.credits} {tier.credits === 1 ? 'credit' : 'credits'}
                </p>
                <p className="mt-1 text-sm text-slate-600">About {tier.launchRange} per bid at launch, depending on the pack</p>
              </article>
            ))}
          </div>
        </div>

        <div className="mt-10 max-w-3xl space-y-4 leading-relaxed text-slate-600">
          <p>
            There is no monthly subscription for designers. Buy credits and use them only on the projects you choose to
            quote on. Pack prices and terms may change after the launch offer. The price and terms shown after login at the time of purchase apply to that purchase. Please review any expiry, refund and
            tax terms shown at checkout before paying.
          </p>
          <p>
            Buying credits does not guarantee projects, accepted bids or income. Homeowners choose the designer
            whose quote and approach suit them best. The project tier is set from the scope and finish
            level (a single wardrobe is Essentials, not Luxury). Designers see the full brief before any credits
            are deducted, and if HexBridge corrects a tier downwards after bids are placed, the credit difference is refunded.
          </p>
          <Link
            href="/login?mode=signup&role=designer"
            className="inline-flex min-h-12 items-center justify-center rounded-xl bg-[#1a2a3a] px-6 py-3 font-bold text-white transition hover:bg-[#243447]"
          >
            Join as a designer
          </Link>
        </div>
      </Section>
      <Section title="What homeowners pay">
        <p className="max-w-3xl text-lg leading-relaxed text-slate-600">
          Nothing. Posting a project and receiving bids on HexBridge is free. If you hire a designer, you agree the terms and pay for
          the design and execution work directly with them under your own agreement.
        </p>
        <Link
          href="/login?mode=signup&role=homeowner"
          className="mt-6 inline-flex min-h-12 items-center justify-center rounded-xl bg-[#d4a843] px-6 py-3 font-bold text-[#1a2a3a] transition hover:bg-[#e1b951]"
        >
          Post a project — free
        </Link>
      </Section>
    </PublicShell>
  )
}
