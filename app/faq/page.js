import Link from 'next/link'
import PublicShell, { CtaButtons, PageHero, Section } from '../../components/PublicShell'
import { publicMetadata } from '../../lib/publicSite'
import { BID_TIER_COSTS, CREDIT_PACKAGES, FREE_CREDITS_ON_VERIFICATION, formatRupees } from '../../lib/pricing'

export const metadata = publicMetadata({
  title: 'HexBridge FAQ — Interior Design Marketplace in India',
  description:
    'Answers about HexBridge across India: free project posting for homeowners, designer Bid Credits, how bidding and messaging work, and where HexBridge is available.',
  path: '/faq',
})

const FAQS = [
  ['What is HexBridge?', 'HexBridge is a pay-per-bid interior design marketplace in India. Homeowners post projects for free, and interior designers or contractors use Bid Credits to submit quotes.'],
  ['Where is HexBridge available?', 'HexBridge is available to homeowners and designers across India. Homeowners select their state and town or city when posting. The number of projects and designers can vary by location.'],
  ['Does it cost anything for homeowners?', 'No. Posting a project and receiving bids is free for homeowners. If you hire a designer, you agree the terms and pay for that work directly with them.'],
  ['How do designers pay?', `Designers buy Bid Credit packs and use credits to bid on the projects they choose. There is no monthly listing subscription. ${BID_TIER_COSTS.map((t) => `${t.name} bids cost ${t.credits} credit${t.credits === 1 ? '' : 's'}`).join(', ')}.`],
  ['Can a designer bid more than once on the same project?', 'Yes. A designer may place another bid on the same project with a different quotation, for example a second option with different materials or scope. Bid Credits are deducted for each bid submitted.'],
  ['What is Founding Designer launch pricing?', `For the first 3 months, ${CREDIT_PACKAGES.map((p) => `${p.name} is ${p.credits} credits for ${formatRupees(p.launchPrice)} (regular ${formatRupees(p.regularPrice)})`).join(', ')}. Designers who join during the first 3 months keep launch pricing for 6 months. New designers receive ${FREE_CREDITS_ON_VERIFICATION} free credits once their profile is complete and verified.`],
  ['What if a project tier is wrong?', 'The tier is set from the scope and finish level. For example, a single wardrobe with a standard finish is Essentials work, not Luxury, and a villa with standard materials is not Luxury either. Luxury requires a large scope and a luxury finish. Designers see the full brief before any credits are deducted and can report a tier mismatch. If HexBridge corrects a tier downwards after bids are placed, designers are refunded the credit difference.'],
  ['When can a designer message me?', 'Messaging opens only after a homeowner accepts a bid. This keeps the homeowner’s inbox closed to general enquiries and spam.'],
  ['How many bids will my project receive?', 'That depends on your city, the project type and how clear the brief is. HexBridge does not guarantee a number of bids or a response time. A detailed brief with location, size, style and timeline helps designers quote accurately.'],
  ['Does buying Bid Credits guarantee work?', 'No. Credits allow a designer to submit a bid. The homeowner decides which bid to accept based on price, approach and fit.'],
  ['Is HexBridge the contractor for my project?', 'No. HexBridge connects homeowners and designers. Confirm scope, materials, price, payment schedule, warranty and timeline directly with the designer you hire, in writing, before work begins.'],
  ['How do I get help?', 'Use Help & Support after login. You can also reach us on Instagram at @hexbridge.in.'],
]

export default function FaqPage() {
  return (
    <PublicShell>
      <PageHero
        eyebrow="FAQ"
        title="Questions, answered plainly."
        intro="How free project posting, designer Bid Credits and bid acceptance work on HexBridge."
      />
      <Section tone="white">
        <div className="mx-auto grid max-w-3xl gap-4">
          {FAQS.map(([question, answer]) => (
            <article key={question} className="rounded-2xl border border-slate-200 p-6">
              <h2 className="text-xl font-semibold">{question}</h2>
              <p className="mt-3 leading-relaxed text-slate-600">{answer}</p>
            </article>
          ))}
        </div>
        <div className="mx-auto mt-10 max-w-3xl">
          <p className="leading-relaxed text-slate-600">
            Still deciding? Read{' '}
            <Link href="/how-it-works" className="font-bold text-[#8c6a22] underline underline-offset-4">
              how HexBridge works
            </Link>{' '}
            or start with a free account.
          </p>
          <CtaButtons className="mt-6" />
        </div>
      </Section>
    </PublicShell>
  )
}
