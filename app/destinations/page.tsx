import type { Metadata } from "next";
import Link from "next/link";
import SiteNav from "@/components/site-nav";

export const metadata: Metadata = {
  title: "Kenya Safari Destinations | Maasai Mara, Amboseli & More",
  description: "Explore Kenya safari and coastal destinations including Maasai Mara, Amboseli, Samburu, Tsavo, the Rift Valley, Laikipia, Nairobi and the coast, then build a private journey around the places that interest you.",
  alternates: { canonical: "/destinations" },
};

const destinations = [
  ["Maasai Mara", "Open grasslands, wildlife and private safari days.", "/destinations/maasai-mara"],
  ["Amboseli", "Big skies, wildlife and views towards Mount Kilimanjaro.", "/destinations/amboseli"],
  ["Samburu", "Rugged Northern Kenya landscapes and a distinctive safari rhythm.", "/destinations/samburu"],
  ["Tsavo", "Vast wilderness, red-earth landscapes and safari at scale.", "/destinations/tsavo"],
  ["Lake Naivasha", "Lakeside days, Rift Valley scenery and a slower pace.", "/destinations/lake-naivasha"],
  ["Lake Nakuru", "Rift Valley drama, wildlife and varied natural habitats.", "/destinations/lake-nakuru"],
  ["Laikipia", "Private conservancy country, wildlife and more ways to explore.", "/destinations/laikipia"],
  ["Nairobi", "Food, culture, wildlife and the energy of Kenya's capital.", "/destinations/nairobi"],
  ["Diani Coast", "Indian Ocean beaches, coastal culture and time to slow down.", "/destinations/diani"],
  ["Watamu", "Marine experiences, beaches and a more intimate coastal character.", "/destinations/watamu"],
  ["Malindi", "Indian Ocean days, Swahili character and distinctive coastal stays.", "/destinations/malindi"],
];

export default function DestinationsPage() {
  return <main><SiteNav variant="full" />
    <section className="page-hero"><p className="eyebrow dark">KENYA DESTINATIONS</p><h1>Start with a place.<br/><em>Build from there.</em></h1><p>Kenya changes character from one region to the next. Choose a destination, then shape the journey around what you want to experience — including where you want to stay.</p></section>

    <section className="section"><div className="feature-grid">{destinations.map(([name, description, href], i) => <div key={name}><span>{String(i + 1).padStart(2, "0")}</span><h3>{name}</h3><p>{description}</p><Link className="text-link dark-link" href={href}>Explore destination →</Link></div>)}</div></section>

    <section className="dark-section section">
      <div className="section-head"><div><p className="eyebrow">THE STAY IS PART OF THE JOURNEY</p><h2>Choose the landscape.<br/><em>Then choose the feeling.</em></h2></div></div>
      <div className="lead"><p>Safari camps, lodges, beachfront retreats, boutique stays and private accommodation can all change the character of a journey. We consider accommodation alongside the route, pace and reason for travelling.</p><p>For properties, recommendations are made around your dates and requirements and confirmed subject to availability.</p><Link className="button button-light" href="/luxury-lodges">Explore curated stays →</Link></div>
    </section>

    <section className="statement"><div><p className="eyebrow">ROSE SAFARIS AFRICA</p><h2>One destination<br/><em>or a journey across Kenya.</em></h2><p>Combine safari, city and coast, or stay focused on one place. Tell us what matters and we will shape the route and stay style around it.</p><Link className="button button-light" href="/journey">Design your journey →</Link></div></section>
  </main>;
}
