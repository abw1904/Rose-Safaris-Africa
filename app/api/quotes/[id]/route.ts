import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/require-admin";
import { writeAuditLog } from "@/lib/audit";
import { queueNotification } from "@/lib/notifications";
import { BOOKING_CURRENCY } from "@/lib/currency";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;

  try {
    const { id } = await context.params;
    const body = await request.json();
    const totalMinor = Number(body.totalMinor);
    const supplierCostMinor = Number(body.supplierCostMinor ?? 0);
    const depositPercent = Number(body.depositPercent ?? 50);
    const emailCustomer = body.emailCustomer === true;

    if (!Number.isInteger(totalMinor) || totalMinor <= 0) {
      return NextResponse.json({ error: "A positive total is required." }, { status: 400 });
    }
    if (!Number.isInteger(supplierCostMinor) || supplierCostMinor < 0 || !Number.isInteger(depositPercent) || depositPercent < 0 || depositPercent > 100) {
      return NextResponse.json({ error: "Supplier cost and deposit percentage are invalid." }, { status: 400 });
    }

    const existing = await prisma.quote.findUnique({
      where: { id },
      include: { enquiry: { include: { customer: true } }, booking: true },
    });
    if (!existing) return NextResponse.json({ error: "Quote not found." }, { status: 404 });
    if (existing.status !== "DRAFT" && existing.status !== "SENT") {
      return NextResponse.json({ error: "Only draft or sent quotes can be edited." }, { status: 409 });
    }

    const depositMinor = Math.round(totalMinor * depositPercent / 100);
    const balanceMinor = totalMinor - depositMinor;
    const grossMarginMinor = totalMinor - supplierCostMinor;
    const notes = typeof body.notes === "string" ? body.notes.trim().slice(0, 5000) : null;

    const updated = await prisma.quote.update({
      where: { id },
      data: { currency: BOOKING_CURRENCY, totalMinor, depositMinor, balanceMinor, depositPercent, supplierCostMinor, grossMarginMinor, notes },
    });

    await writeAuditLog({
      actorUserId: auth.session?.user.id,
      action: "QUOTE_UPDATED",
      entityType: "Quote",
      entityId: id,
      metadata: { previousTotalMinor: existing.totalMinor, totalMinor, supplierCostMinor, depositPercent, emailedCustomer: emailCustomer },
    });

    let notificationQueued = false;
    if (emailCustomer && existing.status === "SENT") {
      const portalUrl = new URL("/account", (process.env.BETTER_AUTH_URL || process.env.URL || "https://rosesafarisafrica.com").replace(/\/+$/, "")).toString();
      try {
        await queueNotification({
          type: "QUOTE_UPDATED",
          recipientEmail: existing.enquiry.customer.email,
          recipientName: existing.enquiry.customer.name,
          subject: "Your Rose Safaris Africa quote has been updated",
          payload: {
            quoteId: id,
            totalFormatted: `${updated.currency} ${(updated.totalMinor / 100).toFixed(2)}`,
            depositFormatted: `${updated.currency} ${(updated.depositMinor / 100).toFixed(2)}`,
            portalUrl,
          },
        });
        notificationQueued = true;
      } catch (error) {
        console.error("Quote update notification queue error", error);
      }
    }

    return NextResponse.json({ quote: updated, notificationQueued });
  } catch (error) {
    console.error("Quote update error", error);
    return NextResponse.json({ error: "Unable to update quote." }, { status: 500 });
  }
}
