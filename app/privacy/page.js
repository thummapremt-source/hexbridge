import PublicShell, { PageHero, Section } from '../../components/PublicShell'
import { publicMetadata } from '../../lib/publicSite'

export const metadata = publicMetadata({
  title: 'HexBridge Privacy Policy',
  description:
    'Privacy policy for HexBridge, the interior design marketplace in India: what account, project, bid and payment information is collected, how it is used and shared, and your choices.',
  path: '/privacy',
})

const SECTIONS = [
  ['1. Information we collect', 'Account information such as your name, email address, phone number, account type and profile details you provide; project information homeowners submit, such as location, home size, style and requirements; bids and messages exchanged through HexBridge; Bid Credit purchase records (payment card details are handled by payment providers, not stored by HexBridge); support requests; and basic technical information such as device, browser and usage logs needed to operate and secure the service.'],
  ['2. How we use information', 'To create and manage accounts; show projects to designers and bids to homeowners; enable messaging after a bid is accepted; process Bid Credit purchases; provide support; prevent fraud, spam and misuse; understand how the marketplace is used; and improve HexBridge as it opens in Hyderabad, Telangana and other Indian cities.'],
  ['3. What other users can see', 'Designers can see project requirements homeowners post so they can decide whether to bid. Homeowners can see bids submitted on their projects. After a bid is accepted, the homeowner and designer can message each other through HexBridge. Please avoid putting sensitive personal or financial details in project descriptions or bids.'],
  ['4. Service providers', 'We use service providers for hosting, authentication, database, payments, analytics and communications. They process information only as needed to provide those services to HexBridge. We do not sell your personal information.'],
  ['5. Cookies and local storage', 'HexBridge uses cookies or similar storage needed for sign-in, security and remembering preferences. Your browser controls may let you block or delete them, but parts of the service may not work correctly if you do.'],
  ['6. Data retention and security', 'We keep information for as long as needed to operate your account, meet legal and accounting obligations, resolve disputes and enforce our terms. We use reasonable technical and organisational measures to protect information, but no online service can guarantee absolute security. Keep your password and OTPs private.'],
  ['7. Your choices', 'You can update profile information in your account. To ask about access, correction or deletion of your personal information, or to close your account, contact us through in-app Help & Support. We may need to verify your identity and may retain some records where required by law or for legitimate business purposes such as payment records.'],
  ['8. Children', 'HexBridge is intended for adults entering into home design projects and business arrangements. It is not directed at children.'],
  ['9. Changes to this policy', 'We may update this policy as HexBridge grows and will post the revised version on this page with a new date. Material changes may also be communicated in the app or by email where appropriate.'],
  ['10. Contact', 'Privacy questions can be sent through Help & Support inside your HexBridge account or via Instagram at @hexbridge.in. Please do not send passwords, OTPs or payment card details through social media.'],
]

export default function PrivacyPage() {
  return (
    <PublicShell>
      <PageHero
        eyebrow="Privacy policy"
        title="HexBridge Privacy Policy"
        intro="What information HexBridge collects, why, and the choices you have. Last updated 19 December 2026."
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
