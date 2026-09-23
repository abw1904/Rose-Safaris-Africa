import Link from "next/link";
import AdminSignOut from "@/components/admin-sign-out";

const modules = [
  ["01","Enquiries","Review new journey requests and customer details.","/admin/enquiries"],
  ["02","Quotes","Build itineraries, supplier costs and customer pricing.","/admin/quotes"],
  ["03","Bookings","Track confirmed trips, deposits and outstanding balances.","/admin/bookings"],
  ["04","Suppliers","Manage drivers, vehicles, hotels and experience partners.","/admin/suppliers"],
  ["05","Inbox","Read booking and customer correspondence received through Resend.","/admin/inbox"],
];

export default function Admin() {
  return <main>
    <nav className="nav solid">
      <Link className="brand" href="/">ROSE <span>SAFARIS AFRICA</span></Link>
      <span className="admin-label">OPERATIONS</span>
      <div className="admin-nav-actions">
        <Link className="text-link dark-link" href="/">View website →</Link>
        <AdminSignOut />
      </div>
    </nav>
    <section className="admin-hero">
      <p className="eyebrow dark">ROSE SAFARIS AFRICA · ADMIN</p>
      <h1>Operations<br/><em>dashboard.</em></h1>
      <p>Manage the journey from first enquiry to confirmed booking.</p>
    </section>
    <section className="admin-grid">
      {modules.map(([n,title,description,href])=><Link href={href} className="admin-card" key={title}><span>{n}</span><h2>{title}</h2><p>{description}</p><b>Open →</b></Link>)}
    </section>
  </main>;
}
