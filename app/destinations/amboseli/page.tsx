import type { Metadata } from "next";
import Link from "next/link";
import SiteNav from "@/components/site-nav";
const siteUrl = (process.env.BETTER_AUTH_URL || process.env.URL || "https://rosesafarisafrica.com").replace(/\/$/, "");

export const metadata: Metadata = {
  title: "Amboseli Safaris | Private Kenya Safari Journeys",
  description: "Plan a private Amboseli safari around wildlife, open landscapes and views towards Mount Kilimanjaro with Rose Safaris Africa.",
  alternates: { canonical: "/destinations/amboseli" },
};

export default function AmboseliPage() {
  const breadcrumb = {"@context":"https://schema.org","@type":"BreadcrumbList","itemListElement":[
    {"@type":"ListItem","position":1,"name":"Home","item":siteUrl},
    {"@type":"ListItem","position":2,"name":"Destinations","item":siteUrl+"/destinations"},
    {"@type":"ListItem","position":3,"name":"Amboseli","item":siteUrl+"/destinations/amboseli"}
  ]};
  return <main><SiteNav variant="full"/><script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify(breadcrumb)}}/>
    <section className="page-hero"><p className="eyebrow dark">AMBOSELI · KENYA</p><h1>Big skies.<br/><em>Wide horizons.</em></h1><p>A distinctive Kenya safari landscape, shaped by open plains, wildlife and the mountain horizon.</p></section>
    <section className="section"><div className="feature-grid">
      <div><span>LANDSCAPE</span><h3>A different side of Kenya</h3><p>Amboseli is known for open landscapes and expansive views, creating a safari experience with a strong sense of place.</p></div>
      <div><span>WILDLIFE</span><h3>Time outside</h3><p>Build your days around wildlife viewing and the changing light, with a private route shaped to your group's pace.</p></div>
      <div><span>PHOTOGRAPHY</span><h3>Room for the frame</h3><p>For photographers and landscape lovers, the setting itself can become part of the journey rather than simply a backdrop.</p></div>
    </div></section>
    <section className="dark-section section"><p className="eyebrow">DESIGN THE ROUTE</p><h2>Amboseli can stand alone<br/><em>or sit within a wider Kenya journey.</em></h2><div className="lead"><p>Combine Amboseli with Nairobi, the Maasai Mara or the coast, depending on your available time and priorities.</p><Link className="button button-light" href="/journey">Plan an Amboseli safari →</Link></div></section>
  </main>;
}
