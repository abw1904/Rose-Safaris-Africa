import type { Metadata } from "next";
import Link from "next/link";
import SiteNav from "@/components/site-nav";

export const metadata: Metadata = {
  title: "Kenya Safari Travel Guides | Rose Safaris Africa",
  description: "Practical Kenya safari travel guides covering timing, planning, destinations and how to shape a private journey.",
  alternates: { canonical: "/travel-guides" },
};

const guides = [["Best time to visit Kenya for safari","Understand the seasons and choose timing around the experience you want.","/travel-guides/best-time-to-visit-kenya"]];

export default function TravelGuidesPage() {
  return <main><SiteNav variant="full"/>
    <section className="page-hero"><p className="eyebrow dark">KENYA TRAVEL GUIDES</p><h1>Useful answers<br/><em>before you travel.</em></h1><p>Practical guidance for planning a Kenya journey, without reducing the experience to a checklist.</p></section>
    <section className="section"><div className="feature-grid">{guides.map(([title, description, href], i) => <div key={href}><span>{String(i + 1).padStart(2, "0")}</span><h3>{title}</h3><p>{description}</p><Link className="text-link dark-link" href={href}>Read the guide →</Link></div>)}</div></section>
    <section className="statement"><div><p className="eyebrow">READY TO PLAN?</p><h2>Turn research<br/><em>into a journey.</em></h2><p>Bring us your dates, group and priorities and we can help turn the research into a route.</p><Link className="button button-light" href="/journey">Start your enquiry →</Link></div></section>
  </main>;
}
