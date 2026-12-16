import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { writeAuditLog } from "@/lib/audit";
import { queueNotification } from "@/lib/notifications";
import { CURRENT_CANCELLATION_POLICY_VERSION } from "@/lib/policies";
import { enforceRateLimit, requestIp } from "@/lib/rate-limit";

export async function POST(request: Request) {
  const limit = await enforceRateLimit(`customer-cancellation:${requestIp(request)}`, 5, 60);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many cancellation requests. Please try again shortly." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfter) } },
    );
  }

  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Please sign in." }, { status: 401 });

  try {
    const body = await request.json().catch(() => ({}));
    const bookingId = typeof body?.bookingId === "string" ? body.bookingId : "";
    const reason = typeof body?.reason === "string" ? body.reason.trim().slice(0, 2000) : null;
    if (!bookingId) return NextResponse.json({ error: "Booking ID is required." }, { status: 400 });

    const customer = await prisma.customer.findFirst({
      where: {
        OR: [
          { userId: session.user.id },
          { userId: null, email: session.user.email },
        ],
      },
      orderBy: { userId: "desc" },
    });
    if (!customer) return NextResponse.json({ error: "Customer profile not found." }, { status: 404 });

    const result = await prisma.$transaction(async (tx) => {
      const booking = await tx.booking.findFirst({
        where: { id: bookingId, customerId: customer.id },
        include: {
          customer: true,
          cancellationRequests: {
            where: { status: { in: ["REQUESTED", "UNDER_REVIEW"] } },
            take: 1,
          },
        },
      });

      if (!booking) throw new Error("BOOKING_NOT_FOUND");
      if (booking.status === "COMPLETED" || booking.status === "CANCELLED") throw new Error("BOOKING_NOT_ELIGIBLE");
      if (booking.cancellationRequests.length) throw new Error("CANCELLATION_IN_PROGRESS");

      const cancellation = await tx.cancellationRequest.create({
        data: {
          bookingId,
          reason,
          policyVersion: CURRENT_CANCELLATION_POLICY_VERSION,
        },
      });

      return { booking, cancellation };
    }, { isolationLevel: "Serializable" });

    await writeAuditLog({
      actorUserId: session.user.id,
      action: "CANCELLATION_REQUESTED",
      entityType: "CancellationRequest",
      entityId: result.cancellation.id,
      metadata: {
        bookingId,
        bookingReference: result.booking.reference,
        policyVersion: CURRENT_CANCELLATION_POLICY_VERSION,
      },
    }).catch((error) => {
      console.error("Cancellation audit log error", error);
    });

    const baseUrl = process.env.BETTER_AUTH_URL || process.env.URL || "";
    await queueNotification({
      type: "CANCELLATION_REQUESTED",
      recipientEmail: result.booking.customer.email,
      recipientName: result.booking.customer.name,
      subject: "Rose Safaris Africa cancellation request received for " + result.booking.reference,
      payload: {
        bookingReference: result.booking.reference,
        portalUrl: baseUrl + "/account",
        policyVersion: CURRENT_CANCELLATION_POLICY_VERSION,
      },
      dedupeKey: "CANCELLATION_REQUESTED:" + result.cancellation.id,
    }).catch(error => console.error("Cancellation notification queue error", error));

    return NextResponse.json({ cancellation: result.cancellation }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "BOOKING_NOT_FOUND") return NextResponse.json({ error: "Booking not found." }, { status: 404 });
    if (message === "BOOKING_NOT_ELIGIBLE" || message === "CANCELLATION_IN_PROGRESS") {
      return NextResponse.json({ error: "This booking is not eligible for a new cancellation request." }, { status: 409 });
    }
    if (typeof error === "object" && error !== null && "code" in error && (error as { code?: string }).code === "P2034") {
      return NextResponse.json({ error: "A cancellation request is already being processed. Please refresh and try again." }, { status: 409 });
    }
    console.error("Cancellation request error", error);
    return NextResponse.json({ error: "Unable to submit cancellation request." }, { status: 500 });
  }
}