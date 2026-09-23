import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/require-admin";
import { writeAuditLog } from "@/lib/audit";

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
    if (!isStatus(nextStatus)) return NextResponse.json({ error: "Invalid booking status." }, { status: 400 });

    const booking = await prisma.booking.findUnique({ where: { id }, select: { id: true, reference: true, status: true, balanceMinor: true } });
    if (!booking) return NextResponse.json({ error: "Booking not found." }, { status: 404 });

    const current = booking.status as Status;
    if (!transitionAllowed(current, nextStatus, booking.balanceMinor)) {
      if (nextStatus === "CONFIRMED" && booking.balanceMinor > 0) {
        return NextResponse.json({ error: "A booking can only be confirmed after the customer balance is fully paid." }, { status: 409 });
      }
      return NextResponse.json({ error: "Cannot move booking from " + current + " to " + nextStatus + "." }, { status: 409 });
    }

    const updated = await prisma.booking.update({ where: { id }, data: { status: nextStatus } });
    await writeAuditLog({ actorUserId: auth.session?.user.id, action: "BOOKING_STATUS_CHANGED", entityType: "Booking", entityId: id, metadata: { reference: booking.reference, from: current, to: nextStatus } });
    return NextResponse.json({ booking: updated });
  } catch (error) {
    console.error("Booking status update error", error);
    return NextResponse.json({ error: "Unable to update booking status." }, { status: 500 });
  }
}