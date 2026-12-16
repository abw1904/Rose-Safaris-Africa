"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { authClient } from "@/lib/auth-client";

export default function ResetPassword() {
  const [token,setToken]=useState("");
  const [password,setPassword]=useState("");
  const [confirmation,setConfirmation]=useState("");
  const [success,setSuccess]=useState(false);
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState("");

  useEffect(()=>{const value=new URLSearchParams(window.location.search).get("token")||"";setToken(value);if(!value)setError("This password reset link is missing or invalid. Please request a new one.");},[]);

  async function submit(event:FormEvent) {
    event.preventDefault();
    if(!token)return;
    if(password.length<12){setError("Your new password must be at least 12 characters.");return}
    if(password!==confirmation){setError("The passwords do not match.");return}
    setLoading(true);setError("");
    const result=await authClient.resetPassword({newPassword:password,token});
    setLoading(false);
    if(result.error){setError(result.error.message||"This reset link may have expired. Please request a new one.");return}
    setSuccess(true);
  }

  return <main>
    <nav className="nav solid"><Link className="brand" href="/">ROSE <span>SAFARIS AFRICA</span></Link><Link className="text-link dark-link" href="/account">Sign in</Link></nav>
    <section className="admin-content customer-portal">
      <p className="eyebrow dark">PRIVATE JOURNEY PORTAL</p>
      {success?<><h1>Password updated</h1><p className="admin-intro">Your password has been changed successfully. You can now sign in to your Rose Safaris Africa journey portal.</p><Link className="admin-button" href="/account">Continue to sign in →</Link></>:<><h1>Create a new password</h1><p className="admin-intro">Choose a new password for your private Rose Safaris Africa account.</p><form className="admin-form" onSubmit={submit}><label>New password<input type="password" minLength={12} required autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)} /></label><label>Confirm new password<input type="password" minLength={12} required autoComplete="new-password" value={confirmation} onChange={e=>setConfirmation(e.target.value)} /></label><button className="admin-button" disabled={loading||!token}>{loading?"Updating…":"Update password →"}</button>{error&&<p className="form-message">{error}</p>}</form><Link className="text-button" href="/account">← Return to sign in</Link></>}
    </section>
  </main>;
}