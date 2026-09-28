import type { Metadata } from "next";
import Link from "next/link";
import SiteNav from "@/components/site-nav";

const siteUrl=(process.env.BETTER_AUTH_URL||process.env.URL||"https://rosesafarisafrica.com").replace(/\/$/,"");

export const metadata:Metadata={
  title:"Nairobi Travel & Safaris | Private Kenya City Journeys",
  description:"Explore Nairobi with Rose Safaris Africa, from food, art and culture to wildlife and carefully considered city stays before or after your Kenya safari.",
  alternates:{canonical:"/destinations/nairobi"},
};

export default function NairobiPage(){
  const breadcrumb={"@context":"https://schema.org","@type":"BreadcrumbList","itemListElement":[
    {"@type":"ListItem",position:1,name:"Home",item:siteUrl},
    {"@type":"ListItem",position:2,name:"Destinations",item:siteUrl+"/destinations"},
    {"@type":"ListItem",position:3,name:"Nairobi",item:siteUrl+"/destinations/nairobi"}
  ]};
  return <main><SiteNav variant="full"/>
    <script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify(breadcrumb)}}/>
    <section className="page-hero"><p className="eyebrow dark">NAIROBI, KENYA</p><h1>Meet Kenya<br/><em>in the city.</em></h1><p>Nairobi is more than a gateway. Build in time for food, art, culture, wildlife and the energy of Kenya's capital.</p></section>

    <section className="section"><div className="feature-grid">
      <div><span>01</span><h3>Food &amp; culture</h3><p>Use your time in Nairobi for restaurants, galleries, local culture and a slower introduction to the country.</p></div>
      <div><span>02</span><h3>Wildlife nearby</h3><p>Pair the city with a private wildlife experience, then continue into a wider Kenya safari.</p></div>
      <div><span>03</span><h3>A natural starting point</h3><p>Nairobi can work at the beginning or end of a journey, depending on your flights and the route you want to create.</p></div>
    </div></section>

    <section className="section"><div className="section-head"><div><p className="eyebrow dark">THE CITY STAY</p><h2>Where you sleep<br/><em>sets the tone.</em></h2></div></div>
      <div className="lead"><p>For Nairobi, accommodation is part of the city experience. We can consider refined city hotels, boutique stays and private options depending on your location, pace and plans.</p><p>A short stop before safari calls for a different kind of stay from a longer city chapter. We match the accommodation to the role Nairobi plays in the wider journey and confirm options subject to dates and availability.</p></div>
      <div className="feature-grid">
        <div><span>CITY</span><h3>Refined and central</h3><p>For travellers who want convenient access to dining, culture and the practical start or end of a safari route.</p></div>
        <div><span>BOUTIQUE</span><h3>More character</h3><p>For a quieter, more distinctive atmosphere where the hotel itself forms part of the city experience.</p></div>
        <div><span>PRIVATE</span><h3>More space</h3><p>Where suitable and available, private accommodation can work well for families or groups seeking greater independence.</p></div>
      </div>
      <Link className="button button-dark" href="/luxury-lodges">Explore curated stays →</Link>
    </section>

    <section className="dark-section section"><div className="section-head"><div><p className="eyebrow">BUILD AROUND NAIROBI</p><h2>City first.<br/><em>Safari afterwards.</em></h2></div></div>
      <div className="lead"><p>Combine Nairobi with Maasai Mara, Amboseli or the coast, or keep your stay focused on the city. Your route can be shaped around arrival times, interests, pace and the people travelling.</p>
      <p>For travellers who want evenings out, food, music and culture, Nairobi can also form part of a private nightlife-focused journey.</p>
      <div><Link className="button button-light" href="/journey">Design your Kenya journey →</Link> <Link className="text-link" href="/experiences/nightlife-and-party">Explore nightlife &amp; party →</Link></div></div>
    </section>

    <section className="section"><div className="section-head"><div><p className="eyebrow dark">CONTINUE EXPLORING</p><h2>From the city<br/><em>to the wild.</em></h2></div></div>
      <div className="feature-grid">
        <div><span>DESTINATION</span><h3>Maasai Mara</h3><p>Wildlife, open landscapes and private safari days.</p><Link className="text-link dark-link" href="/destinations/maasai-mara">Explore Maasai Mara →</Link></div>
        <div><span>DESTINATION</span><h3>Amboseli</h3><p>Big skies, wildlife and views towards Mount Kilimanjaro.</p><Link className="text-link dark-link" href="/destinations/amboseli">Explore Amboseli →</Link></div>
        <div><span>DESTINATION</span><h3>Diani Coast</h3><p>Indian Ocean beaches, coastal culture and slower days.</p><Link className="text-link dark-link" href="/destinations/diani">Explore Diani →</Link></div>
      </div>
    </section>
  </main>;
}
