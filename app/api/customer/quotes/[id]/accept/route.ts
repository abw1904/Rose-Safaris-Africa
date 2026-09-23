import { randomUUID } from "node:crypto";
import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { queueNotification } from "@/lib/notifications";
import { writeAuditLog } from "@/lib/audit";
import { CANCELLATION_POLICY_PATH, CURRENT_CANCELLATION_POLICY_VERSION, CURRENT_TERMS_VERSION, TERMS_PATH } from "@/lib/policies";
import { BOOKING_CURRENCY } from "@/lib/currency";
import { enforceRateLimit, requestIp } from "@/lib/rate-limit";
import { enforceRateLimit, requestIp } from "@/lib/rate-limit";

function reference() {
  return `RSA-${new Date().getFullYear()}-${randomUUID().replace(/-/g, "").slice(0, 12).toUpperCase()}`;
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const limit = await enforceRateLimit(`quote-acceptance:${requestIp(request)}`, 10, 60);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many quote acceptance attempts. Please try again shortly." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfter) } },
    );
  }

  const body = await request.json().catch(() => ({}));
  if (body?.termsAccepted !== true) return NextResponse.json({ error: "You must agree to the Rose Safaris Africa Terms & Conditions and Cancellation & Refund Policy before creating a booking." }, { status: 400 });
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Please sign in to accept this quote." }, { status: 401 });
  let id = "";
  try {
    ({ id } = await context.params);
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
      if (quote.currency !== BOOKING_CURRENCY) throw new Error("UNSUPPORTED_CURRENCY");
      if (
        quote.totalMinor <= 0 ||
        quote.depositMinor <= 0 ||
        quote.balanceMinor < 0 ||
        quote.depositMinor + quote.balanceMinor !== quote.totalMinor
      ) {
        throw new Error("INVALID_QUOTE_TOTALS");
      }
      const acceptedAt = new Date();
      const accepted = await tx.quote.update({
        where: { id },
        data: {
          status: "ACCEPTED",
          acceptedAt,
          acceptedByUserId: session.user.id,
          acceptedTermsVersion: CURRENT_TERMS_VERSION,
          acceptedCancellationPolicyVersion: CURRENT_CANCELLATION_POLICY_VERSION,
          acceptanceSource: "CUSTOMER_PORTAL_QUOTE_ACCEPTANCE",
        },
      });
      const booking = await tx.booking.create({
        data: { reference: reference(), customerId: quote.enquiry.customerId, quoteId: quote.id, currency: quote.currency, totalMinor: quote.totalMinor, depositMinor: quote.depositMinor, balanceMinor: quote.balanceMinor, status: "PENDING", travelStart: quote.enquiry.startDate, travelEnd: quote.enquiry.endDate },
      });
      await tx.journeyEnquiry.update({ where: { id: quote.enquiryId }, data: { status: "CONVERTED" } });
      return { quote: accepted, booking };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    const forwardedFor = request.headers.get("x-forwarded-for");
    const ipAddress = forwardedFor?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || null;
    const baseUrl = process.env.BETTER_AUTH_URL || process.env.URL || "";
    const portalUrl = `${baseUrl}/account`;
    await queueNotification({ type: "QUOTE_ACCEPTED", recipientEmail: session.user.email, recipientName: session.user.name, subject: "Your Rose Safaris Africa booking is ready", payload: { bookingReference: result.booking.reference, portalUrl, termsUrl: `${baseUrl}${TERMS_PATH}`, cancellationUrl: `${baseUrl}${CANCELLATION_POLICY_PATH}`, policyVersion: `Terms ${CURRENT_TERMS_VERSION}; Cancellation ${CURRENT_CANCELLATION_POLICY_VERSION}` }, dedupeKey: `QUOTE_ACCEPTED:${result.quote.id}` }).catch((error) => { console.error("Quote acceptance notification queue error", error); });
    await writeAuditLog({ actorUserId: session.user.id, action: "CUSTOMER_QUOTE_ACCEPTED", entityType: "Quote", entityId: result.quote.id, ipAddress, metadata: { bookingId: result.booking.id, termsVersion: result.quote.acceptedTermsVersion, cancellationPolicyVersion: result.quote.acceptedCancellationPolicyVersion, acceptedAt: result.quote.acceptedAt?.toISOString() ?? null, acceptanceSource: result.quote.acceptanceSource } });
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "QUOTE_NOT_FOUND") return NextResponse.json({ error: "Quote not found." }, { status: 404 });
    if (message === "FORBIDDEN") return NextResponse.json({ error: "This quote is not associated with your account." }, { status: 403 });
    if (message === "QUOTE_NOT_OPEN") return NextResponse.json({ error: "This quote is no longer awaiting your decision." }, { status: 409 });
    if (message === "QUOTE_EXPIRED") return NextResponse.json({ error: "This quote has expired." }, { status: 409 });
    if (message === "ALREADY_BOOKED") return NextResponse.json({ error: "This quote has already been converted into a booking." }, { status: 409 });
    if (message === "UNSUPPORTED_CURRENCY") return NextResponse.json({ error: "This quote cannot be converted because it is not denominated in USD." }, { status: 409 });
    if (message === "INVALID_QUOTE_TOTALS") return NextResponse.json({ error: "This quote contains inconsistent commercial totals and cannot be converted safely." }, { status: 409 });
    if (typeof error === "object" && error !== null && "code" in error && (error as { code?: string }).code === "P2002") {
      const existing = await prisma.booking.findUnique({ where: { quoteId: id } });
      if (existing) {
        if (existing.customerId !== (await prisma.customer.findFirst({ where: { userId: session.user.id }, select: { id: true } }))?.id) {
          return NextResponse.json({ error: "This quote has already been converted into a booking." }, { status: 409 });
        }
        return NextResponse.json({ booking: existing, alreadyAccepted: true }, { status: 200 });
      }
    }
    if (typeof error === "object" && error !== null && "code" in error && (error as { code?: string }).code === "P2034") {
      return NextResponse.json({ error: "This quote is being processed. Please refresh and try again." }, { status: 409 });
    }
    console.error("Customer quote acceptance error", error);
    return NextResponse.json({ error: "Unable to confirm this booking." }, { status: 500 });
  }
}
