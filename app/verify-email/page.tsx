"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { authClient } from "@/lib/auth-client";

export default function VerifyEmail() {
  const [email, setEmail] = useState("");
  const [resending, setResending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const params = typeof window !== "undefined"
    ? new URLSearchParams(window.location.search)
    : null;
  const verificationError = params?.get("error");

  async function resend(event: FormEvent) {
    event.preventDefault();
    setResending(true);
    setMessage("");
    setError("");

    const result = await authClient.sendVerificationEmail({
      email,
      callbackURL: `${window.location.origin}/verify-email`,
    });

    setResending(false);

    if (result.error) {
      setError(result.error.message || "We couldn't send a new verification email. Please try again shortly.");
      return;
    }

    setMessage("A new verification email has been sent. Please check your inbox.");
  }

  if (verificationError) {
    return (
      <main>
        <section className="admin-content customer-portal">
          <p className="eyebrow dark">ROSE SAFARIS AFRICA</p>
          <h1>Verification link unavailable</h1>
          <p className="admin-intro">
            This verification link may have expired or already been used. You can request a new verification email below.
          </p>
          <form className="admin-form" onSubmit={resend}>
            <label>
              Email
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </label>
            <button className="admin-button" disabled={resending}>
              {resending ? "Sending…" : "Send new verification email"}
            </button>
            {message && <p className="form-message">{message}</p>}
            {error && <p className="form-message">{error}</p>}
          </form>
          <Link className="text-button" href="/account">← Return to sign in</Link>
        </section>
      </main>
    );
  }

  return (
    <main>
      <section className="admin-content customer-portal">
        <p className="eyebrow dark">ROSE SAFARIS AFRICA</p>
        <h1>Email verified</h1>
        <p className="admin-intro">
          Your email address has been verified successfully. Your Rose Safaris Africa account is ready.
        </p>
        <Link className="admin-button" href="/account">
          Continue to sign in →
        </Link>
      </section>
    </main>
  );
}
