"use client";
import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { authClient } from "@/lib/auth-client";

type Booking={id:string;reference:string;currency:string;totalMinor:number;depositMinor:number;balanceMinor:number;status:string;travelStart?:string;travelEnd?:string;customer:{name:string;email:string};payments:{amountMinor:number;currency:string;status:string;receivedAt?:string}[];itinerary?:{title?:string;notes?:string;days:{dayNumber:number;date?:string;title?:string;description?:string;location?:string}[]}};
const money=(n:number,c:string)=>new Intl.NumberFormat("en-US",{style:"currency",currency:c}).format(n/100);
const date=(v?:string)=>v?new Intl.DateTimeFormat("en-GB",{dateStyle:"medium"}).format(new Date(v)):"—";

export default function Account(){
 const {data:session,isPending}=authClient.useSession();
 const [email,setEmail]=useState(""),[password,setPassword]=useState(""),[name,setName]=useState(""),[mode,setMode]=useState<"sign-in"|"sign-up">("sign-in"),[booking,setBooking]=useState<Booking|null>(null),[error,setError]=useState(""),[loading,setLoading]=useState(false),[paymentMessage,setPaymentMessage]=useState(""),[verificationEmail,setVerificationEmail]=useState(""),[resending,setResending]=useState(false);
 useEffect(()=>{if(session)load()},[session]);
 async function load(){setError("");const r=await fetch("/api/customer/booking",{method:"POST"});const d=await r.json();if(!r.ok){setError(d.error??"No booking found.");return}setBooking(d.booking)}
 useEffect(()=>{
   if(!session) return;
   const reference=new URLSearchParams(window.location.search).get("reference");
   if(!reference) return;
   const paymentReference=reference;
   let cancelled=false;
   async function check(){
     for(let attempt=0;attempt<6&&!cancelled;attempt++){
       try{
         const r=await fetch("/api/customer/payment-status?reference="+encodeURIComponent(paymentReference),{cache:"no-store"});
         const d=await r.json();
         if(r.ok){
           if(d.payment?.status==="PAID"){
             setPaymentMessage("Payment received. Your booking balance has been updated.");
             await load();
             window.history.replaceState({}, "", "/account");
             return;
           }
           if(d.payment?.status==="FAILED"){setPaymentMessage("The payment was not completed. Your booking remains unchanged.");window.history.replaceState({}, "", "/account");return;}
         }
       }catch{}
       await new Promise(resolve=>setTimeout(resolve,1500));
     }
     if(!cancelled){
       setPaymentMessage("Payment is being confirmed. Refresh this page shortly if the balance has not updated.");
       window.history.replaceState({}, "", "/account");
     }
   }
   void check();
   return ()=>{cancelled=true};
 },[session]);
 async function pay(amountMinor:number){setLoading(true);setError("");try{const r=await fetch("/api/payments/checkout",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({bookingId:booking?.id,amountMinor})});const d=await r.json();if(!r.ok)throw new Error(d.error??"Unable to start payment.");if(!d.authorizationUrl)throw new Error("Payment link unavailable.");window.location.href=d.authorizationUrl}catch(e){setError(e instanceof Error?e.message:"Unable to start payment.");setLoading(false)}}
 async function resendVerification(){
  if(!verificationEmail) return;
  setResending(true); setError("");
  const r=await authClient.sendVerificationEmail({
    email: verificationEmail,
    callbackURL: `${window.location.origin}/verify-email`,
  });
  setResending(false);
  if(r.error){setError(r.error.message||"We couldn't resend the verification email. Please try again shortly.");return}
  setError("");
}
 async function submit(e:FormEvent){
  e.preventDefault(); setLoading(true); setError("");
  const r=mode==="sign-in"
    ?await authClient.signIn.email({email,password})
    :await authClient.signUp.email({email,password,name,callbackURL:`${window.location.origin}/verify-email`});
  setLoading(false);
  if(r.error){
    if(mode==="sign-in" && r.error.status===403){
      setVerificationEmail(email);
      setError("");
      return;
    }
    setError(r.error.message||"Unable to continue.");
    return;
  }
  if(mode==="sign-up"){
    setVerificationEmail(email);
    return;
  }
  await new Promise(resolve=>setTimeout(resolve,150));
  window.location.reload();
 }
 if(isPending)return <main><section className="admin-content customer-portal"><h1>Loading…</h1></section></main>;
 if(!session) return (
  <main>
    <nav className="nav solid">
      <Link className="brand" href="/">ROSE <span>SAFARIS AFRICA</span></Link>
      <Link className="text-link dark-link" href="/experiences">Experiences</Link>
    </nav>
    <section className="admin-content customer-portal">
      <p className="eyebrow dark">YOUR JOURNEY</p>
      <h1>{mode==="sign-in" ? "Welcome back" : "Create your Rose account"}</h1>
      <p className="admin-intro">
        {mode==="sign-in"
          ? "Sign in to view your bookings, payments and itinerary."
          : "Create an account using the email you gave Rose Safaris Africa."}
      </p>
      {verificationEmail ? (
        <div className="admin-list">
          <h2>Check your email</h2>
          <p>We've created your Rose Safaris Africa account and sent a verification link to <strong>{verificationEmail}</strong>.</p>
          <p>Please verify your email before signing in. The link is valid for one hour.</p>
          <button type="button" className="admin-button" disabled={resending} onClick={resendVerification}>
            {resending ? "Sending…" : "Resend verification email"}
          </button>
          <p className="form-message">If you don't see the email shortly, please check your spam or junk folder.</p>
          <button type="button" className="text-button" onClick={() => { setVerificationEmail(""); setMode("sign-in"); }}>
            Return to sign in
          </button>
          {error && <p className="form-message">{error}</p>}
        </div>
      ) : (
        <>
          <form className="admin-form" onSubmit={submit}>
            {mode==="sign-up" && (
              <label>
                Name
                <input value={name} onChange={e=>setName(e.target.value)} required autoComplete="name"/>
              </label>
            )}
            <label>
              Email
              <input type="email" value={email} onChange={e=>setEmail(e.target.value)} required autoComplete="email"/>
            </label>
            <label>
              Password
              <input type="password" minLength={12} value={password} onChange={e=>setPassword(e.target.value)} required autoComplete={mode==="sign-in" ? "current-password" : "new-password"}/>
            </label>
            <button className="admin-button" disabled={loading}>
              {loading ? "Please wait…" : mode==="sign-in" ? "Sign in →" : "Create account →"}
            </button>
            {error && <p className="form-message">{error}</p>}
          </form>
          <button className="text-button" onClick={() => setMode(mode==="sign-in" ? "sign-up" : "sign-in")}>
            {mode==="sign-in" ? "Need an account? Create one" : "Already have an account? Sign in"}
          </button>
        </>
      )}
    </section>
  </main>
 );
 return <main><nav className="nav solid"><Link className="brand" href="/">ROSE <span>SAFARIS AFRICA</span></Link><button className="text-button" onClick={()=>authClient.signOut().then(()=>window.location.reload())}>Sign out</button></nav><section className="admin-content customer-portal"><p className="eyebrow dark">YOUR JOURNEY</p><h1>{session.user.name}</h1><p className="admin-intro">{session.user.email}</p>{paymentMessage&&<div className="pay-card"><div><strong>Payment update</strong><p>{paymentMessage}</p></div></div>}{!booking?<div className="admin-list"><h2>No booking linked yet</h2><p>{error||"Once Rose confirms a booking using this email address, it will appear here."}</p></div>:<><div className="admin-list"><h2>{booking.reference}</h2><p>{booking.status}</p><div className="admin-metrics large"><span><small>TRIP TOTAL</small>{money(booking.totalMinor,booking.currency)}</span><span><small>DEPOSIT</small>{money(booking.depositMinor,booking.currency)}</span><span><small>BALANCE</small>{money(booking.balanceMinor,booking.currency)}</span></div><p><strong>Travel:</strong> {date(booking.travelStart)} — {date(booking.travelEnd)}</p>{booking.balanceMinor>0&&<div className="pay-card"><div><strong>Balance remaining</strong><p>Secure your payment through our hosted checkout.</p></div><button className="admin-button" disabled={loading} onClick={()=>pay(booking.balanceMinor)}>{loading?"Opening checkout…":`Pay balance · ${money(booking.balanceMinor,booking.currency)}`}</button></div>}</div><div className="admin-list"><h2>Payments</h2>{booking.payments.length===0?<p>No payments recorded yet.</p>:booking.payments.map((p,i)=><article className="admin-list-item" key={i}><div><strong>{p.status}</strong><p>{p.receivedAt?date(p.receivedAt):"Pending date"}</p></div><strong>{money(p.amountMinor,p.currency)}</strong></article>)}</div><div className="admin-list"><h2>{booking.itinerary?.title||"Itinerary"}</h2>{booking.itinerary?.notes&&<p>{booking.itinerary.notes}</p>}{booking.itinerary?.days?.length?booking.itinerary.days.map(d=><article className="admin-list-item" key={d.dayNumber}><div><strong>Day {d.dayNumber} · {d.title||"Journey day"}</strong><p>{d.location||""}</p><p>{d.description||"Details will be added as your itinerary is finalized."}</p></div><span>{date(d.date)}</span></article>):<p>Your itinerary is being prepared by Rose Safaris Africa.</p>}</div></>}</section></main>
}
