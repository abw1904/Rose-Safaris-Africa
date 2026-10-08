import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import SiteNav from "@/components/site-nav";
import nairobiImage from "./Nairobi.jpg";
import nairobiNationalPark from "./Nairobi National Park.jpg";
import rubyNightclub from "./Ruby Nighclub.jpg";
import nairobiNationalMuseum from "./Nairobi National Museum.jpg";

const siteUrl=(process.env.BETTER_AUTH_URL||process.env.URL||"https://rosesafarisafrica.com").replace(/\/$/,"");

export const metadata:Metadata={
  title:"Nairobi Travel & Safaris | Private Kenya City Journeys",
  description:"Explore Nairobi with Rose Safaris Africa, from food, art and culture to wildlife and carefully considered city stays before or after your Kenya safari.",
  alternates:{canonical:"/destinations/nairobi"},
};

const cityImages=[
  {src:nairobiImage,alt:"Nairobi city, Kenya",label:"CITY",title:"A capital with energy",copy:"Use Nairobi as more than a transfer point: food, culture, design and the character of the city can all shape the opening or closing chapter."},
  {src:nairobiNationalPark,alt:"Nairobi National Park near Nairobi",label:"WILDLIFE",title:"Wildlife beside the city",copy:"Nairobi National Park gives the city a distinctive relationship with wildlife and can add a private safari experience without leaving the capital."},
];

export default function NairobiPage(){
  const breadcrumb={"@context":"https://schema.org","@type":"BreadcrumbList","itemListElement":[
    {"@type":"ListItem",position:1,name:"Home",item:siteUrl},
    {"@type":"ListItem",position:2,name:"Destinations",item:siteUrl+"/destinations"},
    {"@type":"ListItem",position:3,name:"Nairobi",item:siteUrl+"/destinations/nairobi"}
  ]};
  return <main><SiteNav variant="full"/>
    <script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify(breadcrumb)}}/>
    <section className="page-hero"><p className="eyebrow dark">NAIROBI, KENYA</p><h1>Meet Kenya<br/><em>in the city.</em></h1><p>Nairobi is more than a gateway. Build in time for food, art, culture, wildlife and the energy of Kenya's capital.</p></section>

    <section className="section"><div className="feature-grid">{cityImages.map((item,index)=><div key={index}><Image src={item.src} alt={item.alt} width={1200} height={800} style={{width:"100%",height:"auto",aspectRatio:"3/2",objectFit:"cover"}}/><span>{item.label}</span><h3>{item.title}</h3><p>{item.copy}</p></div>)}<div><Image src={nairobiNationalMuseum} alt="Nairobi National Museum, Kenya" width={1200} height={800} style={{width:"100%",height:"auto",aspectRatio:"3/2",objectFit:"cover"}}/><span>CULTURE</span><h3>Food, art and evenings</h3><p>Use the city for restaurants, galleries, local culture and a more social side of Kenya before continuing into the safari landscape.</p></div></div></section>

    <section className="section"><div className="section-head"><div><p className="eyebrow dark">THE CITY EXPERIENCE</p><h2>Make Nairobi<br/><em>part of the journey.</em></h2></div></div>
      <div className="lead"><p>Nairobi can work at the beginning or end of a journey, depending on your flights and the route you want to create. The city is also useful when travellers want a little more time to settle into Kenya before heading into the wild.</p><p>For evenings out, food, music and culture, the city can form part of a private nightlife-focused journey.</p></div>
      <div style={{marginTop:"2.5rem"}}><Image src={nairobiImage} alt="Nairobi cityscape and urban character" width={1200} height={800} style={{width:"100%",height:"auto",aspectRatio:"16/9",objectFit:"cover"}}/></div>
    </section>

    <section className="dark-section section"><div className="section-head"><div><p className="eyebrow">NAIROBI AFTER DARK</p><h2>City first.<br/><em>Safari afterwards.</em></h2></div></div>
      <div className="lead"><p>For travellers who want evenings out, food, music and culture, Nairobi can form part of a private nightlife-focused journey.</p><div style={{marginTop:"2rem"}}><Image src={rubyNightclub} alt="Nairobi nightlife at Ruby nightclub" width={1200} height={800} style={{width:"100%",height:"auto",aspectRatio:"16/9",objectFit:"cover"}}/></div><div style={{marginTop:"2rem"}}><Link className="button button-light" href="/experiences/nightlife-and-party">Explore nightlife &amp; party →</Link> <Link className="text-link" href="/journey">Design your Kenya journey →</Link></div></div>
    </section>

    <section className="section"><div className="section-head"><div><p className="eyebrow dark">CONTINUE EXPLORING</p><h2>From the city<br/><em>to the wild.</em></h2></div></div>
      <div className="feature-grid">
        <div><span>DESTINATION</span><h3>Maasai Mara</h3><p>Wildlife, open landscapes and private safari days.</p><Link className="text-link dark-link" href="/destinations/maasai-mara">Explore Maasai Mara →</Link></div>
        <div><span>DESTINATION</span><h3>Amboseli</h3><p>Big skies, wildlife and views towards Mount Kilimanjaro.</p><Link className="text-link dark-link" href="/destinations/amboseli">Explore Amboseli →</Link></div>
        <div><span>DESTINATION</span><h3>Diani Coast</h3><p>Indian Ocean beaches, coastal culture and slower days.</p><Link className="text-link dark-link" href="/destinations/diani">Explore Diani →</Link></div>
      </div>
    </section>

    <section className="dark-section section"><p className="eyebrow">DESIGN THE JOURNEY</p><h2>Nairobi can be<br/><em>the beginning, not the end.</em></h2><div className="lead"><p>Tell us what you want from the city and where you want to go next. We can shape Nairobi around safari, coast, nightlife, culture or a wider private Kenya journey.</p><Link className="button button-light" href="/journey">Plan your Nairobi journey →</Link></div></section>
  </main>;
}