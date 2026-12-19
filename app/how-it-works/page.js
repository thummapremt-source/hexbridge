import PublicShell, { CtaButtons, PageHero, Section } from '../../components/PublicShell'
import { publicMetadata } from '../../lib/publicSite'

export const metadata = publicMetadata({
  title: 'How HexBridge Works for Homeowners & Designers',
  description:
    'How HexBridge works in Hyderabad, Telangana and India: homeowners post interior design projects free, designers spend Bid Credits to quote, and messaging unlocks after a bid is accepted.',
  path: '/how-it-works',
})

const STEPS = [
  ['Create your account', 'Choose Homeowner or Designer / Contractor when you sign up with email or mobile OTP.'],
  ['Post or browse a project', 'Homeowners describe the home, location, style and requirements. Designers browse open projects and choose the ones that fit their work.'],
  ['Designers spend Bid Credits to quote', 'A designer who wants a project uses Bid Credits to submit a bid. There is no monthly listing subscription on HexBridge.'],
  ['Compare bids in one place', 'The homeowner reviews the quotes received instead of tracking separate calls and messages from every enquiry.'],
  ['Accept a bid to connect', 'Messaging unlocks after the homeowner accepts a bid. From there, both sides can discuss scope, site visits, timelines and the final agreement directly.'],
]

export default function HowItWorksPage() {
  return (
    <PublicShell>
      <PageHero
        eyebrow="How it works"
        title="One brief. Competing quotes. No open inbox."
        intro="HexBridge connects homeowners and interior designers in Hyderabad, Telangana and across India with a simple rule: homeowners post free, and designers pay only when they bid."
      >
        <CtaButtons className="mt-8" />
      </PageHero>
      <Section title="The process, step by step" tone="white">
        <ol className="grid gap-5">
          {STEPS.map(([title, body], index) => (
            <li key={title} className="flex gap-4 rounded-2xl border border-slate-200 p-6">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#1a2a3a] font-bold text-[#d4a843]">
                {index + 1}
              </span>
              <div>
                <h2 className="text-xl font-semibold">{title}</h2>
                <p className="mt-2 leading-relaxed text-slate-600">{body}</p>
              </div>
            </li>
          ))}
        </ol>
        <p className="mt-8 max-w-3xl leading-relaxed text-slate-600">
          HexBridge is a marketplace, not the contractor for your project. Always confirm the final scope,
          materials, price, payment schedule and timeline with the designer you choose before work begins.
        </p>
      </Section>
    </PublicShell>
  )
}
