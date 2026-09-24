import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacy & Data Protection | Rose Safaris Africa",
  description: "Learn how Rose Safaris Africa handles personal information for enquiries, bookings, payments and travel services.",
  alternates: { canonical: "/privacy" },
};
export default function Page() {
  return (
    <main>
      <nav className="nav solid">
        <Link className="brand" href="/">ROSE <span>SAFARIS AFRICA</span></Link>
        <Link className="text-link dark-link" href="/">← Home</Link>
      </nav>
      <section className="legal-page">
        <p className="eyebrow dark">CUSTOMER INFORMATION</p>
        <h1>Privacy & Data Protection Policy</h1>
        <p className="legal-lead">How Rose Safaris Africa collects, uses, protects and shares personal information when providing travel services.</p>

        <h2>1. Information we collect</h2>
        <p>We may collect names, email addresses, telephone numbers, country of residence, travel dates, traveller preferences, journey requests, booking information, communications, payment transaction references and information needed to arrange requested travel services. We do not intentionally store full payment-card details on our website.</p>

        <h2>2. Why we use information</h2>
        <p>We use personal information to respond to enquiries, prepare quotations, create and administer bookings, process or reconcile payments, coordinate suppliers, provide customer support, send transactional communications, maintain records and meet legal or operational obligations.</p>

        <h2>3. Lawful processing</h2>
        <p>Depending on the purpose, processing may be necessary to take steps at the customer's request before entering a contract, perform a contract, comply with a legal obligation, protect vital interests, or pursue a legitimate interest that does not override applicable privacy rights. Where consent is required, we will seek it in an appropriate manner.</p>

        <h2>4. Sharing with service providers</h2>
        <p>Relevant information may be shared with accommodation providers, transport providers, guides, activity operators, payment providers, email providers, technology providers and other suppliers where reasonably necessary to provide or administer the journey. We aim to limit disclosures to information relevant to the service being provided.</p>

        <h2>5. International processing</h2>
        <p>Some technology or travel-service providers may process information outside Kenya. Where personal data is transferred outside Kenya, Rose Safaris Africa will apply the safeguards and legal requirements applicable to that transfer.</p>

        <h2>6. Security</h2>
        <p>We use reasonable technical and organisational measures designed to protect personal information against unauthorized access, loss, misuse, alteration or disclosure. No internet-based system can guarantee absolute security.</p>

        <h2>7. Retention</h2>
        <p>We retain personal information only for as long as reasonably necessary for the purposes for which it was collected, including booking administration, customer support, accounting, legal obligations, dispute resolution and legitimate business record-keeping. Retention periods may vary by record type.</p>

        <h2>8. Your rights</h2>
        <p>Subject to applicable law and any lawful limitations, you may request information about processing, access to your personal data, correction of inaccurate information, deletion where applicable, restriction or objection to certain processing, and other rights available under Kenyan data-protection law.</p>

        <h2>9. Marketing communications</h2>
        <p>Transactional messages relating to enquiries, quotes, bookings, payments and service changes may be sent when necessary to provide the service. Marketing communications will be handled in accordance with applicable consent and opt-out requirements.</p>

        <h2>10. Privacy requests and complaints</h2>
        <p>Privacy requests can be sent to <a href="mailto:bookings@rosesafarisafrica.com">bookings@rosesafarisafrica.com</a>. Please provide enough information for us to identify the relevant account or booking. You may also have the right to complain to the Office of the Data Protection Commissioner in Kenya.</p>

        <p className="legal-note">This policy should be kept aligned with Rose Safaris Africa&apos;s actual data processors, retention schedule, cross-border transfer arrangements and internal data-protection procedures.</p>
      </section>
    </main>
  );
}
