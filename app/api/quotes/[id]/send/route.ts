import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/require-admin";
import { writeAuditLog } from "@/lib/audit";
import { queueNotification } from "@/lib/notifications";

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;
  try {
    const { id } = await context.params;
    const quote = await prisma.quote.findUnique({ where: { id }, include: { enquiry: { include: { customer: true } } } });
    if (!quote) return NextResponse.json({ error: "Quote not found." }, { status: 404 });
    if (quote.status !== "DRAFT") return NextResponse.json({ error: "Only draft quotes can be sent." }, { status: 409 });
    if (quote.expiresAt && quote.expiresAt.getTime() <= Date.now()) return NextResponse.json({ error: "This quote has expired." }, { status: 409 });
    const sent = await prisma.quote.update({ where: { id }, data: { status: "SENT" } });
    const portalUrl = new URL("/account", (process.env.BETTER_AUTH_URL || process.env.URL || "https://rosesafarisafrica.com").replace(/\/+$/, "")).toString();
    await queueNotification({
      type: "QUOTE_READY",
      recipientEmail: quote.enquiry.customer.email,
      recipientName: quote.enquiry.customer.name,
      subject: "Your Rose Safaris Africa journey quote is ready",
      payload: { quoteId: quote.id, totalFormatted: `${quote.currency} ${(quote.totalMinor / 100).toFixed(2)}`, depositFormatted: `${quote.currency} ${(quote.depositMinor / 100).toFixed(2)}`, portalUrl },
      dedupeKey: `QUOTE_READY:${quote.id}`,
    }).catch((error) => console.error("Quote ready notification queue error", error));
    await writeAuditLog({ actorUserId: auth.session?.user.id, action: "QUOTE_SENT", entityType: "Quote", entityId: quote.id });
    return NextResponse.json({ quote: sent });
  } catch (error) {
    console.error("Quote send error", error);
    return NextResponse.json({ error: "Unable to send quote." }, { status: 500 });
  }
}
