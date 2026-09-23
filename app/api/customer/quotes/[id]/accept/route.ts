import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { queueNotification } from "@/lib/notifications";
import { writeAuditLog } from "@/lib/audit";
import { CANCELLATION_POLICY_PATH, CURRENT_CANCELLATION_POLICY_VERSION, CURRENT_TERMS_VERSION, TERMS_PATH } from "@/lib/policies";

function reference() {
  return `RSA-${new Date().getFullYear()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const body = await request.json().catch(() => ({}));
  if (body?.termsAccepted !== true) return NextResponse.json({ error: "You must agree to the Rose Safaris Africa Terms & Conditions and Cancellation & Refund Policy before creating a booking." }, { status: 400 });
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Please sign in to accept this quote." }, { status: 401 });
  try {
    const { id } = await context.params;
    const result = await prisma.$transaction(async (tx) => {
      const quote = await tx.quote.findUnique({ where: { id }, include: { enquiry: { include: { customer: true } }, booking: true } });
      if (!quote) throw new Error("QUOTE_NOT_FOUND");
      if (quote.enquiry.customer.userId !== session.user.id) throw new Error("FORBIDDEN");
      if (quote.status !== "SENT") throw new Error("QUOTE_NOT_OPEN");
      if (quote.expiresAt && quote.expiresAt.getTime() <= Date.now()) {
        await tx.quote.update({ where: { id }, data: { status: "EXPIRED" } });
        throw new Error("QUOTE_EXPIRED");
      }
      if (quote.booking) throw new Error("ALREADY_BOOKED");
      const accepted = await tx.quote.update({ where: { id }, data: { status: "ACCEPTED" } });
      const booking = await tx.booking.create({
        data: { reference: reference(), customerId: quote.enquiry.customerId, quoteId: quote.id, currency: quote.currency, totalMinor: quote.totalMinor, depositMinor: quote.depositMinor, balanceMinor: quote.balanceMinor, status: "PENDING", travelStart: quote.enquiry.startDate, travelEnd: quote.enquiry.endDate },
      });
      await tx.journeyEnquiry.update({ where: { id: quote.enquiryId }, data: { status: "CONVERTED" } });
      return { quote: accepted, booking };
    });
    const forwardedFor = request.headers.get("x-forwarded-for");
    const ipAddress = forwardedFor?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || null;
    const baseUrl = process.env.BETTER_AUTH_URL || process.env.URL || "";
    const portalUrl = `${baseUrl}/account`;
    await queueNotification({ type: "QUOTE_ACCEPTED", recipientEmail: session.user.email, recipientName: session.user.name, subject: "Your Rose Safaris Africa booking is ready", payload: { bookingReference: result.booking.reference, portalUrl, termsUrl: `${baseUrl}${TERMS_PATH}`, cancellationUrl: `${baseUrl}${CANCELLATION_POLICY_PATH}`, policyVersion: `Terms ${CURRENT_TERMS_VERSION}; Cancellation ${CURRENT_CANCELLATION_POLICY_VERSION}` }, dedupeKey: `QUOTE_ACCEPTED:${result.quote.id}` });
    await writeAuditLog({ actorUserId: session.user.id, action: "CUSTOMER_QUOTE_ACCEPTED", entityType: "Quote", entityId: result.quote.id, ipAddress, metadata: { bookingId: result.booking.id, termsVersion: CURRENT_TERMS_VERSION, cancellationPolicyVersion: CURRENT_CANCELLATION_POLICY_VERSION, acceptedAt: new Date().toISOString(), acceptanceSource: "CUSTOMER_PORTAL_QUOTE_ACCEPTANCE" } });
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "QUOTE_NOT_FOUND") return NextResponse.json({ error: "Quote not found." }, { status: 404 });
    if (message === "FORBIDDEN") return NextResponse.json({ error: "This quote is not associated with your account." }, { status: 403 });
    if (message === "QUOTE_NOT_OPEN") return NextResponse.json({ error: "This quote is no longer awaiting your decision." }, { status: 409 });
    if (message === "QUOTE_EXPIRED") return NextResponse.json({ error: "This quote has expired." }, { status: 409 });
    if (message === "ALREADY_BOOKED") return NextResponse.json({ error: "This quote has already been converted into a booking." }, { status: 409 });
    console.error("Customer quote acceptance error", error);
    return NextResponse.json({ error: "Unable to confirm this booking." }, { status: 500 });
  }
}
