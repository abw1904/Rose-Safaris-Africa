"use client";

import SiteNav from "@/components/site-nav";
import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { authClient } from "@/lib/auth-client";

type Booking={id:string;reference:string;currency:string;totalMinor:number;depositMinor:number;balanceMinor:number;status:string;travelStart?:string;travelEnd?:string;cancellationRequests?:{id:string;status:string;reason?:string|null;policyVersion:string;requestedAt:string;reviewedAt?:string|null;approvedRefundMinor?:number|null;assessedChargeMinor?:number|null;reviewNotes?:string|null}[];customer:{name:string;email:string};payments:{amountMinor:number;currency:string;status:string;receivedAt?:string;transactionId?:string|null;provider?:string}[];refunds?:{id:string;amountMinor:number;currency:string;provider:string;reference:string;processedAt:string;notes?:string|null}[];itinerary?:{title?:string;notes?:string;days:{dayNumber:number;date?:string;title?:string;description?:string;location?:string}[]}};
type Quote={id:string;currency:string;totalMinor:number;depositMinor:number;balanceMinor:number;depositPercent?:number;status:string;expiresAt?:string;notes?:string;createdAt:string;enquiry:{startDate?:string;endDate?:string;guests?:number;destinations:string[];travelStyle?:string};booking?:{id:string;reference:string;status:string}|null};
type Enquiry={id:string;status:string;createdAt:string;startDate?:string;endDate?:string;guests?:number;destinations:string[];interests:string[];notes?:string;quotes:Quote[]};
const interests=["Wildlife","Beaches","Culture","Food","Adventure","Photography","Relaxation"];
const destinations=["Nairobi","Maasai Mara","Amboseli","Samburu","Diani","Mombasa","Naivasha","Mount Kenya"];
const destinationExtras=["Nightlife & Party","I’m not sure — help me choose","Other destination"];
const money=(n:number,c:string)=>new Intl.NumberFormat("en-US",{style:"currency",currency:c}).format(n/100);
const date=(v?:string)=>v?new Intl.DateTimeFormat("en-GB",{dateStyle:"medium",timeZone:"Africa/Nairobi"}).format(new Date(v)):"—";
const statusTone=(status?:string)=>{
 const value=(status??"").toUpperCase();
 if(["CONFIRMED","COMPLETED","PAID","ACCEPTED","CONVERTED"].includes(value)) return "status-success";
 if(["CANCELLED","FAILED","DECLINED"].includes(value)) return "status-cancelled";
 if(["IN_PROGRESS","PROCESSING"].includes(value)) return "status-blue";
 if(["SENT","PENDING","REVIEWING","DRAFT","NEW","AWAITING_PAYMENT"].includes(value)) return "status-attention";
 return "status-neutral";
};
const statusLabel=(status?:string)=>status?(status.replace(/_/g," ").toLowerCase().replace(/(^|\s)\S/g,char=>char.toUpperCase())):"PLANNING";
type PortalTab="overview"|"journey"|"bookings"|"payments"|"itinerary"|"cancellation";

