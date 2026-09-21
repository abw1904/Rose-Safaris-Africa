import Link from "next/link";

export default function Page() {
  return <main style={{maxWidth: "820px", margin: "0 auto", padding: "80px 24px", fontFamily: "Arial, sans-serif", lineHeight: 1.7}}>
    <Link href="/">← Rose Safaris Africa</Link>
    <h1 style={{marginTop: "40px"}}>Cancellation & Refund Policy</h1>
    <p>Cancellation rights, supplier cancellation charges, non-refundable components and refund timing depend on the booking and the suppliers involved. The cancellation terms applicable to a trip will be stated in its quote or booking confirmation.

Where a refund is approved, Rose Safaris Africa will communicate the amount and method of refund. Payment-provider processing times may affect when funds appear in the customer's account.

This policy is a framework and must be reviewed against the actual supplier contracts, customer terms and applicable Kenyan consumer requirements before accepting bookings.</p>
  </main>;
}
