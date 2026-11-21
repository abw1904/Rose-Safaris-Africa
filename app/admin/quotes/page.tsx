"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import AdminListControls from "@/components/admin-list-controls";

type Enquiry = { id: string; customer: { name: string }; destinations: string[]; guests?: number | null; packageName?: string | null; packagePriceMinor?: number | null; packagePriceShown?: boolean | null; startDate?: string | null; endDate?: string | null };
type Quote = {
  id: string;
  totalMinor: number;
  supplierCostMinor: number;
  grossMarginMinor: number;
  depositMinor: number;
  depositPercent: number | null;
  currency: string;
  status: string;
  expiresAt?: string | null;
  notes?: string | null;
  enquiry: { id: string; customer: { name: string; email?: string }; destinations: string[] };
  booking?: { reference: string } | null;
};

const money = (n: number, c: string) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: c }).format(n / 100);

export default function Quotes() {
  const [enquiries, setEnquiries] = useState<Enquiry[]>([]);
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [enquiryId, setEnquiryId] = useState("");
  const [total, setTotal] = useState("");
  const [selectedEnquiry, setSelectedEnquiry] = useState<Enquiry | null>(null);
  const [supplierCost, setSupplierCost] = useState("");
  const [deposit, setDeposit] = useState("50");
  const [message, setMessage] = useState("");
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTotal, setEditTotal] = useState("");
  const [editSupplierCost, setEditSupplierCost] = useState("");
  const [editDeposit, setEditDeposit] = useState("50");
  const [editNotes, setEditNotes] = useState("");
  const [savingId, setSavingId] = useState<string | null>(null);
  const [pagination,setPagination]=useState({total:0,page:1,pageSize:25,range:"7d",sort:"newest"});

  useEffect(() => {
    const requestedEnquiry = new URLSearchParams(window.location.search).get("enquiry");
    if (requestedEnquiry) setEnquiryId(requestedEnquiry);
  }, []);

  async function load() {
    const query = window.location.search.replace(/^\?/,"");
    const [e, q] = await Promise.all([fetch("/api/enquiries?range=all&pageSize=50"), fetch("/api/quotes?"+query)]);
    const ej = await e.json();
    const qj = await q.json();
    const loadedEnquiries = ej.enquiries ?? [];
    setEnquiries(loadedEnquiries);
    const requestedEnquiry = new URLSearchParams(window.location.search).get("enquiry");
    if (requestedEnquiry) {
      const selected = loadedEnquiries.find((x: Enquiry) => x.id === requestedEnquiry) ?? null;
      setSelectedEnquiry(selected);
      if (selected?.packagePriceMinor && selected.packagePriceShown !== false) setTotal(((selected.packagePriceMinor / 100) * (selected.guests ?? 1)).toFixed(2));
      else if (selected?.packagePriceShown === false) setTotal("");
    }
    setQuotes(qj.quotes ?? []);
    setPagination(qj.pagination ?? pagination);
  }

  useEffect(() => { void load(); }, [typeof window !== "undefined" ? window.location.search : ""]);

  function beginEdit(q: Quote) {
    setEditingId(q.id);
    setEditTotal((q.totalMinor / 100).toFixed(2));
    setEditSupplierCost((q.supplierCostMinor / 100).toFixed(2));
    setEditDeposit(String(q.depositPercent ?? (q.totalMinor ? Math.round(q.depositMinor / q.totalMinor * 100) : 50)));
    setEditNotes(q.notes ?? "");
    setMessage("");
  }

  async function createQuote(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (creating) return;
    setCreating(true);
    setMessage("");
    try {
      const r = await fetch("/api/quotes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          enquiryId,
          totalMinor: Math.round(Number(total) * 100),
          supplierCostMinor: Math.round(Number(supplierCost || 0) * 100),
          depositPercent: Number(deposit),
        }),
      });
      const d = await r.json();
      if (!r.ok) {
        setMessage(d.error ?? "Unable to create quote.");
        if (d.quote) {
          beginEdit(d.quote);
          document.getElementById("recent-quotes")?.scrollIntoView({ behavior: "smooth", block: "start" });
        }
        return;
      }
      setMessage("Quote created. It is ready to review and send to the customer.");
      setTotal("");
      setSupplierCost("");
      await load();
    } finally {
      setCreating(false);
    }
  }

  async function saveEdit(id: string, emailCustomer: boolean) {
    if (savingId) return;
    setSavingId(id);
    setMessage("");
    try {
      const r = await fetch(`/api/quotes/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          totalMinor: Math.round(Number(editTotal) * 100),
          supplierCostMinor: Math.round(Number(editSupplierCost || 0) * 100),
          depositPercent: Number(editDeposit),
          notes: editNotes,
          emailCustomer,
        }),
      });
      const d = await r.json();
      if (!r.ok) {
        setMessage(d.error ?? "Unable to update quote.");
        return;
      }
      setEditingId(null);
      setMessage(emailCustomer ? "Quote updated and customer email notification queued." : "Quote updated.");
      await load();
    } finally {
      setSavingId(null);
    }
  }

  async function sendQuote(id: string) {
    if (savingId) return;
    setSavingId(id);
    setMessage("");
    try {
      const r = await fetch(`/api/quotes/${id}/send`, { method: "POST" });
      const d = await r.json();
      if (!r.ok) {
        setMessage(d.error ?? "Unable to send quote.");
        return;
      }
      setMessage("Quote sent to the customer portal and email queue.");
      await load();
    } finally {
      setSavingId(null);
    }
  }

  return (
    <main>

      <section className="admin-content"><div className="admin-detail-toolbar"><div><Link className="admin-back-link" href="/admin">← Dashboard</Link><span className="admin-detail-context">COMMERCIAL WORKSPACE</span></div><div className="admin-detail-actions"><Link className="admin-secondary-button" href="/admin/enquiries">Enquiries</Link><Link className="admin-secondary-button" href="/admin/bookings">Bookings</Link></div></div>
        <p className="eyebrow dark">OPERATIONS</p>
        <h1>Quotes</h1>
        <p className="admin-intro">Prepare a considered proposal, review margin, then release it to the customer's private portal.</p>

        {message && <div className="form-message quote-action-message" role="status" aria-live="polite">{message}</div>}

        <form className="admin-form" onSubmit={createQuote}>
          <h2>Create draft quote · USD</h2>
          <p className="admin-form-note">One active quote per enquiry. If a quote already exists, edit the existing quote below instead of creating another.</p>
          <label>
            Enquiry
            <select value={enquiryId} onChange={(e) => { const id=e.target.value; setEnquiryId(id); const selected=enquiries.find(x=>x.id===id)??null; setSelectedEnquiry(selected); if(selected?.packagePriceMinor && selected.packagePriceShown!==false) setTotal(((selected.packagePriceMinor/100)*(selected.guests ?? 1)).toFixed(2)); else if(selected?.packagePriceShown===false) setTotal(""); }} required>
              <option value="">Select enquiry</option>
              {enquiries.map((e) => <option key={e.id} value={e.id}>{e.customer.name} · {e.destinations.join(", ") || "Custom journey"}</option>)}
            </select>
          </label>
          {selectedEnquiry?.packagePriceShown===false&&<p className="admin-form-note">This curated safari was submitted without a public price. Speak with the customer about their expectations and budget before setting the quotation. No internal package price has been pre-filled.</p>}
          <div className="form-row quote-price-fields">
            <label>
              Total price · USD
              <input type="number" min="1" step="0.01" value={total} onChange={(e) => setTotal(e.target.value)} placeholder="e.g. 3000" aria-describedby="quote-price-help" required />
              <span className="admin-field-help" id="quote-price-help">Customer-facing selling price. Enter the amount in USD, without the currency symbol.</span>
            </label>
            <label>
              Supplier cost · USD
              <input type="number" min="0" step="0.01" value={supplierCost} onChange={(e) => setSupplierCost(e.target.value)} placeholder="e.g. 2600" aria-describedby="quote-cost-help" />
              <span className="admin-field-help" id="quote-cost-help">Internal supplier cost used to calculate the gross margin.</span>
            </label>
            <label>
              Deposit · %
              <input type="number" min="0" max="100" value={deposit} onChange={(e) => setDeposit(e.target.value)} aria-describedby="quote-deposit-help" />
              <span className="admin-field-help" id="quote-deposit-help">Percentage requested before the journey begins.</span>
            </label>
          </div>
          <button className="admin-button" type="submit" disabled={creating}>{creating ? "Creating quote…" : "Create draft quote →"}</button>
        </form>

        <div className="admin-list" id="recent-quotes">
          <div className="admin-section-heading"><div><h2>Recent quotes</h2></div><span>{pagination.total} in selected range</span></div>
          <AdminListControls total={pagination.total} page={pagination.page} pageSize={pagination.pageSize} range={pagination.range} sort={pagination.sort} sortOptions={[{value:"newest",label:"Newest first"},{value:"oldest",label:"Oldest first"},{value:"amount_desc",label:"Price high to low"},{value:"amount_asc",label:"Price low to high"},{value:"status",label:"Status"}]} />
          {quotes.length === 0 ? (
            <div className="empty-state"><span>02</span><h2>No quotes yet</h2><p>Create the first draft from a customer enquiry above.</p></div>
          ) : quotes.map((q) => (
            <article className="admin-table-row quote-admin-row" key={q.id}>
              {editingId === q.id ? (
                <div className="quote-editor">
                  <div><strong>Edit quote · {q.enquiry.customer.name}</strong><p>{q.enquiry.destinations.join(" · ") || "Custom journey"} · {q.status}</p></div>
                  <div className="form-row quote-price-fields">
                    <label>
                      Total price · USD
                      <input type="number" min="1" step="0.01" value={editTotal} onChange={(e) => setEditTotal(e.target.value)} placeholder="e.g. 3000" />
                      <span className="admin-field-help">Customer-facing selling price in USD.</span>
                    </label>
                    <label>
                      Supplier cost · USD
                      <input type="number" min="0" step="0.01" value={editSupplierCost} onChange={(e) => setEditSupplierCost(e.target.value)} placeholder="e.g. 2600" />
                      <span className="admin-field-help">Internal cost used for the gross-margin calculation.</span>
                    </label>
                    <label>
                      Deposit · %
                      <input type="number" min="0" max="100" value={editDeposit} onChange={(e) => setEditDeposit(e.target.value)} />
                      <span className="admin-field-help">Upfront percentage requested from the customer.</span>
                    </label>
                  </div>
                  <label>Quote note<textarea value={editNotes} onChange={(e) => setEditNotes(e.target.value)} rows={4} maxLength={5000} /></label>
                  <div className="admin-actions">
                    <button className="admin-button" type="button" disabled={savingId === q.id} onClick={() => void saveEdit(q.id, q.status === "SENT")}>
                      {savingId === q.id ? "Saving…" : q.status === "SENT" ? "Update & email customer →" : "Save quote →"}
                    </button>
                    <button className="text-button" type="button" disabled={savingId === q.id} onClick={() => setEditingId(null)}>Cancel</button>
                  </div>
                  {q.status === "SENT" && <p className="admin-form-note">Saving a sent quote updates the customer portal and queues an email notification automatically.</p>}
                </div>
              ) : (
                <>
                  <div><strong>{q.enquiry.customer.name}</strong><p>{q.enquiry.destinations.join(" · ") || "Custom journey"} · {q.status}</p></div>
                  <div className="admin-metrics">
                    <span><small>PRICE</small>{money(q.totalMinor, q.currency)}</span>
                    <span><small>COST</small>{money(q.supplierCostMinor, q.currency)}</span>
                    <span><small>MARGIN</small>{money(q.grossMarginMinor, q.currency)}</span>
                  </div>
                  {(q.status === "DRAFT" || q.status === "SENT") && <button className="text-button" disabled={savingId === q.id} onClick={() => beginEdit(q)}>Edit quote →</button>}
                  {q.status === "DRAFT" && <button className="text-button" disabled={savingId === q.id} onClick={() => void sendQuote(q.id)}>Send to customer →</button>}
                  {q.status === "SENT" && <span className="status-pill status-waiting">Awaiting customer</span>}
                  {q.status === "ACCEPTED" && !q.booking && <Link className="text-button" href={`/admin/bookings?quote=${q.id}`}>Create booking →</Link>}
                  {q.booking && <span className="status-pill status-complete">{q.booking.reference}</span>}
                </>
              )}
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
