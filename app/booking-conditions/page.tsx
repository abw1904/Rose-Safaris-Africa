import Link from "next/link";

export default function Page() {
  return <main style={{maxWidth: "820px", margin: "0 auto", padding: "80px 24px", fontFamily: "Arial, sans-serif", lineHeight: 1.7}}>
    <Link href="/">← Rose Safaris Africa</Link>
    <h1 style={{marginTop: "40px"}}>Booking Conditions</h1>
    <p>Quotes are subject to availability until confirmed. Prices, dates, accommodation, transport and activities are based on the confirmed itinerary and may be subject to supplier availability.

Customers should review the itinerary, traveller details, payment schedule, inclusions, exclusions and cancellation terms before accepting a quote. Changes after confirmation may result in additional supplier charges.

The final booking confirmation is the controlling record for the specific journey.</p>
  </main>;
}
