"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import AdminListControls from "@/components/admin-list-controls";

type Payment = {
  id: string;
  amountMinor: number;
  currency: string;
  method: string;
  provider: string;
  status: string;
  transactionId?: string | null;
  receivedAt?: string | null;
  createdAt: string;
  booking: {
    id: string;
    reference: string;
    status: string;
    customer: { name: string; email: string };
    refunds?: {
      id: string;
      amountMinor: number;
      currency: string;
      provider: string;
      reference: string;
      processedAt: string;
      notes?: string | null;
    }[];
  };
};

const money = (n:number,c:string) => new Intl.NumberFormat("en-US",{style:"currency",currency:c}).format(n/100);
const date = (v?:string|null) => v ? new Intl.DateTimeFormat("en-GB",{dateStyle:"medium",timeStyle:"short",timeZone:"Africa/Nairobi"}).format(new Date(v)) : "—";

export default function Payments(){
  const [payments,setPayments]=useState<Payment[]>([]);
  const [filter,setFilter]=useState("ALL");
  const [loading,setLoading]=useState(true);
  const [pagination,setPagination]=useState({total:0,page:1,pageSize:25,range:"7d",sort:"newest"});

  async function load(){
    setLoading(true);
    try{
      const r=await fetch("/api/payments?"+window.location.search.replace(/^\?/,""),{cache:"no-store"});
      const d=await r.json();
      setPayments(d.payments??[]);
      setPagination(d.pagination ?? pagination);
    }finally{setLoading(false)}
  }

  useEffect(()=>{void load()},[typeof window !== "undefined" ? window.location.search : ""]);

  const filtered=useMemo(()=>filter==="ALL"?payments:payments.filter(p=>p.status===filter),[payments,filter]);
  const pending=payments.filter(p=>p.status==="PENDING").length;
  const failed=payments.filter(p=>p.status==="FAILED").length;
  const paid=payments.filter(p=>p.status==="PAID").length;

  return <main>
    <nav className="nav solid">
      <Link className="brand" href="/">ROSE <span>SAFARIS AFRICA</span></Link>
      <Link className="text-link dark-link" href="/admin">← Dashboard</Link>
    </nav>
    <section className="admin-content">
      <p className="eyebrow dark">OPERATIONS · FINANCE</p>
      <h1>Payments</h1>
      <p className="admin-intro">Monitor customer payments, settlement exceptions and gateway reconciliation.</p>

      <div className="admin-metrics large">
        <span><small>PAID</small>{paid}</span>
        <span><small>PENDING</small>{pending}</span>
        <span><small>FAILED</small>{failed}</span>
      </div>

      <div className="admin-list">
        <div className="admin-card-title-row">
          <h2>Payment activity</h2>
          <AdminListControls total={pagination.total} page={pagination.page} pageSize={pagination.pageSize} range={pagination.range} sort={pagination.sort} sortOptions={[{value:"newest",label:"Newest first"},{value:"oldest",label:"Oldest first"},{value:"amount_desc",label:"Amount high to low"},{value:"amount_asc",label:"Amount low to high"},{value:"status",label:"Status"}]} />
          <div className="booking-filter">
            {["ALL","PENDING","PAID","FAILED","REFUNDED","PARTIALLY_REFUNDED"].map(value=>
              <button key={value} type="button" className={filter===value?"filter-button active":"filter-button"} onClick={()=>setFilter(value)}>{value.replaceAll("_"," ")}</button>
            )}
          </div>
        </div>

        {loading ? <p>Loading payment activity…</p> : filtered.length===0 ? <div className="empty-state"><span>06</span><h2>No matching payments</h2><p>Payment activity will appear here as customers pay or staff record transactions.</p></div> :
          filtered.map(p=><article className="admin-table-row payment-admin-row" key={p.id}>
            <div>
              <strong>{p.booking.reference}</strong>
              <p>{p.booking.customer.name} · {p.booking.customer.email}</p>
              <p>{p.provider} · {p.method} · {p.transactionId||"No transaction reference"}</p>
            </div>
            <div className="admin-metrics">
              <span><small>AMOUNT</small>{money(p.amountMinor,p.currency)}</span>
              <span><small>STATUS</small><b className={"status-pill status-"+p.status.toLowerCase()}>{p.status.replaceAll("_"," ")}</b></span>
              <span><small>{p.status==="PAID"?"RECEIVED":"CREATED"}</small>{date(p.status==="PAID"?p.receivedAt:p.createdAt)}</span>
            </div>
            {p.booking.refunds?.map(r=><p key={r.id}><strong>REFUND</strong> · {money(r.amountMinor,r.currency)} · {r.reference} · {date(r.processedAt)}</p>)}
            <Link className="text-button" href={"/admin/bookings/"+p.booking.id}>Booking →</Link>
          </article>)
        }
      </div>
    </section>
  </main>;
}
