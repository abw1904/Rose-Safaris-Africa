"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import AdminListControls from "@/components/admin-list-controls";

type Booking = {
  id: string;
  reference: string;
  status: string;
  totalMinor: number;
  depositMinor: number;
  balanceMinor: number;
  currency: string;
  customer: { name: string; email: string };
  payments: { amountMinor: number; status: string }[];
};

function nextAction(b: Booking) {
  const paid = b.payments.filter(p => p.status === "PAID").reduce((s,p) => s + p.amountMinor, 0);
  if (b.status === "CANCELLED") return { label: "CANCELLED", detail: "No further execution actions", tone: "complete" };
  if (b.balanceMinor > 0 && paid === 0) return { label: "PAYMENT REQUIRED", detail: "Customer payment is still outstanding", tone: "attention" };
  if (b.balanceMinor > 0) return { label: "BALANCE OUTSTANDING", detail: "Monitor remaining customer balance", tone: "waiting" };
  if (b.status === "PENDING") return { label: "READY TO CONFIRM", detail: "Review operational readiness before confirmation", tone: "attention" };
  if (b.status === "CONFIRMED") return { label: "IN PREPARATION", detail: "Manage suppliers and itinerary", tone: "waiting" };
  if (b.status === "IN_PROGRESS") return { label: "IN PROGRESS", detail: "Monitor the live journey", tone: "waiting" };
  return { label: b.status, detail: "Booking requires no immediate action", tone: "complete" };
}

export default function Bookings() {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [filter, setFilter] = useState("ALL");
  const [message, setMessage] = useState("");
  const [quote, setQuote] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [pagination,setPagination]=useState({total:0,page:1,pageSize:25,range:"7d",sort:"newest"});

  async function load() {
    const r = await fetch("/api/bookings?" + window.location.search.replace(/^\?/,""), { cache: "no-store" });
    const d = await r.json();
    if (r.ok) { setBookings(d.bookings ?? []); setPagination(d.pagination ?? pagination); }
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setQuote(params.get("quote"));
    load();
  }, [typeof window !== "undefined" ? window.location.search : ""]);

  const money = (n: number, c: string) =>
    new Intl.NumberFormat("en-US", { style: "currency", currency: c }).format(n / 100);

  async function create() {
    if (!quote || creating) return;
    setCreating(true);
    const r = await fetch("/api/bookings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ quoteId: quote }),
    });
    const d = await r.json();
    setMessage(r.ok ? "Booking " + d.booking.reference + " created." : (d.error ?? "Unable to create booking."));
    if (r.ok) {
      setQuote(null);
      await load();
    }
    setCreating(false);
  }

  const counts = useMemo(() => ({
    ALL: bookings.length,
    attention: bookings.filter(b => nextAction(b).tone === "attention").length,
    waiting: bookings.filter(b => nextAction(b).tone === "waiting").length,
    complete: bookings.filter(b => nextAction(b).tone === "complete").length,
  }), [bookings]);

  const visible = useMemo(() => filter === "ALL" ? bookings : bookings.filter(b => nextAction(b).tone === filter), [bookings, filter]);

  return (
    <main>
      <nav className="nav solid">
        <Link className="brand" href="/">ROSE <span>SAFARIS AFRICA</span></Link>
        <Link className="text-link dark-link" href="/admin">← Dashboard</Link>
      </nav>

      <section className="admin-content">
        <p className="eyebrow dark">OPERATIONS · CONFIRMED JOURNEYS</p>
        <h1>Bookings</h1>
        <p className="admin-intro">One operational view for customer payment, journey status and execution readiness.</p>

        {quote && (
          <div className="admin-form conversion-panel">
            <p className="eyebrow dark">NEXT COMMERCIAL STEP</p>
            <h2>Convert accepted quote</h2>
            <p>This will create one booking from the accepted quote and carry forward the approved USD pricing and travel dates.</p>
            <button className="admin-button" onClick={create} disabled={creating}>
              {creating ? "Creating booking…" : "Create booking →"}
            </button>
            {message && <p className="form-message">{message}</p>}
          </div>
        )}

        {!quote && message && <p className="form-message">{message}</p>}

        <div className="pipeline-summary">
          <button className={filter === "ALL" ? "pipeline-filter active" : "pipeline-filter"} onClick={() => setFilter("ALL")}>All <span>{counts.ALL}</span></button>
          <button className={filter === "attention" ? "pipeline-filter active" : "pipeline-filter"} onClick={() => setFilter("attention")}>Action required <span>{counts.attention}</span></button>
          <button className={filter === "waiting" ? "pipeline-filter active" : "pipeline-filter"} onClick={() => setFilter("waiting")}>In preparation <span>{counts.waiting}</span></button>
          <button className={filter === "complete" ? "pipeline-filter active" : "pipeline-filter"} onClick={() => setFilter("complete")}>Complete / closed <span>{counts.complete}</span></button>
        </div>

        <div className="admin-list">
          <div className="admin-section-heading">
            <div><p className="eyebrow dark">BOOKING REGISTER</p><h2>Recent journeys</h2></div>
            <AdminListControls total={pagination.total} page={pagination.page} pageSize={pagination.pageSize} range={pagination.range} sort={pagination.sort} sortOptions={[{value:"newest",label:"Newest first"},{value:"oldest",label:"Oldest first"},{value:"status",label:"Status"},{value:"name",label:"Customer name"}]} />
            <span>{visible.length} shown</span>
          </div>
          {visible.length === 0 ? (
            <div className="empty-state">
              <span>03</span>
              <h2>{bookings.length ? "No bookings in this view" : "No bookings yet"}</h2>
              <p>{bookings.length ? "Choose another operational filter to see the remaining journeys." : "Accept a quote and convert it into a customer booking."}</p>
            </div>
          ) : visible.map(b => {
            const action = nextAction(b);
            const paid = b.payments.filter(p => p.status === "PAID").reduce((s,p) => s + p.amountMinor, 0);
            return (
              <article className="admin-table-row booking-row" key={b.id}>
                <div className="booking-main">
                  <div className="enquiry-heading">
                    <strong>{b.reference}</strong>
                    <span className={"status-pill status-"+action.tone}>{action.label}</span>
                  </div>
                  <p>{b.customer.name} · {b.customer.email}</p>
                  <p>Booking status: {b.status} · Paid: {money(paid, b.currency)}</p>
                </div>
                <div className="admin-metrics booking-metrics">
                  <span><small>TOTAL</small>{money(b.totalMinor, b.currency)}</span>
                  <span><small>DEPOSIT</small>{money(b.depositMinor, b.currency)}</span>
                  <span><small>BALANCE</small>{money(b.balanceMinor, b.currency)}</span>
                </div>
                <div className="booking-next">
                  <small>NEXT ACTION</small>
                  <span>{action.detail}</span>
                  <Link className="admin-action-link" href={"/admin/bookings/" + b.id}>Open booking →</Link>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </main>
  );
}
