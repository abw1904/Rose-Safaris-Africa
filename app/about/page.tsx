import type { Metadata } from "next";
import SiteNav from "@/components/site-nav";
import Link from "next/link";

export const metadata: Metadata = {
  title: "About Rose Safaris Africa | Private Kenya Journeys",
  description: "Learn how Rose Safaris Africa designs private Kenya journeys around each traveller, with local coordination from enquiry through travel.",
  alternates: { canonical: "/about" },
};

export default function About(){return <main><SiteNav variant="back" /><section className="page-hero"><p className="eyebrow dark">ABOUT ROSE SAFARIS AFRICA</p><h1>Travel, <em>considered.</em></h1><p>Private journeys across Kenya, designed around the people travelling them.</p></section><section className="section"><div className="feature-grid"><div><span>01</span><h3>Personal</h3><p>Every journey begins with what you want to experience, not a fixed package.</p></div><div><span>02</span><h3>Local</h3><p>One local team coordinates the practical details behind your route, from transport to stays and experiences.</p></div><div><span>03</span><h3>Seamless</h3><p>Your enquiry, quote, booking, payments and itinerary live together in a private customer portal.</p></div></div></section><section className="statement"><div><p className="eyebrow">THE ROSE APPROACH</p><h2>More freedom.<br/><em>Less friction.</em></h2><p>We believe exceptional travel is felt in the details: a considered route, the right vehicle, a well-timed transfer and a team that already knows what matters to you.</p><Link className="button button-light" href="/journey">Plan your journey</Link></div></section></main>}