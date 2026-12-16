"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type Exception = {
  id: string;
  code: string;
  severity: string;
  status: string;
  entityType: string;
  entityId: string;
  bookingId?: string | null;
  paymentId?: string | null;
  refundId?: string | null;
  message: string;
  details?: Record<string, unknown> | null;
  firstDetectedAt: string;
  lastDetectedAt: string;
};

const date = (value: string) =>
  new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Nairobi" }).format(new Date(value));

export default function FinanceExceptionsPage() {
  const [exceptions, setExceptions] = useState<Exception[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState("");

  async function load() {
    setLoading(true);
    try {
      const response = await fetch("/api/finance-exceptions", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) {
        setMessage(data.error ?? "Unable to load finance exceptions.");
        return;
      }
      setExceptions(data.exceptions ?? []);
    } finally {
      setLoading(false);
    }
  }

  async function act(id: string, action: "ACKNOWLEDGE" | "RESOLVE") {
    const resolutionNote =
      action === "RESOLVE"
        ? window.prompt("Describe the evidence and action taken to resolve this exception:")?.trim() ?? ""
        : "";

    if (action === "RESOLVE" && resolutionNote.length < 10) {
      setMessage("A resolution note of at least 10 characters is required.");
      return;
    }

    setBusy(id);
    setMessage("");
    try {
      const response = await fetch("/api/finance-exceptions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, action, resolutionNote: resolutionNote || undefined }),
      });
      const data = await response.json();
      setMessage(response.ok ? ("Exception " + (action === "RESOLVE" ? "resolved" : "acknowledged") + ".") : (data.error ?? "Unable to update exception."));
      if (response.ok) await load();
    } finally {
      setBusy(null);
    }
  }

  useEffect(() => { void load(); }, []);

  return (
    <main>
      <nav className="nav solid">
        <Link className="brand" href="/">ROSE <span>SAFARIS AFRICA</span></Link>
        <Link className="text-link dark-link" href="/admin">← Dashboard</Link>
      </nav>
      <section className="admin-content">
        <p className="eyebrow dark">FINANCE · CONTROLLED OPERATIONS</p>
        <h1>Finance exceptions</h1>
        <p className="admin-intro">
          Exceptions are generated from the payment and refund ledger. They remain visible until an operator records an auditable resolution.
        </p>
        {message && <p className="form-message">{message}</p>}

        {loading ? <p>Scanning ledger…</p> : exceptions.length === 0 ? (
          <div className="admin-card"><h2>No open exceptions</h2><p>The payment and refund integrity checks currently report a clean ledger.</p></div>
        ) : (
          <div className="admin-list">
            {exceptions.map((item) => (
              <article className="admin-list-item" key={item.id}>
                <div>
                  <strong>{item.severity} · {item.code}</strong>
                  <p>{item.message}</p>
                  <p>{item.entityType}: {item.entityId}</p>
                  <p>First detected {date(item.firstDetectedAt)} · Last detected {date(item.lastDetectedAt)}</p>
                  {item.bookingId && <p>Booking ID: {item.bookingId}</p>}
                  {item.paymentId && <p>Payment ID: {item.paymentId}</p>}
                  {item.refundId && <p>Refund ID: {item.refundId}</p>}
                  {item.details && <pre className="admin-exception-details">{JSON.stringify(item.details, null, 2)}</pre>}
                </div>
                <div className="admin-actions">
                  {item.status === "OPEN" && (
                    <button className="text-button" disabled={busy === item.id} onClick={() => void act(item.id, "ACKNOWLEDGE")}>
                      Acknowledge
                    </button>
                  )}
                  <button className="admin-button" disabled={busy === item.id} onClick={() => void act(item.id, "RESOLVE")}>
                    {busy === item.id ? "Saving…" : "Resolve exception"}
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
