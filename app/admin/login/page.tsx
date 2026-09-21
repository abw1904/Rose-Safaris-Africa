"use client";
import Link from "next/link";
import { FormEvent, useState } from "react";
import { authClient } from "@/lib/auth-client";

export default function AdminLogin(){
 const [email,setEmail]=useState(""),[password,setPassword]=useState(""),[error,setError]=useState(""),[loading,setLoading]=useState(false);
 async function submit(e:FormEvent){e.preventDefault();setLoading(true);setError("");const r=await authClient.signIn.email({email,password});setLoading(false);if(r.error){setError(r.error.message||"Unable to sign in.");return}window.location.href="/admin";}
 return <main><section className="admin-content"><p className="eyebrow dark">ROSE SAFARIS AFRICA</p><h1>Admin sign in</h1><p className="admin-intro">Operations access is restricted to authorized team members.</p><form className="admin-form" onSubmit={submit}><label>Email<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required autoComplete="email"/></label><label>Password<input type="password" value={password} onChange={e=>setPassword(e.target.value)} required autoComplete="current-password"/></label><button className="admin-button" disabled={loading}>{loading?"Signing in…":"Sign in →"}</button>{error&&<p className="form-message">{error}</p>}</form><Link className="text-button" href="/">← Return to website</Link></section></main>
}
