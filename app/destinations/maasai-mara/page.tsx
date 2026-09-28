import type { Metadata } from "next";
import Link from "next/link";
import SiteNav from "@/components/site-nav";

const siteUrl=(process.env.BETTER_AUTH_URL||process.env.URL||"https://rosesafarisafrica.com").replace(/\/$/,"");

export const metadata:Metadata={
  title:"Luxury Maasai Mara Safaris | Private Safari Journeys",
  description:"Explore a privately planned Maasai Mara journey with carefully considered safari stays, private transport and time shaped around your interests.",
  alternates:{canonical:"/destinations/maasai-mara"}
};

export default function MaasaiMaraPage(){
  const breadcrumb={"@context":"https://schema.org","@type":"BreadcrumbList","itemListElement":[
    {"@type":"ListItem",position:1,name:"Home",item:siteUrl},
    {"@type":"ListItem",position:2,name:"Destinations",item:siteUrl+"/kenya-safaris"},
    {"@type":"ListItem",position:3,name:"Maasai Mara",item:siteUrl+"/destinations/maasai-mara"}
  ]};
  return <main><SiteNav variant="full"/><script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify(breadcrumb)}}/>
    <section className="page-hero"><p className="eyebrow dark">MAASAI MARA · KENYA</p><h1>The Mara,<br/><em>unhurried.</em></h1><p>A private safari base for wildlife, open landscapes and days shaped by what you discover.</p></section>

    <section className="section">
      <div className="feature-grid">
        <div><span>WILDLIFE</span><h3>Time in the field</h3><p>The Mara is a natural starting point for a wildlife-focused Kenya journey. Private safari planning gives you room to shape the pace around your interests.</p></div>
        <div><span>LANDSCAPE</span><h3>More than sightings</h3><p>Beyond game drives, the experience is the landscape itself: open grasslands, changing light, conservation areas and the rhythm of the reserve.</p></div>
        <div><span>PRIVATE TRAVEL</span><h3>Your days, your rhythm</h3><p>Build early starts, slower afternoons, photography time or a wider Kenya itinerary around the way your group prefers to travel.</p></div>
      </div>
    </section>

    <section className="section">
      <div className="section-head">
        <div><p className="eyebrow dark">THE STAY MATTERS</p><h2>Come for the wildlife.<br/><em>Stay beautifully.</em></h2></div>
      </div>
      <div className="lead">
        <p>A well-planned Mara journey is about more than getting to the reserve. We consider the character of your accommodation alongside your safari days, preferred pace and overall style of travel.</p>
        <p>Depending on your brief and availability, your journey can be shaped around intimate tented camps, refined safari lodges or other distinctive stays that make time in the Mara feel as considered as the days spent in the field.</p>
      </div>
      <div className="feature-grid">
        <div><span>TENTED CAMPS</span><h3>Closer to the wilderness</h3><p>For travellers who want an immersive safari atmosphere, we can look for well-appointed tented stays with a strong sense of place.</p></div>
        <div><span>SAFARI LODGES</span><h3>Comfort after the drive</h3><p>For a more traditional lodge experience, we can consider properties where comfort, setting and service complement the safari itself.</p></div>
        <div><span>CURATED</span><h3>Chosen around your brief</h3><p>We match the stay to your dates, group, preferred experience and wider route rather than treating accommodation as an afterthought.</p></div>
      </div>
      <div><Link className="button button-dark" href="/luxury-lodges">Explore curated stays →</Link></div>
    </section>

    <section className="dark-section section"><p className="eyebrow">PLANNING A MARA JOURNEY</p><h2>Start with what<br/><em>you want to feel.</em></h2><div className="feature-grid">
      <div><span>01</span><h3>Couples</h3><p>Private time, considered stays and a flexible route can create a quieter safari experience.</p></div>
      <div><span>02</span><h3>Families</h3><p>Build a pace that works for the whole group, with space for rest and experiences beyond game drives.</p></div>
      <div><span>03</span><h3>Photography</h3><p>Allow more time in the field when wildlife, landscapes and light are central to the journey.</p></div>
    </div></section>

    <section className="statement"><div><p className="eyebrow">ROSE SAFARIS AFRICA</p><h2>Maasai Mara,<br/><em>your way.</em></h2><p>Tell us when you would like to travel, who is coming and what you hope to experience. We will use that brief to shape the journey and recommend stays subject to availability.</p><Link className="button button-light" href="/journey">Plan a Maasai Mara safari</Link></div></section>
  </main>
}
