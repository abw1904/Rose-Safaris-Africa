"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import AdminListControls from "@/components/admin-list-controls";

type Event = {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  actorUserId?: string | null;
  metadata?: Record<string, unknown> | null;
  ipAddress?: string | null;
  createdAt: string;
};

const date = (v: string) => new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Nairobi" }).format(new Date(v));

export default function AuditPage() {
  const [events, setEvents] = useState<Event[]>([]);
  const [filter, setFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [pagination,setPagination]=useState({total:0,page:1,pageSize:25,range:"7d",sort:"newest"});

  async function load() {
    setLoading(true);
    try {
      const params = new URLSearchParams(window.location.search);
      if (filter) params.set("entityType", filter); else params.delete("entityType");
      const query = "?" + params.toString();
      const response = await fetch("/api/audit" + query, { cache: "no-store" });
      const data = await response.json();
      setEvents(data.events ?? []);
      setPagination(data.pagination ?? pagination);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, [filter, typeof window !== "undefined" ? window.location.search : ""]);

  return <main>
    <nav className="nav solid">
      <Link className="brand" href="/">ROSE <span>SAFARIS AFRICA</span></Link>
      <Link className="text-link dark-link" href="/admin">← Dashboard</Link>
    </nav>
    <section className="admin-content">
      <p className="eyebrow dark">OPERATIONS · GOVERNANCE</p>
      <h1>Audit trail</h1>
      <p className="admin-intro">Review operational, financial and customer-impacting actions recorded by the platform.</p>
      <div className="booking-filter">
        {["", "Booking", "Payment", "CancellationRequest", "Refund", "SupplierCost", "BookingAssignment", "INBOX_EMAIL"].map(value =>
          <button key={value || "all"} type="button" className={filter === value ? "filter-button active" : "filter-button"} onClick={() => setFilter(value)}>
            {value || "ALL"}
          </button>
        )}
      </div>
      <AdminListControls total={pagination.total} page={pagination.page} pageSize={pagination.pageSize} range={pagination.range} sort={pagination.sort} sortOptions={[{value:"newest",label:"Newest first"},{value:"oldest",label:"Oldest first"},{value:"status",label:"Action"}]} />
      <div className="admin-list">
        {loading ? <p>Loading audit activity…</p> : events.length === 0 ? <div className="empty-state"><h2>No audit events</h2><p>Recorded platform activity will appear here.</p></div> :
          events.map(event => <article className="admin-list-item" key={event.id}>
            <div>
              <strong>{event.action}</strong>
              <p>{event.entityType} · {event.entityId}</p>
              <p>{date(event.createdAt)}{event.actorUserId ? " · actor " + event.actorUserId : " · system action"}</p>
            </div>
            <div>
              <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", margin: 0, fontSize: "0.8rem" }}>{event.metadata ? JSON.stringify(event.metadata, null, 2) : "—"}</pre>
            </div>
          </article>)
        }
      </div>
    </section>
  </main>;
}
