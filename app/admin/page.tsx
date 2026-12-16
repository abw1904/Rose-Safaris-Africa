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

const money = (minor: number, currency = "USD") =>
  new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: 0 }).format(minor / 100);

function kenyaGreeting(now = new Date()) {
  const hour = Number(new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Nairobi",
    hour: "2-digit",
    hourCycle: "h23",
  }).format(now));
  if (hour < 12) return "Good morning.";
  if (hour < 17) return "Good afternoon.";
  return "Good evening.";
}

export default async function Admin() {
  const [
    enquiries,
    quotes,
    bookings,
    received,
    confirmedRevenue,
    openBalance,
    activeBookings,
    openExceptions,
    pendingCancellations,
  ] = await Promise.all([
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
    prisma.booking.aggregate({
      where: { status: { in: ["CONFIRMED", "IN_PROGRESS", "COMPLETED"] }, currency: "USD" },
      _sum: { totalMinor: true },
    }),
    prisma.booking.aggregate({
      where: { status: { in: ["PENDING", "CONFIRMED", "IN_PROGRESS"] }, currency: "USD" },
      _sum: { balanceMinor: true },
    }),
    prisma.booking.count({
      where: { status: { in: ["CONFIRMED", "IN_PROGRESS"] } },
    }),
    prisma.financeException.count({ where: { status: "OPEN" } }),
    prisma.cancellationRequest.count({ where: { status: { in: ["REQUESTED", "UNDER_REVIEW"] } } }),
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
  const actionCount = newEnquiries + awaitingCustomer + acceptedAwaitingBooking + pendingBookings + openExceptions + pendingCancellations;

  return <main>
    <nav className="nav solid admin-legacy-nav">
      <Link className="brand" href="/">ROSE <span>SAFARIS AFRICA</span></Link>
      <span className="admin-label">OPERATIONS</span>
      <div className="admin-nav-actions"><Link className="text-link dark-link" href="/">View website →</Link><AdminSignOut /></div>
    </nav>

    <section className="admin-hero admin-dashboard-hero">
      <div>
        <p className="eyebrow dark">ROSE SAFARIS AFRICA · OPERATIONS</p>
        <h1>{kenyaGreeting()}<br/><em>Here is the operation.</em></h1>
        <p>One view of the customer pipeline, confirmed travel and financial attention points.</p>
      </div>
      <div className="admin-hero-meta"><span>LIVE OPERATIONS</span><strong>{new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Nairobi", day: "2-digit", month: "short", year: "numeric" }).format(new Date())}</strong></div>
    </section>

    <section className="admin-kpi-grid" aria-label="Operations summary">
      <Link href="/admin/enquiries" className="admin-kpi">
        <span>NEW ENQUIRIES</span><strong>{newEnquiries}</strong><small>Require first review</small>
      </Link>
      <Link href="/admin/bookings" className="admin-kpi">
        <span>ACTIVE BOOKINGS</span><strong>{activeBookings}</strong><small>Confirmed or in progress</small>
      </Link>
      <Link href="/admin/bookings" className="admin-kpi">
        <span>CONFIRMED REVENUE</span><strong>{money(confirmedRevenue._sum.totalMinor ?? 0)}</strong><small>USD booked value</small>
      </Link>
      <Link href="/admin/bookings" className={"admin-kpi" + ((openBalance._sum.balanceMinor ?? 0) > 0 ? " attention" : "")}>
        <span>OPEN BALANCE</span><strong>{money(openBalance._sum.balanceMinor ?? 0)}</strong><small>Across active bookings</small>
      </Link>
    </section>

    <section className="admin-workflow" aria-labelledby="workflow-heading">
      <div className="admin-section-heading">
        <div><p className="eyebrow dark">WORKFLOW · {actionCount}</p><h2 id="workflow-heading">Action required</h2></div>
        <span>{actionCount ? "Prioritised operational queue" : "No immediate actions"}</span>
      </div>
      {actionCount ? (
        <div className="workflow-grid">
          {newEnquiries > 0 && <Link className="workflow-card" href="/admin/enquiries"><span className="workflow-count">{newEnquiries}</span><div><strong>New enquiries</strong><p>Review customer requests and prepare the next response.</p></div><b>Review enquiries →</b></Link>}
          {awaitingCustomer > 0 && <Link className="workflow-card" href="/admin/quotes"><span className="workflow-count">{awaitingCustomer}</span><div><strong>Quotes awaiting customer</strong><p>These proposals have been sent and are waiting for a response.</p></div><b>View quotes →</b></Link>}
          {acceptedAwaitingBooking > 0 && <Link className="workflow-card workflow-card-primary" href="/admin/quotes"><span className="workflow-count">{acceptedAwaitingBooking}</span><div><strong>Accepted · booking required</strong><p>Customer-approved quotes are ready to become bookings.</p></div><b>Create bookings →</b></Link>}
          {pendingBookings > 0 && <Link className="workflow-card" href="/admin/bookings"><span className="workflow-count">{pendingBookings}</span><div><strong>Bookings pending confirmation</strong><p>Review payment position and operational readiness.</p></div><b>Review bookings →</b></Link>}
          {openExceptions > 0 && <Link className="workflow-card workflow-card-danger" href="/admin/finance-exceptions"><span className="workflow-count">{openExceptions}</span><div><strong>Finance exceptions</strong><p>Ledger or reconciliation exceptions require controlled review.</p></div><b>Review exceptions →</b></Link>}
          {pendingCancellations > 0 && <Link className="workflow-card" href="/admin/cancellations"><span className="workflow-count">{pendingCancellations}</span><div><strong>Cancellation requests</strong><p>Requests are awaiting assessment or review.</p></div><b>Review cancellations →</b></Link>}
        </div>
      ) : (
        <div className="workflow-clear"><strong>Everything is caught up.</strong><span>The commercial pipeline has no immediate action requiring attention.</span></div>
      )}
    </section>

    <section className="admin-dashboard-section">
      <div className="admin-section-heading"><div><p className="eyebrow dark">CONTROL CENTRE</p><h2>Operations</h2></div><span>Direct access to every operational module</span></div>
      <div className="admin-grid" aria-label="Operations modules">
        {modules.map(([n,title,description,href])=><Link href={href} className="admin-card" key={title}><span>{n}</span><h2>{title}</h2><p>{description}</p><b>Open module →</b></Link>)}
        <Link href="/admin/inbox" className="admin-card admin-card-inbox">
          <span>10</span>
          <div className="admin-card-title-row"><h2>Inbox</h2>{unreadCount > 0 ? <strong className="admin-unread-badge">{unreadCount} unread</strong> : null}</div>
          <p>Read booking and customer correspondence received through Resend.</p><b>Open inbox →</b>
        </Link>
      </div>
    </section>

    <section className="admin-status-legend" aria-label="Status legend">
      <span>STATUS LANGUAGE</span>
      <i className="status-dot green" /> Confirmed / paid
      <i className="status-dot amber" /> Awaiting action
      <i className="status-dot blue" /> In preparation
      <i className="status-dot red" /> Failed / cancelled
    </section>
  </main>;
}
