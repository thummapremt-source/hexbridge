import Link from 'next/link'
import PublicShell, { PageHero, Section } from '../../components/PublicShell'
import { BID_PACKAGES, formatRupees, publicMetadata } from '../../lib/publicSite'

export const metadata = publicMetadata({
  title: 'HexBridge Pricing — Free for Homeowners, Pay Per Bid for Designers',
  description:
    'HexBridge pricing in India: homeowners post interior design projects free. Designer Bid Credit packages currently shown in the app are Starter ₹250, Silver ₹675, Gold ₹1,000 and Platinum ₹1,800.',
  path: '/pricing',
})

export default function PricingPage() {
  return (
    <PublicShell>
      <PageHero
        eyebrow="Pricing"
        title="Homeowners post free. Designers pay per bid."
        intro="There is no homeowner posting fee and no monthly designer subscription. Designers buy Bid Credits and spend them only on projects they choose to quote on."
      />
      <Section title="Bid Credit packages for designers" tone="white">
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {BID_PACKAGES.map((pack) => (
            <article key={pack.name} className="rounded-2xl border border-slate-200 p-6">
              <h2 className="text-lg font-bold">{pack.name}</h2>
              <p className="mt-4 text-4xl font-semibold">{formatRupees(pack.price)}</p>
              <p className="mt-2 text-slate-600">
                {pack.bids} {pack.bids === 1 ? 'bid' : 'bids'}
              </p>
              <p className="mt-1 text-sm font-semibold text-[#8c6a22]">
                {formatRupees(Math.round(pack.price / pack.bids))} per bid
              </p>
            </article>
          ))}
        </div>
        <div className="mt-10 max-w-3xl space-y-4 leading-relaxed text-slate-600">
          <p>
            These are the packages currently shown in the designer Buy Bids screen. Package prices and terms can
            change; the price and terms shown in the app at the time you buy are the ones that apply to that purchase.
            Please review any expiry, refund and tax terms shown during checkout before paying.
          </p>
          <p>
            A Bid Credit lets a designer submit a bid on a project. Buying credits does not guarantee that a bid
            will be accepted — homeowners choose the designer whose quote and approach fit them best.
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
          Nothing to post a project and receive bids on HexBridge. If you hire a designer, you agree and pay for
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
