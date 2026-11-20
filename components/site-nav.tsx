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
    {accountReady&&!isAdmin&&variant==="full"?<Link className="nav-contact-link" href="/contact">Contact Us</Link>:null}
    {accountReady?<div className="mobile-navlinks">
      {!isAdmin?<Link className="mobile-navlink mobile-contact" href="/contact">Contact Us</Link>:null}
      {isAdmin?<Link className="mobile-navlink" href="/admin" aria-current={pathname==="/admin"?"page":undefined}>Operations</Link>:<Link className="mobile-navlink" href="/account" aria-current={pathname==="/account"?"page":undefined}>{session?"My Journey":"Sign in"}</Link>}
      {session?<button type="button" className="mobile-navlink mobile-navbutton" onClick={async()=>{await authClient.signOut();window.location.href="/";}}>Sign out</button>:null}
    </div>:null}
    {accountReady&&!isAdmin&&variant==="full"?<Link className="navcta" href="/journey"><span className="navcta-full">Plan my journey</span><span className="navcta-mobile">Plan</span></Link>:null}
    {accountReady&&!isAdmin&&variant==="back"&&!session?<Link className="navcta" href="/journey"><span className="navcta-full">Plan my journey</span><span className="navcta-mobile">Plan</span></Link>:null}
    {isPending?<span className="sr-only" role="status">Checking account</span>:null}
  </nav>;
}
