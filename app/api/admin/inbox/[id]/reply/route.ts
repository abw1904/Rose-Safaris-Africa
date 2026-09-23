import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/require-admin";
import { getReceivedEmail } from "@/lib/resend-inbox";
import { sendEmail } from "@/lib/email";
import { prisma } from "@/lib/prisma";
import { headerValue, resolveThreadRoot } from "@/lib/email-thread";

function extractEmailAddress(value: string) {
  const match = value.match(/<([^>]+)>/);
  return (match?.[1] ?? value).trim().toLowerCase();
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[char]!);
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { session, response } = await requireAdmin();
  if (response) return response;

  try {
    const { id } = await params;
    const body = await request.json().catch(() => null);
    const message = typeof body?.message === "string" ? body.message.trim() : "";

    if (!message || message.length > 12000) {
      return NextResponse.json(
        { error: "Reply must contain between 1 and 12,000 characters." },
        { status: 400 },
      );
    }

    const email = await getReceivedEmail(id);
    const recipient = extractEmailAddress(email.reply_to?.[0] ?? email.from);

    if (!/^\S+@\S+\.\S+$/.test(recipient)) {
      return NextResponse.json({ error: "The sender email address is invalid." }, { status: 400 });
    }

    const subject = /^re:/i.test(email.subject || "")
      ? email.subject
      : `Re: ${email.subject || "Rose Safaris Africa"}`;

    const inReplyTo = email.message_id ?? undefined;
    const previousReferences = headerValue(email.headers, "references");
    const references = [previousReferences, inReplyTo].filter(Boolean).join(" ");

    const htmlMessage = escapeHtml(message).replace(/\n/g, "<br />");
    const idempotencyKey = `admin-reply/${id}/${createHash("sha256").update(message).digest("hex")}`;

    const result = await sendEmail({
      to: recipient,
      subject,
      html: `<div style="font-family:Arial,sans-serif;max-width:680px;margin:auto"><h2>ROSE SAFARIS AFRICA</h2><p>${htmlMessage}</p><p>Regards,<br />Rose Safaris Africa</p></div>`,
      text: `Dear Customer,

${message}

Regards,
Rose Safaris Africa`,
      idempotencyKey,
      headers: {
        ...(inReplyTo ? { "In-Reply-To": inReplyTo } : {}),
        ...(references ? { References: references } : {}),
      },
    });

    await prisma.auditLog.create({
      data: {
        actorUserId: session.user.id,
        action: "INBOX_REPLY_SENT",
        entityType: "INBOX_EMAIL",
        entityId: id,
        metadata: {
          recipient,
          subject,
          resendEmailId: result.id ?? null,
          messageId: result.message_id ?? null,
          threadRootMessageId: resolveThreadRoot(email.message_id, email.headers),
          idempotencyKey,
        },
      },
    });

    return NextResponse.json({ ok: true, recipient, subject });
  } catch (error) {
    console.error("Admin inbox reply error", error);
    return NextResponse.json(
      { error: "Unable to send the reply." },
      { status: 502 },
    );
  }
}
