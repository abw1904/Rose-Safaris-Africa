import Link from "next/link";

export default function Page() {
 return <main><nav className="nav solid"><Link className="brand" href="/">ROSE <span>SAFARIS AFRICA</span></Link><Link className="text-link dark-link" href="/">← Home</Link></nav><section className="legal-page"><p className="eyebrow dark">CUSTOMER INFORMATION</p><h1>Cookie Policy</h1><p className="legal-lead">How cookies and similar technologies may be used on the Rose Safaris Africa website.</p>
 <h2>Essential cookies</h2><p>Some cookies or similar technologies are necessary for authentication, security, session management and core website functionality. The customer portal cannot operate correctly without certain essential session mechanisms.</p>
 <h2>Analytics</h2><p>If analytics services are enabled, they may collect information about how visitors use the website so that we can understand performance and improve the experience. Any non-essential analytics or marketing technologies will be configured in accordance with applicable consent requirements.</p>
 <h2>Third-party services</h2><p>Payment providers and other service providers may use their own cookies or technologies when a customer interacts with their hosted services. Their own privacy and cookie terms may also apply.</p>
 <h2>Managing cookies</h2><p>Browser settings can be used to restrict or delete cookies. Blocking essential cookies may prevent sign-in, booking or other portal features from functioning correctly.</p>
 <p className="legal-note">This policy should be updated whenever analytics, advertising, embedded content or other tracking technologies are introduced.</p>
 </section></main>;
}
