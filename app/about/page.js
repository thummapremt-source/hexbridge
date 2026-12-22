import PublicShell, { CtaButtons, PageHero, Section } from '../../components/PublicShell'
import { FOUNDER_STORY, publicMetadata } from '../../lib/publicSite'

export const metadata = publicMetadata({
  title: 'About HexBridge — Bridging Homes & Designers in India',
  description:
    'HexBridge founder Prem is an interior designer who waited almost a year after graduation for his first site. HexBridge, for homeowners and designers across India, is built to close the gap between new designers and homeowners.',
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
        <figure className="mx-auto max-w-3xl rounded-3xl border border-[#06392f]/50 bg-[#e6efea] p-6 sm:p-10">
          <blockquote className="text-xl leading-relaxed text-[#06392f] sm:text-2xl">
            “{FOUNDER_STORY}”
          </blockquote>
          <figcaption className="mt-6 font-bold text-[#0b5c4a]">— Prem, Founder, HexBridge</figcaption>
        </figure>
      </Section>
      <Section>
        <div className="mx-auto max-w-3xl space-y-5 text-lg leading-relaxed text-slate-600">
          <p>
            Our answer is a transparent bidding marketplace. A homeowner posts a detailed requirement for free.
            Designers who want the project use Bid Credits to quote. The homeowner compares the bids and accepts
            the right one, and only then does messaging open.
          </p>
          <p>
            This model works for both sides. Homeowners do not pay to request quotes. Designers do not pay a
            monthly fee to sit in a directory; they pay only for the specific projects they choose to bid on.
          </p>
          <p>
            HexBridge serves homeowners and designers across India. Homeowners select their state and town or city, and designers choose projects within their service areas.
          </p>
          <p className="font-bold text-[#06392f]">
            Homeowners never pay to post. Designers pay only when they bid.
          </p>
          <CtaButtons className="pt-3" />
        </div>
      </Section>
    </PublicShell>
  )
}
