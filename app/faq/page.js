import Link from 'next/link'
import PublicShell, { CtaButtons, PageHero, Section } from '../../components/PublicShell'
import { publicMetadata } from '../../lib/publicSite'
import { FAQS } from '../../lib/faqs'

export const metadata = publicMetadata({
  title: 'HexBridge FAQ — Interior Design Marketplace in India',
  description:
    'Answers about HexBridge across India: free project posting for homeowners, designer Bid Credits, how bidding and messaging work, and where HexBridge is available.',
  path: '/faq',
})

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
