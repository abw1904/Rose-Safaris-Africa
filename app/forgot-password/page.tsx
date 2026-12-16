"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { authClient } from "@/lib/auth-client";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setMessage("");
    const result = await authClient.requestPasswordReset({
      email,
      redirectTo: `${window.location.origin}/reset-password`,
    });
    if (result.error) setError(result.error.message || "Unable to request password reset.");
    else setMessage("If an account exists for that email, a password reset link has been sent.");
  }

  return <main className="admin-content">
    <p className="eyebrow dark">ROSE SAFARIS AFRICA</p>
    <h1>Reset your password</h1>
    <p className="admin-intro">Enter your email address and we will send a secure reset link.</p>
    <form className="admin-form" onSubmit={submit}>
      <label>Email<input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      <button className="admin-button">Send reset link</button>
      {message && <p className="form-message">{message}</p>}
      {error && <p className="form-message">{error}</p>}
    </form>
    <Link className="text-button" href="/admin/login">← Back to sign in</Link>
  </main>;
}
