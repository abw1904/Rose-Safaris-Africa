import type { Metadata } from "next";
import Link from "next/link";
import SiteNav from "@/components/site-nav";

export const metadata: Metadata = {
  title: "Luxury Lodges & Curated Stays in Kenya | Rose Safaris Africa",
  description: "Discover carefully considered safari camps, lodges, city hotels and coastal stays across Kenya for a private journey.",
  alternates: { canonical: "/luxury-lodges" },
};

const stayStyles = [
  ["SAFARI CAMPS", "Closer to the wilderness", "Well-appointed tented camps can bring a more immersive sense of place to a safari journey."],
  ["SAFARI LODGES", "Comfort in the wild", "Refined lodges can provide a different balance of comfort, setting and access to the landscapes you have come to experience."],
  ["CITY STAYS", "A considered Nairobi base", "For Nairobi, we can consider refined city hotels, boutique properties and private options according to the role the city plays in your journey."],
  ["COASTAL RETREATS", "The Indian Ocean chapter", "For the coast, we can consider beachfront, boutique and other distinctive stays around your preferred pace."],
  ["PRIVATE STAYS", "Space for your group", "Where suitable and available, villa-style or more private accommodation can be considered for families and private groups."],
];

const destinations = [
  ["MAASAI MARA", "Tented camps, safari lodges and distinctive stays shaped around time in the field.", "/destinations/maasai-mara"],
  ["AMBOSELI", "Accommodation that complements open plains, wildlife and the mountain horizon.", "/destinations/amboseli"],
  ["SAMBURU", "Northern Kenya stays that reinforce a more remote and intimate safari.", "/destinations/samburu"],
  ["TSAVO", "Accommodation suited to vast wilderness, red-earth landscapes and a slower safari rhythm.", "/destinations/tsavo"],
  ["LAKE NAIVASHA", "Lakeside and boutique stays that make the Rift Valley chapter feel restorative.", "/destinations/lake-naivasha"],
  ["LAKE NAKURU", "Comfortable bases for wildlife, birdlife and the drama of the Rift Valley.", "/destinations/lake-nakuru"],
  ["LAIKIPIA", "Intimate conservancy stays where accommodation and activities can shape each other.", "/destinations/laikipia"],
  ["NAIROBI", "City stays matched to dining, culture, arrival, departure and the wider route.", "/destinations/nairobi"],
  ["DIANI COAST", "Beachfront, boutique and private coastal options around a slower final chapter.", "/destinations/diani"],
  ["WATAMU", "Boutique, beachfront and private stays for a quieter northern coast experience.", "/destinations/watamu"],
  ["MALINDI", "Distinctive coastal stays matched to Indian Ocean time and Swahili character.", "/destinations/malindi"],
];

export default function LuxuryLodgesPage() {
  return <main><SiteNav variant="full" />
    <section className="page-hero">
      <p className="eyebrow dark">CURATED STAYS · KENYA</p>
      <h1>Where you stay<br/><em>is part of the journey.</em></h1>
      <p>We consider accommodation as carefully as the route itself — matching the character of the stay to your destination, travel style, occasion and pace.</p>
    </section>

    <section className="section">
      <div className="section-head"><div><p className="eyebrow dark">A MORE CONSIDERED APPROACH</p><h2>Not just a room.<br/><em>The right setting.</em></h2></div></div>
      <div className="lead"><p>A premium Kenya journey is shaped by more than the places on a map. The camp after a long game drive, the coastal retreat at the end of a safari and the privacy of your accommodation all influence how the journey feels.</p><p>We use your brief to identify stays that fit the journey we are building with you. Property selection is subject to dates, availability and the requirements of your itinerary.</p></div>
    </section>

    <section className="dark-section section">
      <p className="eyebrow">STAY STYLES</p><h2>Different places.<br/><em>One considered journey.</em></h2>
      <div className="feature-grid">{stayStyles.map(([label,title,description]) => <div key={label}><span>{label}</span><h3>{title}</h3><p>{description}</p></div>)}</div>
    </section>

    <section className="section">
      <div className="section-head"><div><p className="eyebrow dark">BY DESTINATION</p><h2>Let the stay<br/><em>fit the place.</em></h2></div></div>
      <div className="feature-grid">{destinations.map(([label,description,href]) => <div key={label}><span>{label}</span><p>{description}</p><Link className="text-link dark-link" href={href}>Explore the destination →</Link></div>)}</div>
    </section>

    <section className="section">
      <div className="section-head"><div><p className="eyebrow dark">HOW WE SELECT</p><h2>Built around<br/><em>your brief.</em></h2></div></div>
      <div className="feature-grid"><div><span>01</span><h3>Your travel style</h3><p>Tell us whether you prefer intimate, contemporary, classic safari, beachfront, private or a combination of styles.</p></div><div><span>02</span><h3>Your priorities</h3><p>We consider location, atmosphere, privacy, experience and how the accommodation fits into the wider route.</p></div><div><span>03</span><h3>Your dates</h3><p>Recommendations depend on availability. We confirm what can actually be arranged before it becomes part of your proposal.</p></div></div>
    </section>

    <section className="statement"><div><p className="eyebrow">ROSE SAFARIS AFRICA</p><h2>Tell us what<br/><em>luxury means to you.</em></h2><p>Share your dates, destinations, group and preferences. We will use the brief to shape a considered Kenya journey and recommend stays available for your travel period.</p><Link className="button button-light" href="/journey">Design your journey →</Link></div></section>
  </main>;
}
