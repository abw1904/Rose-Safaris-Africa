import type { Metadata } from "next";
import Link from "next/link";
import SiteNav from "@/components/site-nav";
const siteUrl = (process.env.BETTER_AUTH_URL || process.env.URL || "https://rosesafarisafrica.com").replace(/\/$/, "");

export const metadata: Metadata = {
  title: "Diani Beach Holidays | Private Kenya Coast Journeys",
  description: "Plan a private Diani Beach journey with Rose Safaris Africa, combining Indian Ocean time, coastal culture and a Kenya safari.",
  alternates: { canonical: "/destinations/diani" },
};

export default function DianiPage() {
  const breadcrumb = {"@context":"https://schema.org","@type":"BreadcrumbList","itemListElement":[
    {"@type":"ListItem","position":1,"name":"Home","item":siteUrl},
    {"@type":"ListItem","position":2,"name":"Destinations","item":siteUrl+"/destinations"},
    {"@type":"ListItem","position":3,"name":"Diani Coast","item":siteUrl+"/destinations/diani"}
  ]};
  return <main><SiteNav variant="full"/><script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify(breadcrumb)}}/>
    <section className="page-hero"><p className="eyebrow dark">DIANI COAST · KENYA</p><h1>The coast,<br/><em>at your pace.</em></h1><p>Indian Ocean days, coastal culture and space to slow down after — or instead of — a safari.</p></section>
    <section className="section"><div className="feature-grid">
      <div><span>BEACH</span><h3>Time by the ocean</h3><p>Give the coast its own rhythm, with room for unhurried mornings, afternoons by the water and evenings that are not over-scheduled.</p></div>
      <div><span>CULTURE</span><h3>The Kenyan coast</h3><p>Build in time for coastal food, local culture and experiences that make the journey about more than a hotel and a beach.</p></div>
      <div><span>COMBINE</span><h3>Safari + coast</h3><p>Diani can follow a wildlife-focused route, creating a natural transition from safari days to Indian Ocean downtime.</p></div>
    </div></section>
    <section className="dark-section section"><p className="eyebrow">KENYA, CONNECTED</p><h2>Wildlife first.<br/><em>Or coast first.</em></h2><div className="lead"><p>Tell us how you want the journey to feel and how much time you have. We can shape the balance between safari, city and coast.</p><Link className="button button-light" href="/journey">Plan a Diani journey →</Link></div></section>
  </main>;
}
