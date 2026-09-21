import Link from "next/link";

export default function Page() {
  return <main style={{maxWidth: "820px", margin: "0 auto", padding: "80px 24px", fontFamily: "Arial, sans-serif", lineHeight: 1.7}}>
    <Link href="/">← Rose Safaris Africa</Link>
    <h1 style={{marginTop: "40px"}}>Privacy Notice</h1>
    <p>Rose Safaris Africa collects information needed to respond to enquiries, prepare quotes, arrange bookings, process payments, coordinate suppliers and provide customer support. This may include names, contact details, travel preferences, booking information and payment transaction references.

Payment card details should be handled by the payment provider rather than stored directly by Rose Safaris Africa. Information may be shared with relevant suppliers only where necessary to deliver the booked travel services.

Customers may contact Rose Safaris Africa to request access, correction or other rights available under applicable data-protection law. Retention periods, lawful bases, processor arrangements and contact details should be completed and reviewed for the actual business before launch.</p>
  </main>;
}
