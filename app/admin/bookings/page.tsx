"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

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

export default function Bookings() {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [message, setMessage] = useState("");
  const [quote, setQuote] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setQuote(params.get("quote"));

    fetch("/api/bookings")
      .then((r) => r.json())
      .then((d) => setBookings(d.bookings ?? []));
  }, []);

  const money = (n: number, c: string) =>
    new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: c,
    }).format(n / 100);

  async function create() {
    if (!quote) return;

    const r = await fetch("/api/bookings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ quoteId: quote }),
    });
    const d = await r.json();

    setMessage(
      r.ok
        ? "Booking " + d.booking.reference + " created."
        : (d.error ?? "Unable to create booking."),
    );

    if (r.ok) {
      const x = await fetch("/api/bookings");
      setBookings((await x.json()).bookings ?? []);
    }
  }

  return (
    <main>
      <nav className="nav solid">
        <Link className="brand" href="/">
          ROSE <span>SAFARIS AFRICA</span>
        </Link>
        <Link className="text-link dark-link" href="/admin">
          ← Dashboard
        </Link>
      </nav>

      <section className="admin-content">
        <p className="eyebrow dark">OPERATIONS</p>
        <h1>Bookings</h1>
        <p className="admin-intro">
          Confirmed trips, deposits, balances and payment activity.
        </p>

        {quote && (
          <div className="admin-form">
            <h2>Convert accepted quote</h2>
            <p>
              Only accepted quotes can become bookings. The booking inherits
              the approved customer price, deposit and balance.
            </p>
            <button className="admin-button" onClick={create}>
              Create booking →
            </button>
            {message && <p className="form-message">{message}</p>}
          </div>
        )}

        <div className="admin-list">
          <h2>Recent bookings</h2>
          {bookings.length === 0 ? (
            <div className="empty-state">
              <span>03</span>
              <h2>No bookings yet</h2>
              <p>
                Accept a quote and convert it into a customer booking.
              </p>
            </div>
          ) : (
            bookings.map((b) => (
              <article className="admin-list-item" key={b.id}>
                <div>
                  <strong>{b.reference}</strong>
                  <p>
                    {b.customer.name} · {b.status}
                  </p>
                </div>
                <div className="admin-metrics">
                  <span>
                    <small>TOTAL</small>
                    {money(b.totalMinor, b.currency)}
                  </span>
                  <span>
                    <small>DEPOSIT</small>
                    {money(b.depositMinor, b.currency)}
                  </span>
                  <span>
                    <small>BALANCE</small>
                    {money(b.balanceMinor, b.currency)}
                  </span>
                </div>
                <Link className="text-button" href={"/admin/bookings/" + b.id}>
                  Internal finances →
                </Link>
              </article>
            ))
          )}
        </div>
      </section>
    </main>
  );
}
