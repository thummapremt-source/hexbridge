import Link from 'next/link'
import PublicShell, { PageHero, Section } from '../../components/PublicShell'
import { publicMetadata } from '../../lib/publicSite'

export const metadata = publicMetadata({
  title: 'Contact HexBridge',
  description:
    'Contact HexBridge, the interior design marketplace for homeowners and designers across India, through Help & Support after login or Instagram @hexbridge.in.',
  path: '/contact',
})

export default function ContactPage() {
  return (
    <PublicShell>
      <PageHero
        eyebrow="Contact"
        title="Talk to HexBridge."
        intro="For account, project, bid or payment questions, the fastest route is Help & Support inside your HexBridge account, where your request is linked to your profile."
      />
      <Section tone="white">
        <div className="grid gap-5 md:grid-cols-2">
          <article className="rounded-2xl border border-slate-200 p-6 sm:p-8">
            <h2 className="text-2xl font-semibold">Help &amp; Support after login</h2>
            <p className="mt-3 leading-relaxed text-slate-600">
              Sign in and open Help &amp; Support from your dashboard to send a request about your account,
              project, bids or Bid Credits.
            </p>
            <Link
              href="/login"
              className="mt-6 inline-flex min-h-12 items-center justify-center rounded-xl bg-[#26221f] px-6 py-3 font-bold text-white transition hover:bg-[#3a332e]"
            >
              Sign in for support
            </Link>
          </article>
          <article className="rounded-2xl border border-slate-200 p-6 sm:p-8">
            <h2 className="text-2xl font-semibold">Instagram</h2>
            <p className="mt-3 leading-relaxed text-slate-600">
              Follow HexBridge and message us on Instagram. Please do not share passwords, OTPs or payment details
              over social media.
            </p>
            <a
              href="https://www.instagram.com/hexbridge.in/"
              target="_blank"
              rel="noreferrer"
              className="mt-6 inline-flex min-h-12 items-center justify-center rounded-xl bg-[#b9552f] px-6 py-3 font-bold text-[#26221f] transition hover:bg-[#e1b951]"
            >
              @hexbridge.in on Instagram
            </a>
          </article>
        </div>
        <p className="mt-8 max-w-3xl leading-relaxed text-slate-600">
          HexBridge is for homeowners and designers across India. Create an account and select your state and town or city to get started.
        </p>
      </Section>
    </PublicShell>
  )
}
