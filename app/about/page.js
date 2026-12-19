import PublicShell, { CtaButtons, PageHero, Section } from '../../components/PublicShell'
import { publicMetadata } from '../../lib/publicSite'

export const metadata = publicMetadata({
  title: 'About HexBridge — Bridging Homes & Designers in India',
  description:
    'HexBridge is a pay-per-bid interior design marketplace founded in India, starting in Hyderabad and Telangana, built to reduce spam for homeowners and wasted lead spend for designers.',
  path: '/about',
})

export default function AboutPage() {
  return (
    <PublicShell>
      <PageHero
        eyebrow="About HexBridge"
        title="Bridging homes & designers."
        intro="HexBridge was built around a simple frustration: homeowners get endless calls and hard-to-compare quotes, while designers spend marketing money on low-intent leads."
      />
      <Section tone="white">
        <div className="mx-auto max-w-3xl space-y-5 text-lg leading-relaxed text-slate-600">
          <p>
            Our answer is a transparent bidding marketplace. A homeowner posts a detailed requirement free.
            Designers who want that project spend Bid Credits to quote. The homeowner compares bids and accepts
            the right one — and only then does messaging open.
          </p>
          <p>
            That model aligns both sides. Homeowners are not paying to ask for quotes. Designers are not paying a
            monthly fee to sit in a directory; they pay for project-specific opportunities they chose themselves.
          </p>
          <p>
            HexBridge is starting in Hyderabad and Telangana, opening city by city so each local market has both
            homeowners and designers active together, with the ambition to serve interior projects across India.
          </p>
          <p className="font-bold text-[#1a2a3a]">
            Homeowners never pay to post. Designers pay only when they bid.
          </p>
          <CtaButtons className="pt-3" />
        </div>
      </Section>
    </PublicShell>
  )
}
