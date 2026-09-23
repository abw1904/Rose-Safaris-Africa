import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { getReceivedEmail } from "@/lib/resend-inbox";
import { prisma } from "@/lib/prisma";
import { resolveThreadRoot, headerValue } from "@/lib/email-thread";

export const runtime = "nodejs";

function verifySignature(payload: string, headers: Headers, secret: string) {
  const id = headers.get("svix-id");
  const timestamp = headers.get("svix-timestamp");
  const signatureHeader = headers.get("svix-signature");
  if (!id || !timestamp || !signatureHeader) return false;

  const timestampNumber = Number(timestamp);
  if (!Number.isFinite(timestampNumber) || Math.abs(Date.now() / 1000 - timestampNumber) > 300) return false;

  const secretBytes = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
  const signed = id + "." + timestamp + "." + payload;
  const expected = createHmac("sha256", secretBytes).update(signed).digest("base64");

  return signatureHeader.split(" ").some((entry) => {
    const [version, value] = entry.split(",", 2);
    if (version !== "v1" || !value) return false;
    const a = Buffer.from(value);
    const b = Buffer.from(expected);
    return a.length === b.length && timingSafeEqual(a, b);
  });
}

function extractEmailAddress(value: string) {
  const match = value.match(/<([^>]+)>/);
  return (match?.[1] ?? value).trim().toLowerCase();
}

export async function POST(request: Request) {
  const secret = process.env.RESEND_WEBHOOK_SECRET;
  if (!secret) return NextResponse.json({ error: "Webhook not configured." }, { status: 503 });

  const payload = await request.text();
  if (!verifySignature(payload, request.headers, secret)) {
    return NextResponse.json({ error: "Invalid webhook signature." }, { status: 400 });
  }

  try {
    const event = JSON.parse(payload) as { type?: string; data?: { email_id?: string } };
    if (event.type !== "email.received" || !event.data?.email_id) return NextResponse.json({ ok: true });

    const emailId = event.data.email_id;
    const email = await getReceivedEmail(emailId);
    const senderEmail = extractEmailAddress(email.reply_to?.[0] ?? email.from);
    const threadRootMessageId = resolveThreadRoot(email.message_id, email.headers);

    const existing = await prisma.auditLog.findFirst({
      where: { action: "INBOX_EMAIL_RECEIVED", entityType: "INBOX_EMAIL", entityId: emailId },
      select: { id: true },
    });

    if (!existing) {
      const customer = await prisma.customer.findUnique({
        where: { email: senderEmail },
        select: { id: true },
      });

      await prisma.auditLog.create({
        data: {
          action: "INBOX_EMAIL_RECEIVED",
          entityType: "INBOX_EMAIL",
          entityId: emailId,
          metadata: {
            senderEmail,
            customerId: customer?.id ?? null,
            subject: email.subject || null,
            messageId: email.message_id ?? null,
            threadRootMessageId,
            inReplyTo: headerValue(email.headers, "in-reply-to") ?? null,
          },
        },
      });
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Resend inbound webhook error", error);
    return NextResponse.json({ error: "Unable to process inbound email." }, { status: 500 });
  }
}
