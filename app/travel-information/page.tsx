import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Kenya Travel Information | Rose Safaris Africa",
  description: "Practical Kenya travel information covering documents, insurance, health preparation, safari conditions, luggage and guest responsibilities.",
  alternates: { canonical: "/travel-information" },
};

export default function Page() {
 return <main><nav className="nav solid"><Link className="brand" href="/">ROSE <span>SAFARIS AFRICA</span></Link><Link className="text-link dark-link" href="/">← Home</Link></nav><section className="legal-page"><p className="eyebrow dark">TRAVEL INFORMATION</p><h1>Travel Information & Customer Responsibilities</h1><p className="legal-lead">Important preparation guidance for guests travelling with Rose Safaris Africa.</p>
 <h2>Travel documents</h2><p>Travellers must hold valid passports and obtain visas, permits and other entry documents required for their nationality and destination. Requirements can change; customers should verify current requirements with the relevant authorities before travel.</p>
 <h2>Travel insurance</h2><p>Comprehensive travel insurance is strongly recommended and should cover medical treatment, emergency evacuation, trip cancellation, interruption, baggage and other risks appropriate to the journey.</p>
 <h2>Health and medical preparation</h2><p>Customers should obtain destination-appropriate medical and travel advice before departure, including advice relevant to their personal circumstances. Any material mobility, dietary or medical requirement that affects the itinerary should be communicated to Rose Safaris Africa as early as reasonably possible.</p>
 <h2>Safari conditions</h2><p>Wildlife sightings, road conditions, weather, conservation rules and local operating conditions are inherently variable. Guides and operators may adjust routes or activities for safety, conservation or operational reasons.</p>
 <h2>Luggage and personal belongings</h2><p>Customers should follow the luggage guidance provided for their itinerary, especially where small aircraft, safari vehicles or remote camps impose weight or size restrictions. Customers remain responsible for their personal belongings unless applicable law provides otherwise.</p>
 <h2>Customer conduct</h2><p>Guests are expected to follow reasonable instructions from guides, drivers, accommodation providers and activity operators, respect local communities and wildlife, and comply with applicable laws and conservation rules.</p>
 </section></main>;
}