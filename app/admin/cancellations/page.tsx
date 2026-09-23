"use client";
import Link from "next/link";
import { useEffect, useState } from "react";

type Item={id:string;status:string;reason?:string|null;policyVersion:string;requestedAt:string;approvedRefundMinor?:number|null;assessedChargeMinor?:number|null;reviewNotes?:string|null;booking:{id:string;reference:string;status:string;totalMinor:number;balanceMinor:number;currency:string;customer:{name:string;email:string}}};
export default function Cancellations(){
 const [items,setItems]=useState<Item[]>([]); const [message,setMessage]=useState("");
 const money=(n:number,c:string)=>new Intl.NumberFormat("en-US",{style:"currency",currency:c}).format(n/100);
 const load=()=>fetch("/api/cancellations",{cache:"no-store"}).then(r=>r.json()).then(d=>setItems(d.cancellations??[]));
 useEffect(()=>{void load()},[]);
 async function update(item:Item,status:string){
  const refund=status==="APPROVED"?window.prompt("Approved refund amount in minor currency units (e.g. 50000 = 500.00):",item.approvedRefundMinor==null?"":String(item.approvedRefundMinor)):null;
  const charge=status==="APPROVED"?window.prompt("Assessed cancellation charge in minor currency units:",item.assessedChargeMinor==null?"":String(item.assessedChargeMinor)):null;
  if(status==="APPROVED"&&(!refund||!charge||!/^\\d+$/.test(refund)||!/^\\d+$/.test(charge))) return setMessage("Approval requires valid non-negative refund and charge amounts.");
  const refundReference=status==="REFUNDED"?window.prompt("Enter the bank/gateway refund reference used to process the refund:"):null;
  if(status==="REFUNDED"&&!refundReference?.trim()) return setMessage("A refund reference is required before recording a processed refund.");
  const r=await fetch("/api/cancellations",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:item.id,status,approvedRefundMinor:refund===""?null:refund==null?item.approvedRefundMinor:Number(refund),assessedChargeMinor:charge===""?null:charge==null?item.assessedChargeMinor:Number(charge),refundReference:refundReference?.trim()||undefined})});
  const d=await r.json(); setMessage(r.ok?"Cancellation request updated.":(d.error??"Unable to update request.")); if(r.ok) await load();
 }
 return <main><nav className="nav solid"><Link className="brand" href="/">ROSE <span>SAFARIS AFRICA</span></Link><Link className="text-link dark-link" href="/admin">← Dashboard</Link></nav><section className="admin-content"><p className="eyebrow dark">CUSTOMER CARE</p><h1>Cancellations</h1><p className="admin-intro">Review requests against the current cancellation policy before approving or declining them. Approval cancels the booking; it does not itself execute a gateway refund.</p>{message&&<p className="form-message">{message}</p>}<div className="admin-list">{items.length===0?<p>No cancellation requests.</p>:items.map(i=><article className="admin-list-item" key={i.id}><div><strong>{i.booking.reference} · {i.status}</strong><p>{i.booking.customer.name} · {i.booking.customer.email}</p><p>Requested {new Date(i.requestedAt).toLocaleString()} · Policy {i.policyVersion}</p>{i.reason&&<p>Reason: {i.reason}</p>}{i.reviewNotes&&<p>Notes: {i.reviewNotes}</p>}</div><div><p>Total {money(i.booking.totalMinor,i.booking.currency)}</p><p>Balance {money(i.booking.balanceMinor,i.booking.currency)}</p>{i.approvedRefundMinor!=null&&<p>Refund {money(i.approvedRefundMinor,i.booking.currency)}</p>}</div><div className="admin-actions">{i.status==="REQUESTED"&&<button className="admin-button" onClick={()=>update(i,"UNDER_REVIEW")}>Start review</button>}{(i.status==="REQUESTED"||i.status==="UNDER_REVIEW")&&<><button className="admin-button" onClick={()=>update(i,"APPROVED")}>Approve & cancel</button><button className="text-button" onClick={()=>update(i,"DECLINED")}>Decline</button></>}{i.status==="APPROVED"&&<button className="admin-button" onClick={()=>update(i,"REFUNDED")}>Mark refund processed</button>}</div></article>)}</div></section></main>
}