import type { Metadata } from "next";
import Link from "next/link";
import SiteNav from "@/components/site-nav";

export const metadata: Metadata = {
  title: "Kenya Safari Destinations | Maasai Mara, Amboseli & More",
  description: "Explore Kenya safari destinations including Maasai Mara, Amboseli and the coast, then build a private journey around the places that interest you.",
  alternates: { canonical: "/destinations" },
};

const destinations = [
  ["Maasai Mara", "Open grasslands, wildlife and private safari days.", "/destinations/maasai-mara"],
  ["Amboseli", "Big skies, distinctive landscapes and views towards Mount Kilimanjaro.", "/destinations/amboseli"],
  ["Diani Coast", "Indian Ocean beaches, coastal culture and time to slow down.", "/destinations/diani"],
];

export default function DestinationsPage() {
  return <main><SiteNav variant="full" />
    <section className="page-hero"><p className="eyebrow dark">KENYA DESTINATIONS</p><h1>Start with a place.<br/><em>Build from there.</em></h1><p>Kenya changes character from one region to the next. Choose a destination, then shape the journey around what you want to experience.</p></section>
    <section className="section"><div className="feature-grid">{destinations.map(([name, description, href], i) => <div key={name}><span>{String(i + 1).padStart(2, "0")}</span><h3>{name}</h3><p>{description}</p><Link className="text-link dark-link" href={href}>Explore destination →</Link></div>)}</div></section>
    <section className="statement"><div><p className="eyebrow">ROSE SAFARIS AFRICA</p><h2>One destination<br/><em>or a journey across Kenya.</em></h2><p>Combine safari, city and coast, or stay focused on one place. Tell us what matters and we will shape the route around it.</p><Link className="button button-light" href="/journey">Design your journey →</Link></div></section>
  </main>;
}
