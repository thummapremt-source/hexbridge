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
  ['2. How we use information', 'To create and manage accounts; show projects to designers and bids to homeowners; enable messaging after a bid is accepted; process Bid Credit purchases; provide support; prevent fraud, spam and misuse; understand how the marketplace is used; and improve HexBridge for homeowners and designers across India.'],
  ['3. What other users can see', 'Before a bid is accepted: signed-in designers can see open projects, including the project details, location (state and town or city), any site measurements and the homeowner’s name. Floor plans are stored privately and can be opened by the homeowner who uploaded them, by designers who have completed verification while the project is open, and by a designer whose bid on the project has been accepted. A homeowner can see the bids on their own projects and each bidding designer’s profile, such as name, studio name, city, experience, service areas, specialisations, portfolio and Instagram links, and verification status. Mobile numbers are not shown to the other party at this stage. After a bid is accepted: the homeowner can see the accepted designer’s mobile number, and the accepted designer can see the homeowner’s name and mobile number, so that they can contact each other directly. They can also message each other through HexBridge. HexBridge administrators can access account, project, bid and contact details where needed to verify designers, provide support, resolve disputes and prevent misuse. Please avoid putting sensitive personal or financial details in project descriptions, bids or messages.'],
  ['4. Service providers and AI processing', 'We use service providers for hosting, authentication, database, file storage, payments (currently Razorpay) and communications. They process information only as needed to provide those services to HexBridge. HexBridge also offers an AI project assistant. When you use it, the text you type into the assistant is sent to DeepSeek, a third-party AI provider, through its API (api.deepseek.com) so that it can generate a reply. Our assistant is set up not to ask for personal contact details, but please do not enter phone numbers, addresses, passwords, OTPs, payment details or other sensitive information into it. Because these providers may process data on servers outside India, your information may be transferred outside India. We do not sell your personal information.'],
  ['5. Cookies and local storage', 'HexBridge uses cookies or similar storage needed for sign-in, security and remembering preferences. Your browser controls may let you block or delete them, but parts of the service may not work correctly if you do.'],
  ['6. Data retention, security and breach notice', 'We keep account, project, bid and message information while your account is active. After you ask us to close your account and we verify the request, we delete or anonymise this information within 90 days, unless a longer period is needed to meet legal and accounting obligations, resolve disputes or enforce our terms. Bid Credit purchase and payment records are kept for as long as required by applicable tax and accounting law. HexBridge does not store the prompts you enter into the AI assistant or its replies; how DeepSeek handles them is governed by DeepSeek’s own terms and privacy policy. We use reasonable technical and organisational measures to protect information, but no online service can guarantee absolute security. Keep your password and OTPs private. If we become aware of a personal data breach that affects you, we will notify you and the relevant authorities as required by applicable Indian law, in the manner and within the time that law requires.'],
  ['7. Your choices and grievances', 'You can update profile information in your account. To ask about access, correction or deletion of your personal information, to withdraw consent, or to close your account, email prem@hexbridge.in or contact us through Help & Support after login. We may need to verify your identity and may retain some records where required by law or for legitimate business purposes such as payment records. If you have a privacy complaint or grievance, write to prem@hexbridge.in; we will acknowledge it and acknowledge it within 7 days and aim to resolve it within 30 days.'],
  ['8. Children', 'HexBridge is intended for adults entering into home design projects and business arrangements. It is not directed at children.'],
  ['9. Changes to this policy', 'We may update this policy as HexBridge grows and will post the revised version on this page with a new date. Material changes may also be communicated on the website after login or by email where appropriate.'],
  ['10. Contact', 'Privacy questions, grievances and data requests can be sent to prem@hexbridge.in, through Help & Support after login, or via Instagram at @hexbridge.in. Please do not send passwords, OTPs or payment card details by email or social media.'],
]

export default function PrivacyPage() {
  return (
    <PublicShell>
      <PageHero
        eyebrow="Privacy policy"
        title="HexBridge Privacy Policy"
        intro="What information HexBridge collects, why, and the choices you have. DRAFT – last-updated date to be set when this policy is published."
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
