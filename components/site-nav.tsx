"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { authClient } from "@/lib/auth-client";

type SiteNavProps = { variant?: "full" | "back"; backHref?: string; backLabel?: string; };

export default function SiteNav({variant="full",backHref="/",backLabel="← Home"}:SiteNavProps){
  const pathname=usePathname();
  const {data:session,isPending}=authClient.useSession();
  const isAdmin=!isPending&&session?.user.role==="admin";
  const accountReady=!isPending;
  return <nav className="nav solid">
    <Link className="brand" href="/" aria-label="Rose Safaris Africa home">ROSE <span>SAFARIS AFRICA</span></Link>
    {variant==="full"?<div className="navlinks">
      <Link href="/kenya-safaris">Kenya Safaris</Link>
      <Link href="/destinations">Destinations</Link>
      <Link href="/experiences">Experiences</Link>
      <Link href="/travel-guides">Travel Guides</Link>
    </div>:<Link className="text-link dark-link nav-back-link" href={backHref}>{backLabel}</Link>}
    <div className="navlinks">
      {isAdmin?<Link className="text-link dark-link" href="/admin" aria-current={pathname==="/admin"?"page":undefined}>Operations dashboard</Link>:<Link className="text-link dark-link" href="/account" aria-current={pathname==="/account"?"page":undefined}>{session ? "My Journey" : "My Journey — Sign In"}</Link>}
      {session?<button type="button" className="text-button" onClick={async()=>{await authClient.signOut();window.location.href="/";}}>Sign out</button>:null}
    </div>
    {accountReady&&!isAdmin&&variant==="full"?<details className="nav-contact"><summary>Speak with our team</summary><div className="nav-contact-menu"><a href="mailto:bookings@rosesafarisafrica.com"><strong>Booking enquiries</strong><span>bookings@rosesafarisafrica.com</span></a><a href="mailto:info@rosesafarisafrica.com"><strong>General enquiries</strong><span>info@rosesafarisafrica.com</span></a><a href="https://wa.me/254758261709" target="_blank" rel="noreferrer"><strong>WhatsApp</strong><span>Speak with our team on WhatsApp</span></a></div></details>:null}
    {accountReady?<div className="mobile-navlinks">
      {!isAdmin?<a className="mobile-navlink mobile-whatsapp" href="https://wa.me/254758261709" target="_blank" rel="noreferrer" aria-label="WhatsApp — speak with our team"><svg className="whatsapp-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 3.5A11.8 11.8 0 0 0 12.1 0C5.6 0 .3 5.3.3 11.8c0 2.1.6 4.2 1.7 6L.2 24l6.4-1.7a11.8 11.8 0 0 0 5.5 1.4h.1c6.5 0 11.8-5.3 11.8-11.8 0-3.2-1.3-6.2-3.5-8.4ZM12.2 21.5h-.1c-1.7 0-3.4-.5-4.8-1.4l-.3-.2-3.8 1 1-3.7-.2-.3a9.7 9.7 0 1 1 8.2 4.6Zm5.3-7.3c-.3-.2-1.8-.9-2.1-1-.3-.1-.5-.2-.7.2-.2.3-.8 1-1 1.2-.2.2-.4.2-.7.1-.3-.2-1.3-.5-2.4-1.5-.9-.8-1.5-1.8-1.7-2.1-.2-.3 0-.5.1-.6l.5-.6c.2-.2.2-.3.3-.5.1-.2 0-.4 0-.6-.1-.2-.7-1.7-.9-2.3-.2-.6-.5-.5-.7-.5h-.6c-.2 0-.6.1-.9.4-.3.3-1.1 1.1-1.1 2.6s1.1 3 1.2 3.2c.2.2 2.1 3.2 5.1 4.5.7.3 1.3.5 1.7.7.7.2 1.3.2 1.8.1.5-.1 1.8-.7 2.1-1.4.3-.7.3-1.3.2-1.4-.1-.2-.3-.2-.6-.4Z"/></svg></a>:null}
      {isAdmin?<Link className="mobile-navlink" href="/admin" aria-current={pathname==="/admin"?"page":undefined}>Operations</Link>:<Link className="mobile-navlink" href="/account" aria-current={pathname==="/account"?"page":undefined}>{session?"My Journey":"Sign in"}</Link>}
      {session?<button type="button" className="mobile-navlink mobile-navbutton" onClick={async()=>{await authClient.signOut();window.location.href="/";}}>Sign out</button>:null}
    </div>:null}
    {accountReady&&!isAdmin&&variant==="full"?<Link className="navcta" href="/journey"><span className="navcta-full">Plan my journey</span><span className="navcta-mobile">Plan</span></Link>:null}
    {accountReady&&!isAdmin&&variant==="back"&&!session?<Link className="navcta" href="/journey"><span className="navcta-full">Plan my journey</span><span className="navcta-mobile">Plan</span></Link>:null}
    {isPending?<span className="sr-only" role="status">Checking account</span>:null}
  </nav>;
}
