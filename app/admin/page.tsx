import Link from "next/link";
import AdminSignOut from "@/components/admin-sign-out";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const modules = [
  ["01","Enquiries","Review new journey requests and customer details.","/admin/enquiries"],
  ["02","Quotes","Build itineraries, supplier costs and customer pricing.","/admin/quotes"],
  ["03","Bookings","Track confirmed trips, deposits and outstanding balances.","/admin/bookings"],
  ["04","Suppliers","Manage drivers, vehicles, hotels and experience partners.","/admin/suppliers"],
  ["05","Payments","Monitor settlement, gateway exceptions and customer payment activity.","/admin/payments"],
  ["06","Cancellations","Review cancellation requests, policy assessments and refund decisions.","/admin/cancellations"],
  ["07","Reconciliation","Review gateway ageing, refunds and reconciliation activity.","/admin/payments/reconciliation"],
  ["08","Audit Trail","Review operational and financial actions recorded by the platform.","/admin/audit"],
  ["09","Finance Exceptions","Review ledger inconsistencies and record controlled resolutions.","/admin/finance-exceptions"],
] as const;

export default async function Admin() {
  const [enquiries, quotes, bookings, received] = await Promise.all([
    prisma.journeyEnquiry.findMany({
      where: { status: { in: ["NEW", "REVIEWING"] } },
      select: { id: true, status: true, customer: { select: { name: true } }, createdAt: true },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
    prisma.quote.findMany({
      where: { status: { in: ["SENT", "ACCEPTED"] } },
      select: { id: true, status: true, enquiry: { select: { customer: { select: { name: true } } } }, booking: { select: { id: true } } },
      orderBy: { updatedAt: "desc" },
      take: 20,
    }),
    prisma.booking.findMany({
      where: { status: "PENDING" },
      select: { id: true, reference: true, customer: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
    prisma.auditLog.findMany({
      where: { action: "INBOX_EMAIL_RECEIVED", entityType: "INBOX_EMAIL" },
      orderBy: { createdAt: "desc" },
      take: 100,
      select: { entityId: true },
    }),
  ]);

  const receivedIds = [...new Set(received.map((event) => event.entityId))];
  const viewed = receivedIds.length ? await prisma.auditLog.findMany({
    where: { action: "INBOX_EMAIL_VIEWED", entityType: "INBOX_EMAIL", entityId: { in: receivedIds } },
    select: { entityId: true },
  }) : [];
  const viewedIds = new Set(viewed.map((event) => event.entityId));
  const unreadCount = receivedIds.filter((id) => !viewedIds.has(id)).length;

  const newEnquiries = enquiries.length;
  const awaitingCustomer = quotes.filter((quote) => quote.status === "SENT").length;
  const acceptedAwaitingBooking = quotes.filter((quote) => quote.status === "ACCEPTED" && !quote.booking).length;
  const pendingBookings = bookings.length;
  const hasActions = newEnquiries + awaitingCustomer + acceptedAwaitingBooking + pendingBookings > 0;

  return <main>
    <nav className="nav solid">
      <Link className="brand" href="/">ROSE <span>SAFARIS AFRICA</span></Link>
      <span className="admin-label">OPERATIONS</span>
      <div className="admin-nav-actions"><Link className="text-link dark-link" href="/">View website →</Link><AdminSignOut /></div>
    </nav>

    <section className="admin-hero">
      <p className="eyebrow dark">ROSE SAFARIS AFRICA · ADMIN</p>
      <h1>Operations<br/><em>dashboard.</em></h1>
      <p>Manage the journey from first enquiry to confirmed booking.</p>
    </section>

    <section className="admin-workflow" aria-labelledby="workflow-heading">
      <div className="admin-section-heading">
        <div><p className="eyebrow dark">WORKFLOW</p><h2 id="workflow-heading">Action required</h2></div>
        <span>{hasActions ? "Prioritised operational queue" : "No immediate actions"}</span>
      </div>
      {hasActions ? (
        <div className="workflow-grid">
          {newEnquiries > 0 && <Link className="workflow-card" href="/admin/enquiries"><span className="workflow-count">{newEnquiries}</span><div><strong>New enquiries</strong><p>Review customer requests and prepare the next response.</p></div><b>Review enquiries →</b></Link>}
          {awaitingCustomer > 0 && <Link className="workflow-card" href="/admin/quotes"><span className="workflow-count">{awaitingCustomer}</span><div><strong>Quotes awaiting customer</strong><p>These proposals have been sent and are waiting for a response.</p></div><b>View quotes →</b></Link>}
          {acceptedAwaitingBooking > 0 && <Link className="workflow-card workflow-card-primary" href="/admin/quotes"><span className="workflow-count">{acceptedAwaitingBooking}</span><div><strong>Accepted · booking required</strong><p>Customer-approved quotes are ready to become bookings.</p></div><b>Create bookings →</b></Link>}
          {pendingBookings > 0 && <Link className="workflow-card" href="/admin/bookings"><span className="workflow-count">{pendingBookings}</span><div><strong>Bookings pending confirmation</strong><p>Review the confirmed-trip setup, payment position and next operational step.</p></div><b>Review bookings →</b></Link>}
        </div>
      ) : (
        <div className="workflow-clear"><strong>Everything is caught up.</strong><span>The commercial pipeline has no immediate action requiring attention.</span></div>
      )}
    </section>

    <section className="admin-grid" aria-label="Operations modules">
      {modules.map(([n,title,description,href])=><Link href={href} className="admin-card" key={title}><span>{n}</span><h2>{title}</h2><p>{description}</p><b>Open →</b></Link>)}
      <Link href="/admin/inbox" className="admin-card admin-card-inbox">
        <span>10</span>
        <div className="admin-card-title-row"><h2>Inbox</h2>{unreadCount > 0 ? <strong className="admin-unread-badge">{unreadCount} unread</strong> : null}</div>
        <p>Read booking and customer correspondence received through Resend.</p><b>Open →</b>
      </Link>
    </section>
  </main>;
}
