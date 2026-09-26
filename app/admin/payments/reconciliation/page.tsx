"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type CurrencyTotal = { currency: string; count: number; amountMinor: number };
type RefundException = {
  bookingId: string;
  reference: string;
  currency: string;
  paidMinor: number | null;
  processedRefundMinor: number | null;
  error: string;
};
type BalanceException = {
  bookingId: string;
  reference: string;
  currency: string;
  recordedPaidMinor: number;
  derivedPaidMinor: number;
  deltaMinor: number;
  paymentCurrencies: string[];
};
type Dashboard = {
  pendingOlderThanTenMinutes: number;
  paid: CurrencyTotal[];
  failed: CurrencyTotal[];
  refunds: CurrencyTotal[];
  refundExceptions: RefundException[];
  balanceExceptions: BalanceException[];
  recentReconciliations: { id: string; action: string; entityId: string; metadata?: Record<string, unknown> | null; createdAt: string }[];
};

const money = (minor: number, currency: string) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency }).format(minor / 100);
const date = (v: string) =>
  new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" }).format(new Date(v));

function CurrencyTotals({ rows, empty = "—" }: { rows: CurrencyTotal[]; empty?: string }) {
  if (!rows.length) return <>{empty}</>;
  return (
    <div className="admin-stack">
      {rows.map((row) => (
        <span key={row.currency}>
          {money(row.amountMinor, row.currency)}
          <small>{row.count} transaction{row.count === 1 ? "" : "s"}</small>
        </span>
      ))}
    </div>
  );
}

export default function ReconciliationPage() {
  const [data, setData] = useState<Dashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [message, setMessage] = useState("");

  async function load() {
    setLoading(true);
    try {
      const r = await fetch("/api/payments/reconciliation", { cache: "no-store" });
      const d = await r.json();
      setData(d);
    } finally {
      setLoading(false);
    }
  }

  async function reconcile() {
    setRunning(true);
    setMessage("");
    try {
      const r = await fetch("/api/payments/reconciliation", { method: "POST" });
      const d = await r.json();
      setMessage(
        r.ok
          ? `Checked ${d.checked ?? 0}; paid ${d.paid ?? 0}; failed ${d.failed ?? 0}.`
          : (d.error ?? "Reconciliation failed."),
      );
      await load();
    } finally {
      setRunning(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  return (
    <main>
      <nav className="nav solid">
        <Link className="brand" href="/">ROSE <span>SAFARIS AFRICA</span></Link>
        <Link className="text-link dark-link" href="/admin/payments">← Payments</Link>
      </nav>
      <section className="admin-content">
        <p className="eyebrow dark">OPERATIONS · FINANCE</p>
        <h1>Payment reconciliation</h1>
        <p className="admin-intro">
          Identify ageing gateway transactions, verify payment-ledger integrity and manually trigger the server-side Paystack verification process.
        </p>

        <div className="admin-metrics large">
          <span><small>AGEING PENDING</small>{loading ? "…" : data?.pendingOlderThanTenMinutes ?? 0}</span>
          <span><small>PAID</small>{loading ? "…" : <CurrencyTotals rows={data?.paid ?? []} />}</span>
          <span><small>REFUNDS</small>{loading ? "…" : <CurrencyTotals rows={data?.refunds ?? []} />}</span>
          <span><small>FAILED</small>{loading ? "…" : <CurrencyTotals rows={data?.failed ?? []} />}</span>
          <span><small>REFUND EXCEPTIONS</small>{loading ? "…" : data?.refundExceptions.length ?? 0}</span>
        </div>

        <div className="admin-card">
          <h2>Gateway reconciliation</h2>
          <p>Only pending Paystack payments older than ten minutes are eligible. Each result is rechecked transactionally before settlement.</p>
          <button className="text-button admin-primary-action" type="button" disabled={running} onClick={() => void reconcile()}>
            {running ? "Reconciling…" : "Run reconciliation →"}
          </button>
          {message && <p>{message}</p>}
        </div>

        <div className="admin-card">
          <h2>Refund integrity</h2>
          <p>
            Processed refunds are checked against gross paid amounts and booking currency.
            Any mismatch is isolated for operational review rather than being silently netted.
          </p>
          {!data?.refundExceptions.length ? (
            <p><strong>No refund integrity exceptions detected.</strong></p>
          ) : (
            <div className="admin-list">
              {data.refundExceptions.map((item) => (
                <article className="admin-list-item" key={item.bookingId}>
                  <div>
                    <strong>{item.reference}</strong>
                    <p>{item.currency} · {item.error}</p>
                  </div>
                  <p>
                    Paid: {item.paidMinor == null ? "—" : money(item.paidMinor, item.currency)} ·
                    Processed refunds:{" "}
                    {item.processedRefundMinor == null
                      ? "—"
                      : money(item.processedRefundMinor, item.currency)}
                  </p>
                  <Link className="text-link dark-link" href="/admin/cancellations">
                    Review cancellations →
                  </Link>
                </article>
              ))}
            </div>
          )}
        </div>

        <div className="admin-card">
          <h2>Balance integrity</h2>
          <p>
            The platform compares each non-cancelled booking balance with its recorded paid payments in the booking currency.
            Currency mismatches and ledger deltas require review before financial close.
          </p>
          {!data?.balanceExceptions.length ? (
            <p><strong>No booking balance exceptions detected.</strong></p>
          ) : (
            <div className="admin-list">
              {data.balanceExceptions.map((item) => (
                <article className="admin-list-item" key={item.bookingId}>
                  <div>
                    <strong>{item.reference}</strong>
                    <p>{item.currency} · payment currencies: {item.paymentCurrencies.join(", ")}</p>
                  </div>
                  <p>
                    Recorded paid: {money(item.recordedPaidMinor, item.currency)} ·
                    Derived paid: {money(item.derivedPaidMinor, item.currency)} ·
                    Delta: {money(item.deltaMinor, item.currency)}
                  </p>
                </article>
              ))}
            </div>
          )}
        </div>

        <div className="admin-list">
          <h2>Recent reconciliations</h2>
          {!data?.recentReconciliations.length ? <p>No reconciliation events recorded yet.</p> :
            data.recentReconciliations.map(event => (
              <article className="admin-list-item" key={event.id}>
                <div><strong>{event.entityId}</strong><p>{date(event.createdAt)}</p></div>
                {event.metadata ? (\n                  <details className="admin-audit-payload">\n                    <summary>View event payload</summary>\n                    <pre>{JSON.stringify(event.metadata, null, 2)}</pre>\n                  </details>\n                ) : <p>—</p>}
              </article>
            ))}
        </div>
      </section>
    </main>
  );
}
