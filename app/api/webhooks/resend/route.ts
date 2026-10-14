import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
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

async function readBodyWithLimit(request: Request, maxBytes: number): Promise<string | null> {
  const contentLength = request.headers.get("content-length");
  if (contentLength) {
    const length = Number(contentLength);
    if (!Number.isFinite(length) || length < 0 || length > maxBytes) return null;
  }

  if (!request.body) return "";
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const body = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(body);
}

export async function POST(request: Request) {
  const secret = process.env.RESEND_WEBHOOK_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "Webhook not configured." }, { status: 503 });
  }

  const MAX_WEBHOOK_BYTES = 256 * 1024;
  const payload = await readBodyWithLimit(request, MAX_WEBHOOK_BYTES);
  if (payload === null) {
    return NextResponse.json({ error: "Webhook payload too large." }, { status: 413 });
  }

  if (!verifySignature(payload, request.headers, secret)) {
    return NextResponse.json({ error: "Invalid webhook signature." }, { status: 400 });
  }

  try {
    const event = JSON.parse(payload) as {
      type?: string;
      data?: { email_id?: string };
    };

    if (event.type !== "email.received" || !event.data?.email_id) {
      return NextResponse.json({ ok: true });
    }

    const emailId = event.data.email_id;
    const webhookEventId = request.headers.get("svix-id");
    const email = await getReceivedEmail(emailId);
    const senderEmail = extractEmailAddress(email.reply_to?.[0] ?? email.from);
    const threadRootMessageId = resolveThreadRoot(email.message_id, email.headers);

    // Resend can retry or replay webhook deliveries. Keep the audit ledger
    // idempotent at the application level and serialize concurrent inserts.
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        await prisma.$transaction(
          async (tx) => {
            const existing = await tx.auditLog.findFirst({
              where: {
                action: "INBOX_EMAIL_RECEIVED",
                entityType: "INBOX_EMAIL",
                OR: [
                  { entityId: emailId },
                  ...(webhookEventId
                    ? [{ metadata: { path: ["webhookEventId"], equals: webhookEventId } }]
                    : []),
                ],
              },
              select: { id: true },
            });

            if (existing) return;

            const customer = await tx.customer.findUnique({
              where: { email: senderEmail },
              select: { id: true },
            });

            await tx.auditLog.create({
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
                  webhookEventId: webhookEventId ?? null,
                },
              },
            });
          },
          { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
        );

        break;
      } catch (error) {
        const retryable =
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === "P2034";

        if (!retryable || attempt === 2) throw error;
      }
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Resend inbound webhook error", error);
    return NextResponse.json({ error: "Unable to process inbound email." }, { status: 500 });
  }
}
