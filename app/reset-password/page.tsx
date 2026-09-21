"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { authClient } from "@/lib/auth-client";

export default function ResetPassword() {
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setMessage("");
    const token = new URLSearchParams(window.location.search).get("token");
    if (!token) {
      setError("This reset link is missing or invalid.");
      return;
    }
    if (password.length < 12) {
      setError("Password must be at least 12 characters.");
      return;
    }
    const result = await authClient.resetPassword({ newPassword: password, token });
    if (result.error) setError(result.error.message || "Unable to reset password.");
    else setMessage("Your password has been reset. You can now sign in.");
  }

  return <main className="admin-content">
    <p className="eyebrow dark">ROSE SAFARIS AFRICA</p>
    <h1>Choose a new password</h1>
    <form className="admin-form" onSubmit={submit}>
      <label>New password<input type="password" required minLength={12} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} /></label>
      <button className="admin-button">Reset password</button>
      {message && <p className="form-message">{message}</p>}
      {error && <p className="form-message">{error}</p>}
    </form>
    <Link className="text-button" href="/admin/login">← Sign in</Link>
  </main>;
}
