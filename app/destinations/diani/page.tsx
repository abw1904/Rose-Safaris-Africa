import type { Metadata } from "next";
import Link from "next/link";
import SiteNav from "@/components/site-nav";

const siteUrl=(process.env.BETTER_AUTH_URL||process.env.URL||"https://rosesafarisafrica.com").replace(/\/$/,"");

export const metadata:Metadata={
  title:"Luxury Diani Beach Holidays | Private Kenya Coast Journeys",
  description:"Plan a privately arranged Diani journey with carefully considered coastal stays, Indian Ocean time, coastal culture and a Kenya safari.",
  alternates:{canonical:"/destinations/diani"}
};

export default function DianiPage(){
  const breadcrumb={"@context":"https://schema.org","@type":"BreadcrumbList","itemListElement":[
    {"@type":"ListItem",position:1,name:"Home",item:siteUrl},
    {"@type":"ListItem",position:2,name:"Destinations",item:siteUrl+"/destinations"},
    {"@type":"ListItem",position:3,name:"Diani Coast",item:siteUrl+"/destinations/diani"}
  ]};
  return <main><SiteNav variant="full"/><script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify(breadcrumb)}}/>

    <section className="page-hero"><p className="eyebrow dark">DIANI COAST · KENYA</p><h1>The coast,<br/><em>at your pace.</em></h1><p>Indian Ocean days, coastal culture and space to slow down after — or instead of — a safari.</p></section>

    <section className="section"><div className="feature-grid">
      <div><span>BEACH</span><h3>Time by the Indian Ocean</h3><p>Give the coast its own rhythm, with room for unhurried mornings, time by the water and evenings that are not over-scheduled. Diani works particularly well when the final days of a journey need a change of pace.</p></div>
      <div><span>CULTURE</span><h3>The Kenyan coast</h3><p>Build in time for coastal food, local culture and experiences that make the journey about more than a hotel and a beach. The coast has its own character and deserves space in the itinerary.</p></div>
      <div><span>COMBINE</span><h3>Safari + coast</h3><p>Diani can follow a wildlife-focused route, creating a natural transition from safari days to Indian Ocean downtime. It can also stand on its own as a private coastal journey.</p></div>
    </div></section>

    <section className="section">
      <div className="section-head"><div><p className="eyebrow dark">THE COASTAL STAY</p><h2>Choose the setting.<br/><em>Then slow down.</em></h2></div></div>
      <div className="lead">
        <p>The right Diani stay can change the character of the entire coastal chapter. We consider the atmosphere, location, style of accommodation and how the property fits with the rest of your journey.</p>
        <p>Depending on your brief and availability, we can explore refined beachfront resorts, intimate boutique stays, private villas and other distinctive coastal properties rather than treating every beach holiday as the same.</p>
      </div>
      <div className="feature-grid">
        <div><span>BEACHFRONT</span><h3>Wake beside the ocean</h3><p>For travellers who want the coast to be the centrepiece, we can prioritise stays with a strong connection to the beach and Indian Ocean.</p></div>
        <div><span>BOUTIQUE</span><h3>More intimate</h3><p>For a quieter atmosphere, we can look for smaller properties where the setting and character of the stay matter as much as the beach itself.</p></div>
        <div><span>PRIVATE</span><h3>Your own space</h3><p>For families or groups seeking greater privacy, we can explore villa-style options where available and appropriate for the journey.</p></div>
      </div>
      <div><Link className="button button-dark" href="/luxury-lodges">Explore curated stays →</Link></div>
    </section>

    <section className="section"><div className="section-head"><div><p className="eyebrow dark">PLANNING THE COAST</p><h2>Make room for<br/><em>the slower chapter.</em></h2></div></div><div className="lead">
      <p>The right balance depends on how much time you have and whether the coast is the main event or the final chapter after safari. Consider leaving enough unplanned time for the destination rather than filling every day with activities.</p>
      <p>For a combined route, Diani pairs naturally with wildlife-focused destinations such as the <Link className="dark-link" href="/destinations/maasai-mara">Maasai Mara</Link> or <Link className="dark-link" href="/destinations/amboseli">Amboseli</Link>, with Nairobi useful as an arrival or departure point.</p>
    </div></section>

    <section className="dark-section section"><p className="eyebrow">KENYA, CONNECTED</p><h2>Wildlife first.<br/><em>Or coast first.</em></h2><div className="lead"><p>Tell us how you want the journey to feel and how much time you have. We can shape the balance between safari, city and coast.</p><Link className="button button-light" href="/journey">Plan a Diani journey →</Link></div></section>
  </main>
}
