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
    <Link className="brand" href="/">ROSE <span>SAFARIS AFRICA</span></Link>
    {variant==="full"?<div className="navlinks">
      <Link href="/kenya-safaris">Kenya Safaris</Link>
      <Link href="/destinations">Destinations</Link>
      <Link href="/experiences">Experiences</Link>
      <Link href="/travel-guides">Travel Guides</Link>
    </div>:<Link className="text-link dark-link" href={backHref}>{backLabel}</Link>}
    <div className="navlinks">
      {isAdmin?<Link className="text-link dark-link" href="/admin" aria-current={pathname==="/admin"?"page":undefined}>Operations dashboard</Link>:<Link className="text-link dark-link" href="/account" aria-current={pathname==="/account"?"page":undefined}>{session ? "My Journey" : "My Journey — Sign In"}</Link>}
      {session?<button type="button" className="text-button" onClick={async()=>{await authClient.signOut();window.location.href="/";}}>Sign out</button>:null}
    </div>
    {accountReady&&!isAdmin&&variant==="full"?<details className="nav-contact"><summary>Speak with our team</summary><div className="nav-contact-menu"><a href="mailto:bookings@rosesafarisafrica.com"><strong>Booking enquiries</strong><span>bookings@rosesafarisafrica.com</span></a><a href="mailto:info@rosesafarisafrica.com"><strong>General enquiries</strong><span>info@rosesafarisafrica.com</span></a><a href="https://wa.me/254758261709" target="_blank" rel="noreferrer"><strong>WhatsApp</strong><span>Speak with our team on WhatsApp</span></a></div></details>:null}
    {accountReady?<div className="mobile-navlinks">
      {isAdmin?<Link className="mobile-navlink" href="/admin" aria-current={pathname==="/admin"?"page":undefined}>Operations</Link>:<Link className="mobile-navlink" href="/account" aria-current={pathname==="/account"?"page":undefined}>{session?"My Journey":"Sign in"}</Link>}
      {session?<button type="button" className="mobile-navlink mobile-navbutton" onClick={async()=>{await authClient.signOut();window.location.href="/";}}>Sign out</button>:null}
    </div>:null}
    {accountReady&&!isAdmin&&variant==="full"?<Link className="navcta" href="/journey">Plan my journey</Link>:null}
    {accountReady&&!isAdmin&&variant==="back"&&!session?<Link className="navcta" href="/journey">Plan my journey</Link>:null}
    {isPending?<span className="sr-only" role="status">Checking account</span>:null}
  </nav>;
}