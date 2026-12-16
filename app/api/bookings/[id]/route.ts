import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/require-admin";
import { writeAuditLog } from "@/lib/audit";
import { queueNotification } from "@/lib/notifications";
import { CANCELLATION_POLICY_PATH, CURRENT_CANCELLATION_POLICY_VERSION, CURRENT_TERMS_VERSION, TERMS_PATH } from "@/lib/policies";

const STATUSES = ["PENDING", "CONFIRMED", "IN_PROGRESS", "COMPLETED", "CANCELLED"] as const;
type Status = (typeof STATUSES)[number];

function isStatus(value: unknown): value is Status {
  return typeof value === "string" && STATUSES.includes(value as Status);
}

function transitionAllowed(current: Status, next: Status, balanceMinor: number) {
  if (next === current) return true;
  if (next === "CONFIRMED") return balanceMinor === 0 && (current === "PENDING" || current === "CANCELLED");
  if (next === "IN_PROGRESS") return current === "CONFIRMED";
  if (next === "COMPLETED") return current === "IN_PROGRESS";
  if (next === "CANCELLED") return current !== "COMPLETED";
  if (next === "PENDING") return current === "CANCELLED";
  return false;
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;

  const { id } = await params;
  if (!id) return NextResponse.json({ error: "Booking ID is required." }, { status: 400 });

  try {
    const body = await request.json();
    const nextStatus = body?.status;
    const cancellationMessage = typeof body?.cancellationMessage === "string" ? body.cancellationMessage.trim().slice(0, 2000) : "";
    if (!isStatus(nextStatus)) return NextResponse.json({ error: "Invalid booking status." }, { status: 400 });

    const result = await prisma.$transaction(async (tx) => {
      const booking = await tx.booking.findUnique({
        where: { id },
        select: {
          id: true,
          reference: true,
          status: true,
          balanceMinor: true,
          customer: { select: { name: true, email: true } },
          payments: { where: { status: "PAID" }, select: { amountMinor: true } },
        },
      });
      if (!booking) return { kind: "NOT_FOUND" as const };

      const current = booking.status as Status;
      const paidMinor = booking.payments.reduce((sum, payment) => sum + payment.amountMinor, 0);
      if (nextStatus === "CANCELLED" && paidMinor > 0) {
        return {
          kind: "PAID_CANCELLATION_WORKFLOW_REQUIRED" as const,
          current,
          paidMinor,
          reference: booking.reference,
        };
      }

      if (!transitionAllowed(current, nextStatus, booking.balanceMinor)) {
        return { kind: "REJECTED" as const, current, balanceMinor: booking.balanceMinor, reference: booking.reference };
      }

      const updated = await tx.booking.update({ where: { id }, data: { status: nextStatus } });
      return { kind: "UPDATED" as const, booking, updated };
    }, { isolationLevel: "Serializable" });

    if (result.kind === "NOT_FOUND") return NextResponse.json({ error: "Booking not found." }, { status: 404 });
    if (result.kind === "PAID_CANCELLATION_WORKFLOW_REQUIRED") {
      return NextResponse.json(
        { error: "Paid bookings must be cancelled through the customer cancellation review and refund workflow." },
        { status: 409 },
      );
    }

    if (result.kind === "REJECTED") {
      if (nextStatus === "CONFIRMED" && result.balanceMinor > 0) {
        return NextResponse.json({ error: "A booking can only be confirmed after the customer balance is fully paid." }, { status: 409 });
      }
      return NextResponse.json({ error: "Cannot move booking from " + result.current + " to " + nextStatus + "." }, { status: 409 });
    }

    const { booking, updated } = result;
    await writeAuditLog({
      actorUserId: auth.session?.user.id,
      action: "BOOKING_STATUS_CHANGED",
      entityType: "Booking",
      entityId: id,
      metadata: { reference: booking.reference, from: booking.status, to: nextStatus },
    });

    const baseUrl = process.env.BETTER_AUTH_URL || process.env.URL || "";
    const policyVersion = `${CURRENT_TERMS_VERSION} / ${CURRENT_CANCELLATION_POLICY_VERSION}`;
    await queueNotification({
      type: nextStatus === "CANCELLED" ? "CANCELLATION_DECISION" : "BOOKING_STATUS_UPDATED",
      recipientEmail: booking.customer.email,
      recipientName: booking.customer.name,
      subject: nextStatus === "CANCELLED" ? `Your Rose Safaris Africa journey ${booking.reference} has been cancelled` : `Rose Safaris Africa booking ${booking.reference} status update`,
      payload: {
        bookingReference: booking.reference,
        status: nextStatus,
        ...(nextStatus === "CANCELLED" && cancellationMessage ? { message: cancellationMessage } : {}),
        portalUrl: `${baseUrl}/account`,
        termsUrl: `${baseUrl}${TERMS_PATH}`,
        cancellationUrl: `${baseUrl}${CANCELLATION_POLICY_PATH}`,
        policyVersion,
      },
      dedupeKey: `BOOKING_STATUS:${id}:${nextStatus}:${updated.updatedAt.toISOString()}`,
    }).catch((error) => console.error("Booking status notification queue error", error));

    return NextResponse.json({ booking: updated });
  } catch (error) {
    console.error("Booking status update error", error);
    return NextResponse.json({ error: "Unable to update booking status." }, { status: 500 });
  }
}