"use client";
import Link from "next/link";
import { useEffect, useState } from "react";

type Enquiry={id:string;status:string;createdAt:string;startDate?:string;endDate?:string;guests?:number;destinations:string[];interests:string[];notes?:string;customer:{name:string;email:string}};
const fmt=(v?:string)=>v?new Intl.DateTimeFormat("en-GB",{dateStyle:"medium"}).format(new Date(v)):"—";

export default function Enquiries(){
 const [items,setItems]=useState<Enquiry[]>([]);
 useEffect(()=>{fetch("/api/enquiries").then(r=>r.json()).then(d=>setItems(d.enquiries??[]))},[]);
 return <main><nav className="nav solid"><Link className="brand" href="/">ROSE <span>SAFARIS AFRICA</span></Link><Link className="text-link dark-link" href="/admin">← Dashboard</Link></nav><section className="admin-content"><p className="eyebrow dark">OPERATIONS</p><h1>Journey enquiries</h1><p className="admin-intro">Review new customer requests before preparing a tailored quote.</p><div className="admin-list">{items.length===0?<div className="empty-state"><span>01</span><h2>No enquiries yet</h2><p>Customer requests submitted through Design Your Journey will appear here.</p></div>:items.map(e=><article className="admin-list-item" key={e.id}><div><strong>{e.customer.name}</strong><p>{e.customer.email} · {e.status}</p><p>{fmt(e.startDate)} → {fmt(e.endDate)} · {e.guests??"—"} guests</p><p>{e.destinations.join(" · ")||"Custom journey"}{e.interests.length?" · "+e.interests.join(", "):""}</p>{e.notes&&<p>{e.notes}</p>}</div><Link className="text-button" href={"/admin/quotes?enquiry="+e.id}>Create quote →</Link></article>)}</div></section></main>;
}
