import PublicShell, { CtaButtons, PageHero, Section } from '../../components/PublicShell'
import { FOUNDER_STORY, publicMetadata } from '../../lib/publicSite'

export const metadata = publicMetadata({
  title: 'About HexBridge — Bridging Homes & Designers in India',
  description:
    'HexBridge founder Prem is an interior designer who waited almost a year after graduation for his first site. HexBridge, starting in Hyderabad and Telangana, is built to close the gap between new designers and homeowners.',
  path: '/about',
})

export default function AboutPage() {
  return (
    <PublicShell>
      <PageHero
        eyebrow="About HexBridge"
        title="Bridging homes & designers."
        intro="HexBridge was built around a simple frustration: homeowners get endless calls and hard-to-compare quotes, while designers — especially new graduates — struggle to reach their first projects."
      />
      <Section title="Why I built HexBridge" tone="white">
        <figure className="mx-auto max-w-3xl rounded-3xl border border-[#d4a843]/50 bg-[#f8f7f3] p-6 sm:p-10">
          <blockquote className="text-xl leading-relaxed text-[#1a2a3a] sm:text-2xl">
            “{FOUNDER_STORY}”
          </blockquote>
          <figcaption className="mt-6 font-bold text-[#8c6a22]">— Prem, Founder, HexBridge</figcaption>
        </figure>
      </Section>
      <Section>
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
