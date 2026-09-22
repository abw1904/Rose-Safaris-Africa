"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

export default function VerifyEmail(){
  const [status,setStatus]=useState<"success"|"error">("success");
  const [message,setMessage]=useState("");

  useEffect(()=>{
    const params=new URLSearchParams(window.location.search);
    const error=params.get("error");
    if(error){
      setStatus("error");
      const messages:Record<string,string>={
        invalid_token:"This verification link is invalid.",
        token_expired:"This verification link has expired.",
        invalid_callback_url:"We could not complete the verification redirect.",
      };
      setMessage(messages[error]||"We could not verify your email with this link.");
    }
  },[]);

  return <main>
    <nav className="nav solid">
      <Link className="brand" href="/">ROSE <span>SAFARIS AFRICA</span></Link>
      <Link className="text-link dark-link" href="/experiences">Experiences</Link>
    </nav>
    <section className="admin-content customer-portal">
      <p className="eyebrow dark">ROSE SAFARIS AFRICA</p>
      {status==="success" ? <>
        <h1>Email verified successfully.</h1>
        <p className="admin-intro">Your email address has been verified and your Rose Safaris Africa account is ready.</p>
        <div className="admin-list">
          <h2>You’re ready to continue.</h2>
          <p>Sign in with your email and password to view your bookings, payments and itinerary.</p>
          <Link className="admin-button" href="/account">Continue to sign in →</Link>
        </div>
      </> : <>
        <h1>We couldn’t verify your email.</h1>
        <p className="admin-intro">{message}</p>
        <div className="admin-list">
          <h2>Request a new verification link</h2>
          <p>Return to your account page and use the resend option to receive a fresh link.</p>
          <Link className="admin-button" href="/account">Return to account</Link>
        </div>
      </>}
    </section>
  </main>;
}
