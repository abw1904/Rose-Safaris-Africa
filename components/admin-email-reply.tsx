"use client";

import { FormEvent, useState } from "react";

export default function AdminEmailReply({
  emailId,
  recipient,
  subject,
}: {
  emailId: string;
  recipient: string;
  subject: string;
}) {
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!message.trim() || sending) return;

    setSending(true);
    setError("");
    setSent(false);

    try {
      const response = await fetch(`/api/admin/inbox/${encodeURIComponent(emailId)}/reply`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data?.error || "Unable to send reply.");

      setMessage("");
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to send reply.");
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="email-reply">
      <div className="email-reply-heading">
        <div>
          <p className="eyebrow dark">REPLY</p>
          <h2>Respond to customer.</h2>
        </div>
        <span>To: {recipient}</span>
      </div>

      <form onSubmit={submit}>
        <input type="text" value={`Re: ${subject}`} readOnly aria-label="Subject" />
        <textarea
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          placeholder="Write your response..."
          maxLength={12000}
          rows={8}
          required
        />
        <div className="email-reply-actions">
          <span>{message.length.toLocaleString()} / 12,000</span>
          <button type="submit" disabled={sending || !message.trim()}>
            {sending ? "Sending…" : "Send reply →"}
          </button>
        </div>
      </form>

      {sent ? <p className="email-reply-success">Reply sent successfully.</p> : null}
      {error ? <p className="email-reply-error">{error}</p> : null}
    </section>
  );
}