export default function Account(){
 const {data:session,isPending}=authClient.useSession();
 const [email,setEmail]=useState(""),[password,setPassword]=useState(""),[name,setName]=useState(""),[mode,setMode]=useState<"sign-in"|"sign-up"|"forgot-password">("sign-in");
 const [bookings,setBookings]=useState<Booking[]>([]),[selectedBookingId,setSelectedBookingId]=useState(""),[enquiries,setEnquiries]=useState<Enquiry[]>([]),[quotes,setQuotes]=useState<Quote[]>([]);
 const [error,setError]=useState(""),[loading,setLoading]=useState(false),[paymentMessage,setPaymentMessage]=useState(""),[cancellationReason,setCancellationReason]=useState(""),[cancellationMessage,setCancellationMessage]=useState(""),[verificationEmail,setVerificationEmail]=useState(""),[resending,setResending]=useState(false),[verifyingReference,setVerifyingReference]=useState<string | null>(null);
 const [detailsOpen,setDetailsOpen]=useState(false),[detailsDraft,setDetailsDraft]=useState(""),[detailsSaving,setDetailsSaving]=useState(false),[detailsMessage,setDetailsMessage]=useState("");
 const [showPlanner,setShowPlanner]=useState(false),[selected,setSelected]=useState<string[]>([]),[plannerStatus,setPlannerStatus]=useState(""),[termsAccepted,setTermsAccepted]=useState(false),[activeTab,setActiveTab]=useState<PortalTab>("overview");
 const [plannerName,setPlannerName]=useState(""),[plannerEmail,setPlannerEmail]=useState(""),[plannerStart,setPlannerStart]=useState(""),[plannerEnd,setPlannerEnd]=useState(""),[plannerGuests,setPlannerGuests]=useState("2"),[plannerStyle,setPlannerStyle]=useState("COMFORT"),[plannerNotes,setPlannerNotes]=useState(""),[otherDestination,setOtherDestination]=useState("");

 async function load(){
  const r=await fetch("/api/customer/booking",{cache:"no-store"});
  const d=await r.json();
  if(!r.ok){setError(d.error??"Unable to load your journey.");return}
  const nextBookings=(d.bookings??[]) as Booking[];
  const pendingReferences=[...new Set(nextBookings.flatMap(b=>b.payments
    .filter(p=>(p.status==="PENDING"||p.status==="FAILED")&&p.provider==="PAYSTACK"&&p.transactionId)
    .map(p=>p.transactionId as string)))];
  if(pendingReferences.length){
   await Promise.allSettled(pendingReferences.map(async reference=>{
    try{await fetch("/api/customer/payment-status?reference="+encodeURIComponent(reference),{cache:"no-store"});}catch{}
   }));
   const refreshed=await fetch("/api/customer/booking",{cache:"no-store"});
   if(refreshed.ok){
    const refreshedData=await refreshed.json();
    nextBookings.splice(0,nextBookings.length,...((refreshedData.bookings??[]) as Booking[]));
   }
  }
  setBookings(nextBookings);
  setSelectedBookingId(current=>current&&nextBookings.some(b=>b.id===current)?current:(nextBookings[0]?.id??""));
  setEnquiries(d.enquiries??[]);setQuotes(d.quotes??[]);
 }
 useEffect(()=>{if(!session)return;if(session.user.role==="admin"){window.location.replace("/admin");return}setPlannerName(session.user.name);setPlannerEmail(session.user.email);void load()},[session]);
 useEffect(()=>{
  const allowed:PortalTab[]=["overview","journey","bookings","payments","itinerary","cancellation"];
  const sync=()=>{const raw=window.location.hash.replace("#","") as PortalTab; if(allowed.includes(raw)) setActiveTab(raw); else setActiveTab("overview");};
  sync();
  window.addEventListener("hashchange",sync);
  window.addEventListener("popstate",sync);
  return()=>{window.removeEventListener("hashchange",sync);window.removeEventListener("popstate",sync)};
 },[]);
 function goTab(tab:PortalTab){
  setActiveTab(tab);
  window.history.pushState(null,"","#"+tab);
  window.scrollTo({top:0,behavior:"smooth"});
 }
 useEffect(()=>{
  if(!session)return;
  const referenceParam=new URLSearchParams(window.location.search).get("reference");
  if(!referenceParam)return;
  const reference=referenceParam;
  let cancelled=false;
  async function check(){
   for(let attempt=0;attempt<6&&!cancelled;attempt++){
    try{
     const r=await fetch("/api/customer/payment-status?reference="+encodeURIComponent(reference),{cache:"no-store"});const d=await r.json();
     if(r.ok&&d.payment?.status==="PAID"){setPaymentMessage("Payment received. Your booking balance has been updated.");await load();window.history.replaceState({},"","/account");return}
     if(r.ok&&d.payment?.status==="FAILED"){setPaymentMessage("The payment was not completed. Your booking remains unchanged.");window.history.replaceState({},"","/account");return}
    }catch{}
    await new Promise(resolve=>setTimeout(resolve,1500));
   }
   if(!cancelled){setPaymentMessage("Payment is being confirmed. Refresh this page shortly if the balance has not updated.");window.history.replaceState({},"","/account")}
  }
  void check();return()=>{cancelled=true};
 },[session]);

 async function verifyPayment(reference:string){
  if(verifyingReference)return;
  setVerifyingReference(reference);setError("");setPaymentMessage("");
  try{
   const r=await fetch("/api/customer/payment-status?reference="+encodeURIComponent(reference),{cache:"no-store"});
   const d=await r.json().catch(()=>null);
   if(!r.ok)throw new Error(d?.error??"We could not verify this payment right now. Please try again.");
   if(d?.payment?.status==="PAID"){
    setPaymentMessage("Payment received. Your booking balance has been updated.");
    await load();
    return;
   }
   if(d?.payment?.status==="FAILED"){
    setPaymentMessage("Paystack reports that this payment was not completed. Your booking remains unchanged.");
    await load();
    return;
   }
   setPaymentMessage("The payment is still awaiting confirmation. We checked Paystack just now; please try again shortly.");
  }catch(e){
   setError(e instanceof Error?e.message:"We could not verify this payment right now.");
  }finally{
   setVerifyingReference(null);
  }
 }
 async function requestCancellation(){
  if(!booking)return;
  if(!window.confirm("Submit a cancellation request for "+booking.reference+"? The booking will not be cancelled until our team reviews the request."))return;
  setLoading(true);setError("");setCancellationMessage("");
  try{const r=await fetch("/api/customer/cancellations",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({bookingId:booking.id,reason:cancellationReason})});const d=await r.json();if(!r.ok)throw new Error(d.error??"Unable to submit cancellation request.");setCancellationMessage("Cancellation request received. Our team will review the applicable policy and update you here.");setCancellationReason("");await load()}catch(e){setError(e instanceof Error?e.message:"Unable to submit cancellation request.")}finally{setLoading(false)}
 }
 async function pay(amountMinor:number){
  setLoading(true);setError("");
  try{
   const r=await fetch("/api/payments/checkout",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({bookingId:booking?.id,amountMinor})});
   const raw=await r.text();
   let d:any=null;
   try{d=raw?JSON.parse(raw):null}catch{}
   if(!r.ok){
    if(d?.error)throw new Error(d.error);
    if(r.status===502)throw new Error("The payment gateway could not be reached. Please try again shortly.");
    throw new Error("Unable to start payment. Please try again.");
   }
   if(!d?.authorizationUrl)throw new Error("Payment link unavailable. Please try again.");
   window.location.href=d.authorizationUrl;
  }catch(e){setError(e instanceof Error?e.message:"Unable to start payment.");setLoading(false)}
 }
 async function acceptQuote(id:string){
  if(!termsAccepted){setError("Please agree to the Terms & Conditions and Cancellation & Refund Policy before continuing.");return}
  setLoading(true);setError("");
  try{const r=await fetch(`/api/customer/quotes/${id}/accept`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({termsAccepted})});const d=await r.json();if(!r.ok)throw new Error(d.error??"Unable to confirm booking.");setPaymentMessage(`Booking ${d.booking.reference} is ready. You can now secure it with the requested payment.`);await load()}catch(e){setError(e instanceof Error?e.message:"Unable to confirm booking.");}finally{setLoading(false)}
 }
 async function submitPlanner(e:FormEvent){
  e.preventDefault();setPlannerStatus("Submitting your journey…");setError("");
  try{
   const r=await fetch("/api/journey",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name:plannerName,email:plannerEmail,startDate:plannerStart,endDate:plannerEnd,guests:Number(plannerGuests),travelStyle:plannerStyle,interests:selected.filter(x=>interests.includes(x)),destinations:[...selected.filter(x=>destinations.includes(x)||destinationExtras.includes(x)),...(selected.includes("Other destination")&&otherDestination.trim()?[`Other destination: ${otherDestination.trim().slice(0,300)}`]:[])],notes:plannerNotes})});
   const d=await r.json();if(!r.ok)throw new Error(d.error??"Unable to submit your journey.");
   setPlannerStatus("Journey request received. Your Rose team will review it and prepare the next step.");setPlannerNotes("");setSelected([]);setOtherDestination("");await load();
  }catch(e){setPlannerStatus("");setError(e instanceof Error?e.message:"Unable to submit your journey.")}
 }
 async function addEnquiryDetails(e:FormEvent){
  e.preventDefault();
  if(!latestEnquiry||!detailsDraft.trim())return;
  setDetailsSaving(true);setDetailsMessage("");setError("");
  try{
   const r=await fetch(`/api/customer/enquiries/${encodeURIComponent(latestEnquiry.id)}`,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({details:detailsDraft})});
   const d=await r.json();
   if(!r.ok)throw new Error(d.error??"Unable to add your journey details.");
   setDetailsDraft("");setDetailsOpen(false);setDetailsMessage("Your enquiry has been updated. The Rose team can now see your additional details.");await load();
  }catch(e){setDetailsMessage("");setError(e instanceof Error?e.message:"Unable to update your enquiry.");}
  finally{setDetailsSaving(false)}
 }
 async function resendVerification(){
  if(!verificationEmail)return;setResending(true);setError("");
  const r=await authClient.sendVerificationEmail({email:verificationEmail,callbackURL:`${window.location.origin}/verify-email`});
  setResending(false);if(r.error)setError(r.error.message||"We couldn't resend the verification email. Please try again shortly.");
 }
 async function submit(e:FormEvent){
  e.preventDefault();setLoading(true);setError("");
  const r=mode==="sign-in"?await authClient.signIn.email({email,password}):await authClient.signUp.email({email,password,name,callbackURL:`${window.location.origin}/verify-email`});
  setLoading(false);
  if(r.error){if(mode==="sign-in"&&r.error.status===403){setVerificationEmail(email);return}setError(r.error.message||"Unable to continue.");return}
  if(mode==="sign-up"){setVerificationEmail(email);return}
  window.location.reload();
 }
 if(isPending)return <main><section className="admin-content customer-portal"><p className="eyebrow dark">YOUR JOURNEY</p><h1>Loading…</h1></section></main>;
 if(!session)return <main><nav className="nav solid"><Link className="brand" href="/">ROSE <span>SAFARIS AFRICA</span></Link><Link className="text-link dark-link" href="/experiences">Experiences</Link></nav><section className="admin-content customer-portal"><p className="eyebrow dark">{mode==="sign-in"?"MY JOURNEY":"YOUR JOURNEY"}</p><h1>{mode==="sign-in"?"Log in to my journey":mode==="sign-up"?"Create your Rose account":"Reset your password"}</h1><p className="admin-intro">{mode==="sign-in"?"Sign in to manage your journey, quotes, booking and payments.":mode==="sign-up"?"Create your private Rose Safaris Africa journey portal.":"Enter your email and we will send a secure password reset link."}</p>{verificationEmail?<div className="admin-list"><h2>Check your email</h2><p>We've sent a verification link to <strong>{verificationEmail}</strong>.</p><p>Please verify your email before signing in. The link is valid for one hour.</p><button type="button" className="admin-button" disabled={resending} onClick={resendVerification}>{resending?"Sending…":"Resend verification email"}</button><p className="form-message">If you don't see it shortly, check your spam or junk folder.</p><button type="button" className="text-button" onClick={()=>{setVerificationEmail("");setMode("sign-in")}}>Return to sign in</button>{error&&<p className="form-message">{error}</p>}</div>:mode==="forgot-password"?<form className="admin-form" onSubmit={async e=>{e.preventDefault();setLoading(true);setError("");const r=await authClient.requestPasswordReset({email,redirectTo:`${window.location.origin}/reset-password`});setLoading(false);if(r.error){setError(r.error.message||"Unable to send reset instructions.");return}setVerificationEmail(email)}}><label>Email<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required autoComplete="email"/></label><button className="admin-button" disabled={loading}>{loading?"Sending…":"Send reset link →"}</button>{error&&<p className="form-message">{error}</p>}</form>:<><form className="admin-form" onSubmit={submit}>{mode==="sign-up"&&<label>Name<input value={name} onChange={e=>setName(e.target.value)} required autoComplete="name"/></label>}<label>Email<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required autoComplete="email"/></label><label>Password<input type="password" minLength={12} value={password} onChange={e=>setPassword(e.target.value)} required autoComplete={mode==="sign-in"?"current-password":"new-password"}/></label><button className="admin-button" disabled={loading}>{loading?"Please wait…":mode==="sign-in"?"Sign in →":"Create account →"}</button>{error&&<p className="form-message">{error}</p>}</form>{mode==="sign-in"&&<button className="text-button" onClick={()=>setMode("forgot-password")}>Forgot your password?</button>}<button className="text-button" onClick={()=>setMode(mode==="sign-in"?"sign-up":"sign-in")}>{mode==="sign-in"?"Need an account? Create one":"Already have an account? Sign in"}</button></>}</section></main>;;

 const booking=bookings.find(b=>b.id===selectedBookingId)??bookings[0]??null;
 const openQuotes=quotes.filter(q=>q.status==="SENT");
 const paidTotal=booking?.payments.reduce((sum,p)=>sum+(p.status==="PAID"?p.amountMinor:0),0)??0;
 const amountDueNow=booking?(paidTotal===0?booking.depositMinor:booking.balanceMinor):0;
 const latestEnquiry=enquiries[0];
 const journeyStage=booking?.status==="CONFIRMED"?4:booking?3:openQuotes.length>0?2:latestEnquiry?1:0;
 return <main>
  <SiteNav variant="full" />
  <section className="customer-hero"><div><p className="eyebrow dark">PRIVATE JOURNEY PORTAL</p><h1>Welcome, <em>{session.user.name.split(" ")[0]}.</em></h1><p>Everything for your Rose Safaris Africa journey, in one place.</p></div><button className="button button-dark" onClick={()=>setShowPlanner(v=>!v)}>{showPlanner?"Close planner":"Plan a new journey →"}</button></section>
  <section className="customer-content">
   {paymentMessage&&<div className="notice-card"><strong>Journey update</strong><p>{paymentMessage}</p></div>}
   {error&&<div className="notice-card error-card"><strong>Something needs attention</strong><p>{error}</p></div>}
   {showPlanner&&<form className="customer-planner" onSubmit={submitPlanner}><div><p className="eyebrow dark">NEW JOURNEY</p><h2>Tell us how you want to travel.</h2><p>We will prepare a tailored itinerary and quote. No payment is taken at this stage.</p></div><div className="form-section"><label>When are you travelling?</label><div className="form-row"><input type="date" value={plannerStart} onChange={e=>setPlannerStart(e.target.value)} required/><input type="date" value={plannerEnd} onChange={e=>setPlannerEnd(e.target.value)} required/></div></div><div className="form-section"><label>Who is travelling?</label><div className="form-row"><input type="number" min="1" max="100" value={plannerGuests} onChange={e=>setPlannerGuests(e.target.value)} required/><select value={plannerStyle} onChange={e=>setPlannerStyle(e.target.value)}><option value="BUDGET">Budget</option><option value="COMFORT">Comfort</option><option value="LUXURY">Luxury</option><option value="ADVENTURE">Adventure</option><option value="CUSTOM">Custom</option></select></div></div><div className="form-section"><label>What do you want to experience?</label><div className="chips">{interests.map(x=><button type="button" className={selected.includes(x)?"chip active":"chip"} onClick={()=>setSelected(s=>s.includes(x)?s.filter(v=>v!==x):[...s,x])} key={x}>{x}</button>)}</div></div><div className="form-section"><label>Where would you like to go?</label><div className="chips">{[...destinations,...destinationExtras].map(x=><button type="button" className={selected.includes(x)?"chip active":"chip"} onClick={()=>setSelected(s=>s.includes(x)?s.filter(v=>v!==x):[...s,x])} key={x}>{x}</button>)}</div></div><div className="form-section">{selected.includes("Other destination")&&<div className="form-section"><label htmlFor="other-destination">Tell us where you would like to go</label><input id="other-destination" value={otherDestination} onChange={e=>setOtherDestination(e.target.value)} placeholder="Country, city, park, island or region" maxLength={300} required/></div>}<label htmlFor="journey-notes">Tell us about the journey you would like to have</label><textarea id="journey-notes" rows={5} value={plannerNotes} onChange={e=>setPlannerNotes(e.target.value)} placeholder="Tell us about the kind of journey you have in mind — the experiences, pace, occasion, people travelling, or anything else that matters to you..."/><div className="form-row"><input value={plannerName} onChange={e=>setPlannerName(e.target.value)} required placeholder="Your name"/><input type="email" value={plannerEmail} onChange={e=>setPlannerEmail(e.target.value)} required placeholder="Email address"/></div></div><button className="admin-button" disabled={loading}>{loading?"Submitting…":"Request my tailored itinerary →"}</button>{plannerStatus&&<p className="fine status">{plannerStatus}</p>}</form>}

   <nav className="portal-tabs" aria-label="Journey portal sections">
    {([
      ["overview","Overview",true,0],
      ["journey","Journey",true,openQuotes.length],
      ["bookings","Bookings",true,bookings.length],
      ["payments","Payments",true,booking&&booking.balanceMinor>0?1:0],
      ["itinerary","Itinerary",true,0],
      ["cancellation","Cancellation",true,0],
    ] as [PortalTab,string,boolean,number][]).map(([tab,label,,count])=>
      <a key={tab} href={"#"+tab} className={activeTab===tab?"active":""} aria-current={activeTab===tab?"page":undefined} onClick={e=>{e.preventDefault();goTab(tab)}}>{label}{count>0&&<span className="portal-tab-count">{count}</span>}</a>
    )}
   </nav>
   <div className="portal-grid">
    <div className="portal-main">
     {activeTab==="overview"&&<section className="portal-card" id="overview">
      <div className="portal-card-head"><div><p className="eyebrow dark">JOURNEY STATUS</p><h2>{booking?"Your booking":"Your journey"}</h2></div><span className={"status-pill "+statusTone(booking?.status||openQuotes[0]?.status||latestEnquiry?.status)}>{statusLabel(booking?.status||openQuotes[0]?.status||latestEnquiry?.status)}</span></div>
      <div className="journey-timeline">
       <div className={journeyStage===1?"timeline-step current":journeyStage>1?"timeline-step complete":"timeline-step"}><span>01</span><div><strong>Journey request</strong><p>{latestEnquiry?"Received "+date(latestEnquiry.createdAt):"Tell us where you want to go and when."}</p></div></div>
       <div className={journeyStage===2?"timeline-step current":journeyStage>2?"timeline-step complete":"timeline-step"}><span>02</span><div><strong>Tailored quote</strong><p>{openQuotes.length>0?"Ready to review":"Our team will prepare your itinerary and pricing."}</p></div></div>
       <div className={journeyStage===3?"timeline-step current":journeyStage>3?"timeline-step complete":"timeline-step"}><span>03</span><div><strong>Booking</strong><p>{booking?booking.reference:"Your booking is created when you accept a quote."}</p></div></div>
       <div className={journeyStage===4?"timeline-step current":journeyStage>4?"timeline-step complete":"timeline-step"}><span>04</span><div><strong>Journey secured</strong><p>{booking?.status==="CONFIRMED"?"Confirmed":"Secure your booking online when ready."}</p></div></div>
      </div>
      <div className="portal-next-step">
       <div><small>NEXT STEP</small><strong>{booking?.status==="CONFIRMED"?"Your journey is secured.":booking?.balanceMinor&&booking.balanceMinor>0?"Complete your outstanding payment.":booking?"Review your booking and payment details.":openQuotes.length>0?"Review your tailored quote.":"Your Rose team is shaping the next step."}</strong></div>
       {openQuotes.length>0&&<button type="button" className="admin-button" onClick={()=>goTab("journey")}>Review quote →</button>}
       {booking&&booking.balanceMinor>0&&<button type="button" className="admin-button" onClick={()=>goTab("payments")}>View payments →</button>}
      </div>
     </section>}

     {activeTab==="journey"&&<>
      {latestEnquiry&&<section className="portal-card journey-brief-card" id="journey-brief">
       <div className="portal-card-head"><div><p className="eyebrow dark">YOUR JOURNEY REQUEST</p><h2>Shape the journey with us.</h2></div><span className={"status-pill "+statusTone(latestEnquiry.status)}>{statusLabel(latestEnquiry.status)}</span></div>
       <p className="journey-brief-intro">Your original enquiry stays at the heart of your journey. Add anything you remembered, changed, or would like the Rose team to consider before we prepare the next step.</p>
       <div className="journey-brief-meta"><span><small>DESTINATION</small>{latestEnquiry.destinations.join(" · ")||"Tailored journey"}</span><span><small>TRAVEL DATES</small>{date(latestEnquiry.startDate)} — {date(latestEnquiry.endDate)}</span><span><small>TRAVELLERS</small>{latestEnquiry.guests??"Flexible"}</span></div>
       {latestEnquiry.notes&&<div className="journey-brief-notes"><small>YOUR BRIEF</small><p>{latestEnquiry.notes}</p></div>}
       {detailsMessage&&<p className="form-message journey-details-message">{detailsMessage}</p>}
       {!detailsOpen?<button type="button" className="text-button journey-details-trigger" onClick={()=>setDetailsOpen(true)}>Add more details to this enquiry →</button>:<form className="journey-details-form" onSubmit={addEnquiryDetails}>
        <label htmlFor="enquiry-details">What would you like the Rose team to know?</label>
        <textarea id="enquiry-details" rows={6} maxLength={5000} value={detailsDraft} onChange={e=>setDetailsDraft(e.target.value)} placeholder="Tell us about changes to dates, preferred hotels, celebrations, dietary needs, interests, pace, budget guidance, or anything else that will help us shape your journey." required />
        <div className="journey-details-actions"><span>{detailsDraft.length.toLocaleString()} / 5,000</span><div><button type="button" className="text-button" onClick={()=>{setDetailsOpen(false);setDetailsDraft("")}}>Cancel</button><button className="admin-button" disabled={detailsSaving}>{detailsSaving?"Updating…":"Update my enquiry →"}</button></div></div>
       </form>}
      </section>}
      {openQuotes.length>0&&<section className="portal-card quote-card" id="quotes">
       <p className="eyebrow dark">QUOTES TO REVIEW</p><h2>Your tailored proposal</h2>
       {openQuotes.map(q=><article className="quote-option" key={q.id}>
        <div className="quote-status-line"><span className={"status-pill "+statusTone(q.status)}>{statusLabel(q.status)}</span>{q.expiresAt&&<small>Valid until {date(q.expiresAt)}</small>}</div>
        <p className="eyebrow dark">{q.enquiry.destinations.join(" · ")||"Tailored Kenya journey"}</p><h3>{money(q.totalMinor,q.currency)}</h3>
        <p>{q.enquiry.guests||"Flexible"} guests · {date(q.enquiry.startDate)} — {date(q.enquiry.endDate)}</p>
        {q.notes&&<div className="quote-notes">{q.notes}</div>}
        <div className="admin-metrics"><span><small>DEPOSIT</small>{money(q.depositMinor,q.currency)}</span><span><small>BALANCE</small>{money(q.balanceMinor,q.currency)}</span></div>
        <label className="policy-acceptance"><input type="checkbox" checked={termsAccepted} onChange={e=>setTermsAccepted(e.target.checked)} /> <span>I have read and agree to the <Link href="/terms" target="_blank">Terms & Conditions</Link> and <Link href="/cancellation-policy" target="_blank">Cancellation & Refund Policy</Link>.</span></label>
        <button className="admin-button" disabled={loading||!termsAccepted} onClick={()=>acceptQuote(q.id)}>{loading?"Confirming…":"Accept quote & create booking →"}</button>
       </article>)}
      </section>}
      {!latestEnquiry&&openQuotes.length===0&&<div className="empty-state"><span>01</span><h2>Your journey starts here.</h2><p>Use “Plan a new journey” above and the Rose team will build your private proposal here.</p></div>}
     </>}

     {activeTab==="bookings"&&<>
      {bookings.length>0&&<section className="portal-card" id="bookings"><div className="portal-card-head"><div><p className="eyebrow dark">YOUR BOOKINGS</p><h2>{bookings.length===1?"Your journey booking":"Your journeys"}</h2></div><span className="status-pill status-neutral">{bookings.length} {bookings.length===1?"booking":"bookings"}</span></div><div className="booking-switcher">{bookings.map(item=><button type="button" key={item.id} className={item.id===booking?.id?"booking-choice active":"booking-choice"} onClick={()=>setSelectedBookingId(item.id)}><span><strong>{item.reference}</strong><small>{date(item.travelStart)} — {date(item.travelEnd)}</small></span><span className={"status-pill "+statusTone(item.status)}>{statusLabel(item.status)}</span></button>)}</div></section>}
      {booking&&<section className="portal-card booking-overview-card">
       <div className="portal-card-head"><div><p className="eyebrow dark">BOOKING</p><h2>{booking.reference}</h2></div><span className={"status-pill "+statusTone(booking.status)}>{statusLabel(booking.status)}</span></div>
       <div className="admin-metrics large"><span><small>TRIP TOTAL</small>{money(booking.totalMinor,booking.currency)}</span><span><small>DEPOSIT</small>{money(booking.depositMinor,booking.currency)}</span><span><small>BALANCE</small>{money(booking.balanceMinor,booking.currency)}</span></div>
       <div className="booking-meta-grid"><span><small>TRAVEL DATES</small>{date(booking.travelStart)} — {date(booking.travelEnd)}</span><span><small>PAYMENT STATUS</small>{booking.balanceMinor<=0?"Fully paid":paidTotal>0?"Deposit received":"Payment required"}</span></div>
       {amountDueNow>0&&<div className="pay-card"><div><strong>{paidTotal===0?"Secure your booking":"Outstanding balance"}</strong><p>{paidTotal===0?"Your approved deposit is the next step to secure the journey.":"Complete the remaining balance through our hosted secure checkout."}</p></div><button className="admin-button" disabled={loading} onClick={()=>pay(amountDueNow)}>{loading?"Opening checkout…":`${paidTotal===0?"Pay deposit":"Pay balance"} · ${money(amountDueNow,booking.currency)}`}</button></div>}
      </section>}
      {!booking&&<div className="empty-state"><span>02</span><h2>No booking yet.</h2><p>When you accept a quote, your booking will appear here.</p></div>}
     </>}

     {activeTab==="payments"&&(
      <>
       {booking ? (
        <>
         <section className="portal-card" id="payments">
          <div className="portal-card-head">
           <div><p className="eyebrow dark">PAYMENTS</p><h2>Payment history</h2></div>
           <span className={"status-pill "+(booking.balanceMinor<=0?"status-success":"status-attention")}>{booking.balanceMinor<=0?"PAID IN FULL":"BALANCE DUE"}</span>
          </div>
          <div className="payment-summary">
           <div><small>PAID</small><strong>{money(paidTotal,booking.currency)}</strong></div>
           <div><small>REMAINING</small><strong>{money(booking.balanceMinor,booking.currency)}</strong></div>
           <div><small>TOTAL</small><strong>{money(booking.totalMinor,booking.currency)}</strong></div>
          </div>
          {booking.payments.length===0 ? (
           <p>No payments recorded yet.</p>
          ) : (
           booking.payments.map((p,i)=>{
            const canVerify=(p.status==="PENDING"||p.status==="FAILED")&&p.provider==="PAYSTACK"&&!!p.transactionId;
            return (
             <article className="admin-list-item payment-history-row" key={i}>
              <div>
               <strong className={"status-text "+statusTone(p.status)}>{statusLabel(p.status)}</strong>
               <p>{p.receivedAt?date(p.receivedAt):p.status==="PENDING"?"Awaiting confirmation":"Payment requires attention"}</p>
              </div>
              <div className="payment-history-action">
               <strong>{money(p.amountMinor,p.currency)}</strong>
               {canVerify&&(
                <button type="button" className="text-button" disabled={verifyingReference===p.transactionId} onClick={()=>verifyPayment(p.transactionId as string)}>
                 {verifyingReference===p.transactionId?"Checking Paystack…":p.status==="FAILED"?"Try verification again":"Verify payment"}
                </button>
               )}
              </div>
             </article>
            );
           })
          )}
          {amountDueNow>0&&(
           <div className="pay-card payment-cta">
            <div>
             <strong>{paidTotal===0?"Secure your booking":"Complete your balance"}</strong>
             <p>Continue to secure hosted checkout. Your booking is unchanged until payment is confirmed.</p>
            </div>
            <button className="admin-button" disabled={loading} onClick={()=>pay(amountDueNow)}>
             {loading?"Opening checkout…":"Pay now · "+money(amountDueNow,booking.currency)}
            </button>
           </div>
          )}
         </section>
         <section className="portal-card">
          <p className="eyebrow dark">REFUNDS</p>
          <h2>Refund history</h2>
          {!booking.refunds?.length ? (
           <p>No refunds have been recorded for this booking.</p>
          ) : (
           booking.refunds.map(r=>(
            <article className="admin-list-item" key={r.id}>
             <div>
              <strong>REFUND PROCESSED</strong>
              <p>{date(r.processedAt)} · {r.provider} · {r.reference}</p>
              {r.notes&&<p>{r.notes}</p>}
             </div>
             <strong>{money(r.amountMinor,r.currency)}</strong>
            </article>
           ))
          )}
         </section>
        </>
       ) : (
        <div className="empty-state">
         <span>03</span>
         <h2>No payment activity yet.</h2>
         <p>Payment options will appear here after a booking is created.</p>
        </div>
       )}
      </>
     )}

     {activeTab==="itinerary"&&<section className="portal-card" id="itinerary"><div className="portal-card-head"><div><p className="eyebrow dark">ITINERARY</p><h2>{booking?.itinerary?.title||"Your itinerary"}</h2></div>{booking&&<span className={"status-pill "+statusTone(booking.status)}>{statusLabel(booking.status)}</span>}</div>{booking?.itinerary?.notes&&<p>{booking.itinerary.notes}</p>}{booking?.itinerary?.days?.length?booking.itinerary.days.map(d=><article className="itinerary-day" key={d.dayNumber}><div className="day-number">DAY {String(d.dayNumber).padStart(2,"0")}</div><div><strong>{d.title||"Journey day"}</strong><p>{d.location||""}</p><p>{d.description||"Details will be added as your itinerary is finalized."}</p></div><span>{date(d.date)}</span></article>):<p>Your itinerary is being prepared by the Rose team.</p>}</section>}

     {activeTab==="cancellation"&&<section className="portal-card cancellation-card" id="cancellation"><div className="portal-card-head"><div><p className="eyebrow dark">CANCELLATION</p><h2>Need to cancel?</h2></div>{booking&&<span className={"status-pill "+statusTone(booking.cancellationRequests?.[0]?.status)}>{booking.cancellationRequests?.[0]?.status?statusLabel(booking.cancellationRequests[0].status):"NO REQUEST"}</span>}</div>{booking?.cancellationRequests?.[0]&&<p><strong>Request status:</strong> {booking.cancellationRequests[0].status.replace(/_/g," ")}</p>}{cancellationMessage&&<p className="form-message">{cancellationMessage}</p>}{booking&&(!booking.cancellationRequests?.[0]||["DECLINED","REFUNDED"].includes(booking.cancellationRequests[0].status))&&booking.status!=="CANCELLED"&&booking.status!=="COMPLETED"?<><p>Submit a request and our team will assess the applicable cancellation terms, supplier charges and refund amount.</p><textarea rows={3} value={cancellationReason} onChange={e=>setCancellationReason(e.target.value)} placeholder="Optional reason for your cancellation request."/><button className="admin-button" disabled={loading} onClick={requestCancellation}>{loading?"Submitting…":"Request cancellation →"}</button></>:<p>{booking?"Your latest cancellation request is being handled by the Rose team. No refund is promised until the assessment is completed.":"Cancellation becomes available once you have a booking."}</p>}</section>}
     </div>
    <aside className="portal-side">
     <section className="portal-card portal-glance-card">
      <p className="eyebrow dark">JOURNEY AT A GLANCE</p>
      <h3>{booking?booking.reference:openQuotes.length>0?"Quote ready":"Planning your journey"}</h3>
      <div className="portal-glance-grid">
       <div><small>STATUS</small><strong>{statusLabel(booking?.status||openQuotes[0]?.status||latestEnquiry?.status)}</strong></div>
       {booking?<div><small>BALANCE</small><strong>{money(booking.balanceMinor,booking.currency)}</strong></div>:<div><small>STAGE</small><strong>{journeyStage===2?"QUOTE READY":journeyStage===1?"REQUEST RECEIVED":"PLANNING"}</strong></div>}
      </div>
      {booking&&<button type="button" className="text-button portal-glance-link" onClick={()=>goTab(booking.balanceMinor>0?"payments":"bookings")}>{booking.balanceMinor>0?"View payment details →":"View booking →"}</button>}
      {!booking&&openQuotes.length>0&&<button type="button" className="text-button portal-glance-link" onClick={()=>goTab("journey")}>Review your quote →</button>}
     </section>
     <section className="portal-card"><p className="eyebrow dark">YOUR DETAILS</p><h3>{session.user.name}</h3><p>{session.user.email}</p><Link className="text-link dark-link" href="/journey">Explore experiences →</Link></section><section className="portal-card"><p className="eyebrow dark">YOUR JOURNEY REQUESTS</p>{enquiries.length===0?<p>No journey requests yet.</p>:enquiries.slice(0,6).map(e=><div className="enquiry-row" key={e.id}><div><strong>{e.destinations.join(" · ")||"Tailored journey"}</strong><p>{date(e.startDate)} · {e.status}</p></div></div>)}</section><section className="portal-card contact-rose-card"><p className="eyebrow dark">PERSONAL SERVICE</p><h3>Chat with the Rose team about your journey.</h3><p>Prefer to speak with us directly? We are here to help with your route, stays, timing and arrangements.</p><div className="rose-contact-links"><a href="mailto:bookings@rosesafarisafrica.com"><span>BOOKINGS</span><strong>bookings@rosesafarisafrica.com</strong></a><a href="mailto:info@rosesafarisafrica.com"><span>GENERAL ENQUIRIES</span><strong>info@rosesafarisafrica.com</strong></a><a href="https://wa.me/254718074706" target="_blank" rel="noreferrer"><span className="whatsapp-contact-label"><svg className="whatsapp-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20.52 3.48A11.82 11.82 0 0 0 12.09 0C5.55 0 .23 5.31.23 11.85c0 2.09.55 4.13 1.6 5.93L.13 24l6.36-1.67a11.83 11.83 0 0 0 5.6 1.42h.01c6.54 0 11.86-5.32 11.86-11.85 0-3.17-1.23-6.14-3.44-8.42ZM12.1 21.7h-.01a9.82 9.82 0 0 1-5.01-1.37l-.36-.21-3.77.99 1.01-3.68-.23-.38a9.82 9.82 0 1 1 8.37 4.65Zm5.39-7.37c-.29-.15-1.71-.84-1.98-.93-.27-.1-.47-.15-.67.15-.2.29-.76.93-.93 1.12-.17.2-.34.22-.63.07-.29-.15-1.23-.45-2.34-1.44-.86-.77-1.44-1.72-1.61-2.01-.17-.29-.02-.45.13-.6.13-.13.29-.34.44-.51.15-.17.2-.29.29-.49.1-.2.05-.37-.02-.52-.07-.15-.67-1.61-.91-2.2-.24-.58-.48-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.29-1.03 1.01-1.03 2.47s1.06 2.86 1.21 3.05c.15.2 2.08 3.18 5.03 4.46.7.3 1.25.48 1.67.61.7.22 1.33.19 1.83.12.56-.08 1.71-.7 1.95-1.37.24-.68.24-1.25.17-1.37-.07-.12-.27-.2-.56-.34Z"/></svg><strong>Chat with Rose →</strong></span></a></div></section></aside>
   </div>
  </section>
 </main>
}