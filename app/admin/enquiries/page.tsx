"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import AdminListControls from "@/components/admin-list-controls";

type Quote = { id:string; status:string; booking?:{id:string;reference:string}|null };
type Enquiry={id:string;status:string;createdAt:string;phone?:string|null;startDate?:string;endDate?:string;guests?:number;destinations:string[];interests:string[];notes?:string;journeyType?:string;packageCode?:string|null;packageName?:string|null;packagePriceMinor?:number|null;packagePriceShown?:boolean|null;customer:{name:string;email:string};quotes:Quote[]};
const fmt=(v?:string)=>v?new Intl.DateTimeFormat("en-GB",{dateStyle:"medium",timeZone:"Africa/Nairobi"}).format(new Date(v)):"—";
const latestCustomerUpdate=(notes?:string)=>{if(!notes)return "";const parts=notes.split(/\n\nCustomer update · /);return parts.length>1?parts[parts.length-1].trim():"";};

function workflow(e: Enquiry) {
  const quote = e.quotes[0];
  if (quote?.booking) return { label:"CONVERTED", detail:"Booking created", href:"/admin/bookings", action:"View booking →", tone:"complete" };
  if (quote?.status === "ACCEPTED") return { label:"ACCEPTED", detail:"Ready to convert into a booking", href:"/admin/bookings?quote="+quote.id, action:"Create booking →", tone:"attention" };
  if (quote?.status === "SENT") return { label:"AWAITING CUSTOMER", detail:"Quote sent; waiting for customer response", href:"/admin/quotes", action:"View quote →", tone:"waiting" };
  if (quote?.status === "DRAFT") return { label:"QUOTE IN PROGRESS", detail:"Draft quote needs review before sending", href:"/admin/quotes?enquiry="+e.id, action:"Edit quote →", tone:"attention" };
  if (e.packagePriceShown === false) return { label:"DISCUSSION REQUIRED", detail:"Speak with the customer about expectations and budget before preparing a quotation", href:"/admin/quotes?enquiry="+e.id, action:"Prepare quote after discussion →", tone:"attention" };
  return { label:e.status === "REVIEWING" ? "REVIEW" : "NEW", detail:"No active quote yet", href:"/admin/quotes?enquiry="+e.id, action:"Prepare quote →", tone:"attention" };
}

export default function Enquiries(){
 const [items,setItems]=useState<Enquiry[]>([]);
 const [filter,setFilter]=useState("ALL");
 const [pagination,setPagination]=useState({total:0,page:1,pageSize:25,range:"7d",sort:"newest"});
 useEffect(()=>{fetch("/api/enquiries?"+window.location.search.replace(/^\?/,"")).then(r=>r.json()).then(d=>{setItems(d.enquiries??[]);setPagination(d.pagination??pagination);})},[typeof window !== "undefined" ? window.location.search : ""]);
 const visible=useMemo(()=>filter==="ALL"?items:items.filter(e=>workflow(e).tone===filter),[items,filter]);
 const counts=useMemo(()=>({ALL:items.length,attention:items.filter(e=>workflow(e).tone==="attention").length,waiting:items.filter(e=>workflow(e).tone==="waiting").length,complete:items.filter(e=>workflow(e).tone==="complete").length}),[items]);
 return <main>
  <section className="admin-content"><div className="admin-detail-toolbar"><div><Link className="admin-back-link" href="/admin">← Dashboard</Link><span className="admin-detail-context">COMMERCIAL PIPELINE</span></div><div className="admin-detail-actions"><Link className="admin-secondary-button" href="/admin/quotes">Quotes</Link><Link className="admin-secondary-button" href="/admin/bookings">Bookings</Link></div></div>
   <p className="eyebrow dark">OPERATIONS · PIPELINE</p><h1>Journey enquiries</h1>
   <p className="admin-intro">Follow each customer from first request through proposal, acceptance and booking. The current operational step is shown on every enquiry.</p>
   <div className="pipeline-summary">
    <button className={filter==="ALL"?"pipeline-filter active":"pipeline-filter"} onClick={()=>setFilter("ALL")}>All <span>{counts.ALL}</span></button>
    <button className={filter==="attention"?"pipeline-filter active":"pipeline-filter"} onClick={()=>setFilter("attention")}>Action required <span>{counts.attention}</span></button>
    <button className={filter==="waiting"?"pipeline-filter active":"pipeline-filter"} onClick={()=>setFilter("waiting")}>Awaiting customer <span>{counts.waiting}</span></button>
    <button className={filter==="complete"?"pipeline-filter active":"pipeline-filter"} onClick={()=>setFilter("complete")}>Converted <span>{counts.complete}</span></button>
   </div>
   <AdminListControls total={pagination.total} page={pagination.page} pageSize={pagination.pageSize} range={pagination.range} sort={pagination.sort} sortOptions={[{value:"newest",label:"Newest first"},{value:"oldest",label:"Oldest first"},{value:"status",label:"Status"},{value:"name",label:"Customer name"}]} />
   <div className="admin-list">
    {visible.length===0?<div className="empty-state"><span>01</span><h2>{items.length===0?"No enquiries yet":"No enquiries in this view"}</h2><p>{items.length===0?"Customer requests submitted through Design Your Journey will appear here.":"Choose another pipeline filter to see the remaining enquiries."}</p></div>:visible.map(e=>{
      const next=workflow(e);
      return <article className="admin-table-row enquiry-row" key={e.id}>
       <div className="enquiry-main">
        <div className="enquiry-heading"><strong>{e.customer.name}</strong><span className={"status-pill status-"+next.tone}>{next.label}</span></div>
        <p>{e.customer.email}</p>{e.phone&&<p>Phone: <a href={"tel:"+e.phone}>{e.phone}</a></p>}
        <p>{fmt(e.startDate)} → {fmt(e.endDate)} · {e.guests??"—"} guests</p>{e.packageName&&<p><strong>{e.packageName}</strong> · {e.packagePriceShown===false?"Public price not shown · discuss budget before quotation":`Internal reference ${((e.packagePriceMinor??0)/100).toLocaleString("en-US")} pp`} · Fixed departure</p>}
        <p>{e.destinations.join(" · ")||"Custom journey"}{e.interests.length?" · "+e.interests.join(", "):""}</p>
        {e.notes&&<p className="enquiry-note">{e.notes}</p>}{latestCustomerUpdate(e.notes)&&<div className="enquiry-customer-update"><small>CUSTOMER UPDATE</small><p>{latestCustomerUpdate(e.notes)}</p></div>}
       </div>
       <div className="enquiry-next"><small>NEXT ACTION</small><span>{next.detail}</span><Link className="admin-action-link" href={next.href}>{next.action}</Link></div>
      </article>;
    })}
   </div>
  </section>
 </main>;
}
