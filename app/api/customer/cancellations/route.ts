import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { writeAuditLog } from "@/lib/audit";
import { queueNotification } from "@/lib/notifications";
import { CURRENT_CANCELLATION_POLICY_VERSION } from "@/lib/policies";

export async function POST(request: Request) {
 const session = await auth.api.getSession({ headers: await headers() });
 if (!session) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
 try {
  const body = await request.json().catch(() => ({}));
  const bookingId = typeof body?.bookingId === "string" ? body.bookingId : "";
  const reason = typeof body?.reason === "string" ? body.reason.trim().slice(0, 2000) : null;
  if (!bookingId) return NextResponse.json({ error: "Booking ID is required." }, { status: 400 });
  const customer = await prisma.customer.findFirst({ where: { OR: [{ userId: session.user.id }, { email: session.user.email }] } });
  if (!customer) return NextResponse.json({ error: "Customer profile not found." }, { status: 404 });
  const booking = await prisma.booking.findFirst({ where: { id: bookingId, customerId: customer.id }, include: { customer: true, cancellationRequests: { where: { status: { in: ["REQUESTED", "UNDER_REVIEW"] } }, take: 1 } } });
  if (!booking) return NextResponse.json({ error: "Booking not found." }, { status: 404 });
  if (booking.status === "COMPLETED" || booking.status === "CANCELLED") return NextResponse.json({ error: "This booking is not eligible for a new cancellation request." }, { status: 409 });
  if (booking.cancellationRequests.length) return NextResponse.json({ error: "A cancellation request is already under review." }, { status: 409 });
  const cancellation = await prisma.cancellationRequest.create({ data: { bookingId, reason, policyVersion: CURRENT_CANCELLATION_POLICY_VERSION } });
  await writeAuditLog({ actorUserId: session.user.id, action: "CANCELLATION_REQUESTED", entityType: "CancellationRequest", entityId: cancellation.id, metadata: { bookingId, bookingReference: booking.reference, policyVersion: CURRENT_CANCELLATION_POLICY_VERSION } });
  const baseUrl = process.env.BETTER_AUTH_URL || process.env.URL || "";
  await queueNotification({ type: "CANCELLATION_REQUESTED", recipientEmail: booking.customer.email, recipientName: booking.customer.name, subject: "Rose Safaris Africa cancellation request received for " + booking.reference, payload: { bookingReference: booking.reference, portalUrl: baseUrl + "/account", policyVersion: CURRENT_CANCELLATION_POLICY_VERSION }, dedupeKey: "CANCELLATION_REQUESTED:" + cancellation.id }).catch(error => console.error("Cancellation notification queue error", error));
  return NextResponse.json({ cancellation }, { status: 201 });
 } catch (error) { console.error("Cancellation request error", error); return NextResponse.json({ error: "Unable to submit cancellation request." }, { status: 500 }); }
}