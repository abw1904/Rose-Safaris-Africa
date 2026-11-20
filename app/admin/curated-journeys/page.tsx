"use client";
import { FormEvent, useEffect, useState } from "react";

type Journey={packageCode:string;title:string;priceMinor:number;category:string;summary:string;route:string;inclusions:string[];exclusions:string[];active:boolean};
type Draft={title:string;price:string;category:string;summary:string;route:string;inclusions:string;exclusions:string};
const blank:Draft={title:"",price:"",category:"",summary:"",route:"",inclusions:"",exclusions:""};
function toDraft(x:Journey):Draft{return {title:x.title,price:(x.priceMinor/100).toFixed(2),category:x.category,summary:x.summary,route:x.route,inclusions:x.inclusions.join("\n"),exclusions:x.exclusions.join("\n")};}

export default function CuratedJourneysAdmin(){
 const [items,setItems]=useState<Journey[]>([]);
 const [draft,setDraft]=useState<Draft>(blank);
 const [editing,setEditing]=useState<string|null>(null);
 const [message,setMessage]=useState("");
 const [busy,setBusy]=useState(false);
 async function load(){const r=await fetch("/api/admin/curated-journeys");const d=await r.json();if(r.ok)setItems(d.journeys??[]);else setMessage(d.error??"Unable to load curated journeys.");}
 useEffect(()=>{load()},[]);
 function field<K extends keyof Draft>(key:K,value:Draft[K]){setDraft(current=>({...current,[key]:value}));}
 function startEdit(x:Journey){setEditing(x.packageCode);setDraft(toDraft(x));setMessage("");}
 function cancel(){setEditing(null);setDraft(blank);}
 async function save(e:FormEvent){e.preventDefault();setBusy(true);setMessage("");const payload={...draft,price:Number(draft.price),inclusions:draft.inclusions,exclusions:draft.exclusions};try{const r=await fetch("/api/admin/curated-journeys",{method:editing?"PATCH":"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(editing?{...payload,packageCode:editing}:payload)});const d=await r.json();if(!r.ok){setMessage(d.error??"Unable to save curated journey.");return;}setMessage(editing?"Curated journey updated.":"Curated journey created.");cancel();await load();}catch{setMessage("Unable to save curated journey.");}finally{setBusy(false);}}
 async function toggle(x:Journey){const r=await fetch("/api/admin/curated-journeys",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({packageCode:x.packageCode,active:!x.active})});const d=await r.json();if(!r.ok){setMessage(d.error??"Unable to update visibility.");return;}await load();}
 async function remove(x:Journey){if(!window.confirm("Permanently delete this curated journey and all of its departure dates? Existing customer enquiries will retain their recorded journey and price."))return;const r=await fetch("/api/admin/curated-journeys",{method:"DELETE",headers:{"Content-Type":"application/json"},body:JSON.stringify({packageCode:x.packageCode})});const d=await r.json();if(!r.ok){setMessage(d.error??"Unable to delete curated journey.");return;}if(editing===x.packageCode)cancel();setMessage("Curated journey and its departure dates deleted.");await load();}
 return <main><section className="admin-content"><p className="eyebrow dark">PUBLIC WEBSITE CONTROL</p><h1>Curated Journeys</h1><p className="admin-intro">Manage the optional curated offers shown above the standard Design Your Journey form. You can publish up to two offers, edit every displayed detail and price, or remove an offer so visitors see only the standard journey planner. Departure dates are managed separately under Curated Departures.</p>
 <div className="supplier-grid">{items.map(x=><article className="supplier-card" key={x.packageCode}><span>{x.category} · {x.active?"PUBLISHED":"HIDDEN"}</span><h2>{x.title}</h2><p>{x.summary}</p><strong>$${(x.priceMinor/100).toLocaleString("en-US")} per person</strong><div className="form-row"><button className="admin-button" type="button" onClick={()=>startEdit(x)}>Edit offer</button><button className="admin-button" type="button" onClick={()=>toggle(x)}>{x.active?"Hide from website":"Publish"}</button><button className="admin-button" type="button" onClick={()=>remove(x)}>Delete offer</button></div></article>)}</div>
 {items.length===0&&<div className="empty-state"><h2>No curated offers published</h2><p>The public journey page will show the standard Design Your Journey form only.</p></div>}
 <form className="admin-form" onSubmit={save}><h2>{editing?"Edit curated offer":"Add curated offer"}</h2><p className="fine">Maximum of two offers. Hiding an offer keeps its settings; deleting it also removes its departure dates.</p>
 <div className="form-row"><label>Offer title<input value={draft.title} onChange={e=>field("title",e.target.value)} maxLength={120} required/></label><label>Price per person (USD)<input type="number" min="1" max="1000000" step="0.01" value={draft.price} onChange={e=>field("price",e.target.value)} required/></label></div>
 <div className="form-row"><label>Category / label<input value={draft.category} onChange={e=>field("category",e.target.value)} placeholder="01 · OVERLAND" maxLength={80} required/></label><label>Route<input value={draft.route} onChange={e=>field("route",e.target.value)} placeholder="Maasai Mara → Amboseli" maxLength={300} required/></label></div>
 <label>Short description<textarea rows={3} value={draft.summary} onChange={e=>field("summary",e.target.value)} maxLength={500} required/></label>
 <div className="form-row"><label>What's included (one item per line)<textarea rows={7} value={draft.inclusions} onChange={e=>field("inclusions",e.target.value)}/></label><label>What's excluded (one item per line)<textarea rows={7} value={draft.exclusions} onChange={e=>field("exclusions",e.target.value)}/></label></div>
 <div className="form-row"><button className="admin-button" disabled={busy}>{busy?"Saving…":editing?"Save offer changes":"Create curated offer"}</button>{editing&&<button className="admin-button" type="button" onClick={cancel}>Cancel editing</button>}</div>
 </form>{message&&<p className="form-message" role="status">{message}</p>}</section></main>;
}
