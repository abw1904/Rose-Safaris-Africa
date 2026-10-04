import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import SiteNav from "@/components/site-nav";

const siteUrl=(process.env.BETTER_AUTH_URL||process.env.URL||"https://rosesafarisafrica.com").replace(/\/$/,"");

export const metadata:Metadata={
  title:"Luxury Diani Beach Holidays | Private Kenya Coast Journeys",
  description:"Plan a privately arranged Diani journey with carefully considered coastal stays, Indian Ocean time, coastal culture and a Kenya safari.",
  alternates:{canonical:"/destinations/diani"}
};

const accommodation=[
  {name:"Kinondo Kwetu",src:"/images/accommodation/diani/At Kinondo Kwetu boutique.jpg",alt:"Kinondo Kwetu boutique coastal stay near Diani",copy:"An intimate coastal option for travellers looking for character and a more personal sense of place."},
  {name:"Diamonds Leisure Beach and Golf Resort",src:"/images/accommodation/diani/Diamonds Leisure Beach and Golf Resort.webp",alt:"Diamonds Leisure Beach and Golf Resort in Diani",copy:"A polished beachfront option suited to travellers who want the ocean central to the stay."},
  {name:"Leopard Beach Resort",src:"/images/accommodation/diani/Leopard Beach Resort.webp",alt:"Leopard Beach Resort in Diani",copy:"A well-established Diani stay to consider for a comfortable coastal chapter, subject to dates and availability."},
  {name:"Neptune Village Beach Resort & Spa",src:"/images/accommodation/diani/Neptune Village Beach Resort & Spa.webp",alt:"Neptune Village Beach Resort and Spa in Diani",copy:"A relaxed beach-resort option for travellers wanting space, ocean time and an easy coastal rhythm."},
];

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
      <div className="lead"><p>The right Diani stay can change the character of the entire coastal chapter. We consider the atmosphere, location, style of accommodation and how the property fits with the rest of your journey.</p><p>Here are some of the properties now curated for the destination; final recommendations remain subject to your dates and availability.</p></div>
      <div className="feature-grid">{accommodation.map((stay)=><div key={stay.name}><Image src={stay.src} alt={stay.alt} width={1200} height={800} style={{width:"100%",height:"auto",aspectRatio:"3/2",objectFit:"cover"}}/><span>STAY</span><h3>{stay.name}</h3><p>{stay.copy}</p></div>)}</div>
      <div><Link className="button button-dark" href="/luxury-lodges">Explore curated stays →</Link></div>
    </section>

    <section className="section"><div className="section-head"><div><p className="eyebrow dark">PLANNING THE COAST</p><h2>Make room for<br/><em>the slower chapter.</em></h2></div></div><div className="lead">
      <p>The right balance depends on how much time you have and whether the coast is the main event or the final chapter after safari. Consider leaving enough unplanned time for the destination rather than filling every day with activities.</p>
      <p>For a combined route, Diani pairs naturally with wildlife-focused destinations such as the <Link className="dark-link" href="/destinations/maasai-mara">Maasai Mara</Link> or <Link className="dark-link" href="/destinations/amboseli">Amboseli</Link>, with Nairobi useful as an arrival or departure point.</p>
    </div></section>

    <section className="dark-section section"><p className="eyebrow">KENYA, CONNECTED</p><h2>Wildlife first.<br/><em>Or coast first.</em></h2><div className="lead"><p>Tell us how you want the journey to feel and how much time you have. We can shape the balance between safari, city and coast.</p><Link className="button button-light" href="/journey">Plan a Diani journey →</Link></div></section>
  </main>
}