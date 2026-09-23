"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type Dashboard = {
  pendingOlderThanTenMinutes: number;
  paid: { count: number; amountMinor: number };
  failed: { count: number; amountMinor: number };
  refunds: { count: number; amountMinor: number };
  recentReconciliations: { id: string; action: string; entityId: string; metadata?: Record<string, unknown> | null; createdAt: string }[];
};

const money = (n: number, currency = "USD") => new Intl.NumberFormat("en-US", { style: "currency", currency }).format(n / 100);
const date = (v: string) => new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" }).format(new Date(v));

export default function ReconciliationPage() {
  const [data, setData] = useState<Dashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [message, setMessage] = useState("");

  async function load() {
    setLoading(true);
    try { const r = await fetch("/api/payments/reconciliation", { cache: "no-store" }); const d = await r.json(); setData(d); }
    finally { setLoading(false); }
  }

  async function reconcile() {
    setRunning(true); setMessage("");
    try {
      const r = await fetch("/api/payments/reconciliation", { method: "POST" });
      const d = await r.json();
      setMessage(r.ok ? `Checked ${d.checked ?? 0}; paid ${d.paid ?? 0}; failed ${d.failed ?? 0}.` : (d.error ?? "Reconciliation failed."));
      await load();
    } finally { setRunning(false); }
  }

  useEffect(() => { void load(); }, []);

  return <main>
    <nav className="nav solid">
      <Link className="brand" href="/">ROSE <span>SAFARIS AFRICA</span></Link>
      <Link className="text-link dark-link" href="/admin/payments">← Payments</Link>
    </nav>
    <section className="admin-content">
      <p className="eyebrow dark">OPERATIONS · FINANCE</p>
      <h1>Payment reconciliation</h1>
      <p className="admin-intro">Identify ageing gateway transactions and manually trigger the server-side Paystack verification process.</p>
      <div className="admin-metrics large">
        <span><small>AGEING PENDING</small>{loading ? "…" : data?.pendingOlderThanTenMinutes ?? 0}</span>
        <span><small>PAID</small>{loading ? "…" : money(data?.paid.amountMinor ?? 0)}</span>
        <span><small>REFUNDS</small>{loading ? "…" : money(data?.refunds.amountMinor ?? 0)}</span>
        <span><small>FAILED</small>{loading ? "…" : data?.failed.count ?? 0}</span>
      </div>
      <div className="admin-card">
        <h2>Gateway reconciliation</h2>
        <p>Only pending Paystack payments older than ten minutes are eligible. Each result is rechecked transactionally before settlement.</p>
        <button className="text-button" type="button" disabled={running} onClick={() => void reconcile()}>{running ? "Reconciling…" : "Run reconciliation →"}</button>
        {message && <p>{message}</p>}
      </div>
      <div className="admin-list">
        <h2>Recent reconciliations</h2>
        {!data?.recentReconciliations.length ? <p>No reconciliation events recorded yet.</p> :
          data.recentReconciliations.map(event => <article className="admin-list-item" key={event.id}>
            <div><strong>{event.entityId}</strong><p>{date(event.createdAt)}</p></div>
            <p>{event.metadata ? JSON.stringify(event.metadata) : "—"}</p>
          </article>)}
      </div>
    </section>
  </main>;
}
