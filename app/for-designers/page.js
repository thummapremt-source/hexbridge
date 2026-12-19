import Link from 'next/link'
import PublicShell, { PageHero, Section } from '../../components/PublicShell'
import { publicMetadata } from '../../lib/publicSite'

export const metadata = publicMetadata({
  title: 'Interior Design Projects for Designers in Hyderabad & Telangana',
  description:
    'Interior designers and contractors in Hyderabad, Telangana and India can join HexBridge and pay Bid Credits only for projects they choose to quote on — no monthly listing subscription.',
  path: '/for-designers',
})

export default function ForDesignersPage() {
  return (
    <PublicShell>
      <PageHero
        eyebrow="For designers & contractors"
        title="Pay for the projects you bid on. Nothing else."
        intro="HexBridge is a pay-per-bid marketplace starting in Hyderabad and Telangana. Browse homeowner requirements, choose the projects that fit your studio, and spend Bid Credits only when you quote."
      >
        <Link
          href="/login?mode=signup&role=designer"
          className="mt-8 inline-flex min-h-12 items-center justify-center rounded-xl bg-[#d4a843] px-6 py-3 font-bold text-[#1a2a3a] transition hover:bg-[#e1b951]"
        >
          Join as a designer
        </Link>
      </PageHero>
      <Section title="A fairer way to find interior projects" tone="white">
        <div className="grid gap-5 md:grid-cols-3">
          {[
            ['No monthly subscription', 'You are not paying to sit in a directory whether or not suitable projects appear.'],
            ['Choose your projects', 'Read the requirement first, then decide if the home, location and scope fit your team.'],
            ['Direct connection after acceptance', 'When a homeowner accepts your bid, messaging unlocks so you can discuss the project directly.'],
          ].map(([title, body]) => (
            <article key={title} className="rounded-2xl border border-slate-200 p-6">
              <h2 className="text-xl font-semibold">{title}</h2>
              <p className="mt-3 leading-relaxed text-slate-600">{body}</p>
            </article>
          ))}
        </div>
        <div className="mt-10 max-w-3xl space-y-4 leading-relaxed text-slate-600">
          <h2 className="text-2xl font-semibold text-[#1a2a3a]">Bid with your eyes open</h2>
          <p>
            Check the project location, size, style and requirements before spending credits. A focused bid that
            explains your approach, inclusions and next step gives the homeowner more to compare than a price alone.
          </p>
          <p>
            HexBridge is opening city by city, starting in Hyderabad and Telangana, so project availability will
            grow market by market. See current Bid Credit packages on the{' '}
            <Link href="/pricing" className="font-bold text-[#8c6a22] underline underline-offset-4">
              pricing page
            </Link>
            .
          </p>
        </div>
      </Section>
    </PublicShell>
  )
}
