import PublicShell, { PageHero, Section } from '../../components/PublicShell'
import { publicMetadata } from '../../lib/publicSite'

export const metadata = publicMetadata({
  title: 'HexBridge Terms of Use',
  description:
    'Terms of use for HexBridge, the pay-per-bid interior design marketplace in India: homeowner posting, designer Bid Credits, bids, payments and user responsibilities.',
  path: '/terms',
})

const SECTIONS = [
  ['1. What HexBridge is', 'HexBridge is an online marketplace that connects homeowners with interior designers and contractors in India. HexBridge provides the platform for posting projects, submitting bids and messaging after a bid is accepted. HexBridge is not a party to the design or execution contract between a homeowner and a designer, and does not itself design, build or supervise projects.'],
  ['2. Accounts', 'You must provide accurate information when creating an account and keep your login credentials and OTPs confidential. You are responsible for activity under your account. Choose the correct account type — Homeowner or Designer / Contractor — and tell us through Help & Support if you believe your account has been used without permission.'],
  ['3. Homeowner projects', 'Homeowners may post projects free of charge. Project details should be accurate and complete enough for designers to quote, including location, size, scope and timeline. Posting a project does not guarantee any number of bids, a response time, or a particular price.'],
  ['4. Designer bids and Bid Credits', 'Designers buy Bid Credit packages and spend credits to submit bids on projects they choose. Credits have no cash value outside HexBridge and may not be transferred or resold. Buying credits does not guarantee that a bid will be accepted or that work will be awarded. Package prices, credit expiry, refund eligibility and taxes, where applicable, are as shown on the website after login at the time of purchase; please review them before paying.'],
  ['5. Agreements between users', 'When a homeowner accepts a bid, the homeowner and designer should confirm the final scope, materials, price, payment schedule, timelines, warranty and cancellation terms directly with each other, preferably in writing, before work or payments begin. Each user is responsible for checking the other party’s identity, credentials, portfolio and references as they see fit.'],
  ['6. Payments', 'Payments for Bid Credits are processed through third-party payment providers. Payments for design or execution work are made between the homeowner and designer unless HexBridge clearly states otherwise for a specific feature. Do not share card details, passwords or OTPs with any user or over social media.'],
  ['7. Acceptable use', 'You must not post false, misleading, unlawful or infringing content; impersonate another person or business; scrape or misuse other users’ data; attempt to bypass bidding, messaging or payment systems; or use HexBridge to harass, spam or defraud anyone. We may suspend or remove accounts or content that breach these terms.'],
  ['8. Content you provide', 'You keep ownership of content you submit, such as project descriptions and bids. You give HexBridge permission to host and display that content as needed to operate the marketplace, including showing project requirements to designers and bids to the relevant homeowner. If you use the AI project assistant, the text you enter is processed by a third-party AI provider as described in our Privacy Policy; do not enter sensitive personal or financial details.'],
  ['9. Availability and changes', 'HexBridge is available across India, and features, packages and availability may change as the marketplace grows. We may update these terms and will post the revised version on this page with a new date. Continued use after an update means you accept the revised terms.'],
  ['10. Liability', 'To the extent permitted by applicable Indian law, HexBridge is not liable for the quality, safety, legality, pricing or completion of work agreed between users, or for losses arising from reliance on another user’s content. Nothing in these terms limits liability that cannot be limited by law.'],
  ['11. Governing law', 'These terms are governed by the laws of India. Disputes should first be raised through Help & Support after login so we can try to resolve them.'],
  ['12. Contact', 'Questions about these terms can be sent to prem@hexbridge.in, through Help & Support after login, or via Instagram at @hexbridge.in. How we handle personal information is described in our Privacy Policy.'],
]

export default function TermsPage() {
  return (
    <PublicShell>
      <PageHero
        eyebrow="Terms of use"
        title="HexBridge Terms of Use"
        intro="Plain-language terms for using HexBridge. DRAFT – last-updated date to be set when these terms are published."
      />
      <Section tone="white">
        <div className="mx-auto grid max-w-3xl gap-8">
          {SECTIONS.map(([title, body]) => (
            <section key={title}>
              <h2 className="text-2xl font-semibold">{title}</h2>
              <p className="mt-3 leading-relaxed text-slate-600">{body}</p>
            </section>
          ))}
        </div>
      </Section>
    </PublicShell>
  )
}
