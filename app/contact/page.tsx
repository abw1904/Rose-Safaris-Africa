import type { Metadata } from "next";
import SiteNav from "@/components/site-nav";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Contact Rose Safaris Africa | Kenya Safari Enquiries",
  description: "Contact Rose Safaris Africa about a private Kenya safari, an existing booking, payments or planning your next journey.",
  alternates: { canonical: "/contact" },
};

export default function Contact(){return <main><SiteNav variant="back" /><section className="page-hero"><p className="eyebrow dark">CONTACT</p><h1>Let's plan something<br/><em>worth remembering.</em></h1><p>Tell us where you want to go, or speak to the team about an existing journey.</p></section><section className="section"><div className="feature-grid"><div><span>PLAN A JOURNEY</span><h3>Start with your ideas.</h3><p>Use the journey planner and we'll prepare a tailored itinerary and quote.</p><Link className="text-link dark-link" href="/journey">Design your journey →</Link></div><div><span>BOOKINGS</span><h3>Existing customer?</h3><p>Sign in to your private portal to review quotes, bookings, payments and itinerary details.</p><Link className="text-link dark-link" href="/account">Open my journey →</Link></div><div><span>DIRECT</span><h3>Rose Safaris Africa</h3><p><a href="mailto:bookings@rosesafarisafrica.com">bookings@rosesafarisafrica.com</a></p><p>For journey enquiries, booking support and payment questions.</p><p><a href="https://wa.me/254758261709" target="_blank" rel="noreferrer">Message us on WhatsApp →</a></p></div></div></section></main>}