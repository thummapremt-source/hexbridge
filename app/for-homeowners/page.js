import Link from 'next/link'
import PublicShell, { PageHero, Section } from '../../components/PublicShell'
import { publicMetadata } from '../../lib/publicSite'

export const metadata = publicMetadata({
  title: 'Post Your Interior Design Project Free in Hyderabad & Telangana',
  description:
    'Homeowners in Hyderabad, Telangana and India can post an interior design project free on HexBridge and compare quotes from designers who pay Bid Credits to bid.',
  path: '/for-homeowners',
})

export default function ForHomeownersPage() {
  return (
    <PublicShell>
      <PageHero
        eyebrow="For homeowners"
        title="Describe your home once. Let designers compete for it."
        intro="Posting a project on HexBridge is free. Designers spend Bid Credits to quote, so the bids you receive come from people who actively chose your project."
      >
        <Link
          href="/login?mode=signup&role=homeowner"
          className="mt-8 inline-flex min-h-12 items-center justify-center rounded-xl bg-[#d4a843] px-6 py-3 font-bold text-[#1a2a3a] transition hover:bg-[#e1b951]"
        >
          Post a project — free
        </Link>
      </PageHero>
      <Section title="Why homeowners use HexBridge" tone="white">
        <div className="grid gap-5 md:grid-cols-3">
          {[
            ['Free to post', 'You do not pay HexBridge to post a project or receive bids.'],
            ['Less spam', 'Messaging unlocks after you accept a bid, instead of every enquiry reaching your phone.'],
            ['Quotes side by side', 'Compare the bids you receive in one place before you decide who to speak with.'],
          ].map(([title, body]) => (
            <article key={title} className="rounded-2xl border border-slate-200 p-6">
              <h2 className="text-xl font-semibold">{title}</h2>
              <p className="mt-3 leading-relaxed text-slate-600">{body}</p>
            </article>
          ))}
        </div>
        <div className="mt-10 max-w-3xl space-y-4 leading-relaxed text-slate-600">
          <h2 className="text-2xl font-semibold text-[#1a2a3a]">Get better bids with a clearer brief</h2>
          <p>
            Include your location, BHK size, rooms in scope, preferred style, must-have items and your expected
            timeline. A clear brief helps designers quote for the same work, which makes bids easier to compare.
          </p>
          <p>
            HexBridge is starting in Hyderabad and Telangana and opening city by city. The number and timing of
            bids can vary by location and project, so treat the first bids as the start of a conversation — confirm
            scope, materials, payment terms and timelines directly with the designer before you commit.
          </p>
        </div>
      </Section>
    </PublicShell>
  )
}
