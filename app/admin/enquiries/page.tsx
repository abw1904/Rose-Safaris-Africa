import Link from "next/link";

export default function Enquiries() {
  return <main><nav className="nav solid"><Link className="brand" href="/">ROSE <span>SAFARIS AFRICA</span></Link><Link className="text-link dark-link" href="/admin">← Dashboard</Link></nav><section className="admin-content"><p className="eyebrow dark">OPERATIONS</p><h1>Journey enquiries</h1><div className="empty-state"><span>01</span><h2>No enquiries yet</h2><p>Customer requests submitted through Design Your Journey will appear here.</p></div></section></main>;
}
