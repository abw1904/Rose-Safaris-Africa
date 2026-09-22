"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { authClient } from "@/lib/auth-client";

type Booking={id:string;reference:string;currency:string;totalMinor:number;depositMinor:number;balanceMinor:number;status:string;travelStart?:string;travelEnd?:string;customer:{name:string;email:string};payments:{amountMinor:number;currency:string;status:string;receivedAt?:string}[];itinerary?:{title?:string;notes?:string;days:{dayNumber:number;date?:string;title?:string;description?:string;location?:string}[]}};

const money=(n:number,c:string)=>new Intl.NumberFormat("en-US",{style:"currency",currency:c}).format(n/100);
const date=(v?:string)=>v?new Intl.DateTimeFormat("en-GB",{dateStyle:"medium"}).format(new Date(v)):"—";
const maskEmail=(value:string)=>{const [local,domain]=value.split("@");if(!local||!domain)return value;const visible=local.length>2?local.slice(0,2):local.slice(0,1);return `${visible}${"•".repeat(Math.max(1,Math.min(5,local.length-1)))}@${domain}`;};

export default function Account(){
 const {data:session,isPending}=authClient.useSession();
 const [email,setEmail]=useState(""),[password,setPassword]=useState(""),[name,setName]=useState(""),[mode,setMode]=useState<"sign-in"|"sign-up">("sign-in"),[booking,setBooking]=useState<Booking|null>(null),[error,setError]=useState(""),[loading,setLoading]=useState(false),[paymentMessage,setPaymentMessage]=useState(""),[verificationPending,setVerificationPending]=useState(false),[verificationEmail,setVerificationEmail]=useState(""),[verificationMessage,setVerificationMessage]=useState(""),[verificationError,setVerificationError]=useState("");

 useEffect(()=>{if(session)load()},[session]);

 async function load(){
   setError("");
   const r=await fetch("/api/customer/booking",{method:"POST"});
   const d=await r.json();
   if(!r.ok){setError(d.error??"No booking found.");return}
   setBooking(d.booking);
 }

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
           if(d.payment?.status==="FAILED"){
             setPaymentMessage("The payment was not completed. Your booking remains unchanged.");
             window.history.replaceState({}, "", "/account");
             return;
           }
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

 async function pay(amountMinor:number){
   setLoading(true);
   setError("");
   try{
     const r=await fetch("/api/payments/checkout",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({bookingId:booking?.id,amountMinor})});
     const d=await r.json();
     if(!r.ok)throw new Error(d.error??"Unable to start payment.");
     if(!d.authorizationUrl)throw new Error("Payment link unavailable.");
     window.location.href=d.authorizationUrl;
   }catch(e){
     setError(e instanceof Error?e.message:"Unable to start payment.");
     setLoading(false);
   }
 }

 async function resendVerification(targetEmail:string){
   setVerificationMessage("");
   setVerificationError("");
   setLoading(true);
   const result=await authClient.sendVerificationEmail({
     email:targetEmail,
     callbackURL:"/verify-email",
   });
   setLoading(false);
   if(result.error){
     setVerificationError(result.error.message||"We could not send a new verification email. Please try again shortly.");
     return;
   }
   setVerificationMessage("A new verification link has been sent. Please check your inbox, including your spam or junk folder.");
 }

 async function submit(e:FormEvent){
   e.preventDefault();
   setLoading(true);
   setError("");
   setVerificationMessage("");
   setVerificationError("");

   if(mode==="sign-in"){
     const r=await authClient.signIn.email({email,password});
     setLoading(false);
     if(r.error){
       if(r.error.status===403 || r.error.code==="EMAIL_NOT_VERIFIED"){
         setVerificationEmail(email);
         setVerificationPending(true);
         setError("");
       }else{
         setError(r.error.message||"We could not sign you in. Please check your email and password and try again.");
       }
       return;
     }
     window.location.reload();
     return;
   }

   const r=await authClient.signUp.email({
     email,
     password,
     name,
     callbackURL:"/verify-email",
   });
   setLoading(false);
   if(r.error){
     setError(r.error.message||"We could not create your account. Please check your details and try again.");
     return;
   }
   setVerificationEmail(email);
   setVerificationPending(true);
 }

 if(isPending)return <main><section className="admin-content customer-portal"><h1>Loading…</h1></section></main>;

 if(!session)return <main>
   <nav className="nav solid">
     <Link className="brand" href="/">ROSE <span>SAFARIS AFRICA</span></Link>
     <Link className="text-link dark-link" href="/experiences">Experiences</Link>
   </nav>
   <section className="admin-content customer-portal">
     <p className="eyebrow dark">YOUR JOURNEY</p>

     {verificationPending ? <div>
       <h1>Your account is almost ready.</h1>
       <p className="admin-intro">We’ve sent a verification link to <strong>{maskEmail(verificationEmail)}</strong>. Please verify your email to activate your Rose Safaris Africa account.</p>
       <div className="admin-list">
         <h2>Check your inbox</h2>
         <p>The verification link is valid for one hour. If you do not see the email, please check your spam or junk folder.</p>
         {verificationMessage&&<p className="form-message">{verificationMessage}</p>}
         {verificationError&&<p className="form-message">{verificationError}</p>}
         <button className="admin-button" disabled={loading} onClick={()=>resendVerification(verificationEmail)}>
           {loading?"Sending…":"Resend verification email"}
         </button>
       </div>
       <button className="text-button" onClick={()=>{setVerificationPending(false);setMode("sign-in");setError("");}}>
         Return to sign in
       </button>
     </div> : <div>
       <h1>{mode==="sign-in"?"Welcome back":"Create your Rose account"}</h1>
       <p className="admin-intro">{mode==="sign-in"?"Sign in to view your bookings, payments and itinerary.":"Create an account using the email you gave Rose Safaris Africa."}</p>
       <form className="admin-form" onSubmit={submit}>
         {mode==="sign-up"&&<label>Name<input value={name} onChange={e=>setName(e.target.value)} required autoComplete="name"/></label>}
         <label>Email<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required autoComplete="email"/></label>
         <label>Password<input type="password" minLength={12} value={password} onChange={e=>setPassword(e.target.value)} required autoComplete={mode==="sign-in"?"current-password":"new-password"}/></label>
         <button className="admin-button" disabled={loading}>{loading?"Please wait…":mode==="sign-in"?"Sign in →":"Create account →"}</button>
         {error&&<p className="form-message">{error}</p>}
       </form>
       {mode==="sign-in"&&<Link className="text-button" href="/forgot-password">Forgot your password?</Link>}
       <button className="text-button" onClick={()=>{setMode(mode==="sign-in"?"sign-up":"sign-in");setError("");}}>
         {mode==="sign-in"?"Need an account? Create one":"Already have an account? Sign in"}
       </button>
     </div>}
   </section>
 </main>;

 return <main>
   <nav className="nav solid">
     <Link className="brand" href="/">ROSE <span>SAFARIS AFRICA</span></Link>
     <button className="text-button" onClick={()=>authClient.signOut().then(()=>window.location.reload())}>Sign out</button>
   </nav>
   <section className="admin-content customer-portal">
     <p className="eyebrow dark">YOUR JOURNEY</p>
     <h1>{session.user.name}</h1>
     <p className="admin-intro">{session.user.email}</p>
     {paymentMessage&&<div className="pay-card"><div><strong>Payment update</strong><p>{paymentMessage}</p></div></div>}
     {!booking?<div className="admin-list"><h2>No booking linked yet</h2><p>{error||"Once Rose confirms a booking using this email address, it will appear here."}</p></div>:<>
       <div className="admin-list"><h2>{booking.reference}</h2><p>{booking.status}</p><div className="admin-metrics large"><span><small>TRIP TOTAL</small>{money(booking.totalMinor,booking.currency)}</span><span><small>DEPOSIT</small>{money(booking.depositMinor,booking.currency)}</span><span><small>BALANCE</small>{money(booking.balanceMinor,booking.currency)}</span></div><p><strong>Travel:</strong> {date(booking.travelStart)} — {date(booking.travelEnd)}</p>{booking.balanceMinor>0&&<div className="pay-card"><div><strong>Balance remaining</strong><p>Secure your payment through our hosted checkout.</p></div><button className="admin-button" disabled={loading} onClick={()=>pay(booking.balanceMinor)}>{loading?"Opening checkout…":`Pay balance · ${money(booking.balanceMinor,booking.currency)}`}</button></div>}</div>
       <div className="admin-list"><h2>Payments</h2>{booking.payments.length===0?<p>No payments recorded yet.</p>:booking.payments.map((p,i)=><article className="admin-list-item" key={i}><div><strong>{p.status}</strong><p>{p.receivedAt?date(p.receivedAt):"Pending date"}</p></div><strong>{money(p.amountMinor,p.currency)}</strong></article>)}</div>
       <div className="admin-list"><h2>{booking.itinerary?.title||"Itinerary"}</h2>{booking.itinerary?.notes&&<p>{booking.itinerary.notes}</p>}{booking.itinerary?.days?.length?booking.itinerary.days.map(d=><article className="admin-list-item" key={d.dayNumber}><div><strong>Day {d.dayNumber} · {d.title||"Journey day"}</strong><p>{d.location||""}</p><p>{d.description||"Details will be added as your itinerary is finalized."}</p></div><span>{date(d.date)}</span></article>):<p>Your itinerary is being prepared by Rose Safaris Africa.</p>}</div>
     </>}
   </section>
 </main>;
}
