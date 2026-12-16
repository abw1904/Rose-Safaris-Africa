import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/require-admin";
import { writeAuditLog } from "@/lib/audit";

const statuses = ["REQUESTED", "CONFIRMED", "COMPLETED", "CANCELLED"] as const;
type Status = (typeof statuses)[number];

const allowedTransitions: Record<Status, Status[]> = {
  REQUESTED: ["REQUESTED", "CONFIRMED", "CANCELLED"],
  CONFIRMED: ["CONFIRMED", "COMPLETED", "CANCELLED"],
  COMPLETED: ["COMPLETED"],
  CANCELLED: ["CANCELLED", "REQUESTED"],
};

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;

  try {
    const { id } = await params;
    const body = await request.json();
    const assignment = await prisma.bookingAssignment.findUnique({
      where: { id },
      include: { booking: true, supplier: true },
    });

    if (!assignment) return NextResponse.json({ error: "Assignment not found." }, { status: 404 });

    const data: { status?: Status; title?: string; notes?: string | null } = {};

    if (typeof body.status === "string") {
      if (!statuses.includes(body.status as Status)) {
        return NextResponse.json({ error: "Invalid assignment status." }, { status: 400 });
      }

      const nextStatus = body.status as Status;
      const currentStatus = assignment.status as Status;

      if (!allowedTransitions[currentStatus].includes(nextStatus)) {
        return NextResponse.json(
          { error: "This assignment cannot move from " + currentStatus.toLowerCase() + " to " + nextStatus.toLowerCase() + "." },
          { status: 409 },
        );
      }

      if (nextStatus === "CONFIRMED" && !assignment.supplierId) {
        return NextResponse.json(
          { error: "An assignment must have a supplier before it can be confirmed." },
          { status: 409 },
        );
      }

      data.status = nextStatus;
    }

    if (typeof body.title === "string" && body.title.trim()) data.title = body.title.trim().slice(0, 200);
    if (typeof body.notes === "string") data.notes = body.notes.trim().slice(0, 5000) || null;

    if (!Object.keys(data).length) {
      return NextResponse.json({ error: "No valid changes supplied." }, { status: 400 });
    }

    const updated = await prisma.bookingAssignment.update({
      where: { id },
      data,
      include: { supplier: true, vehicle: true, driver: true, accommodation: true, activity: true },
    });

    if (data.status && data.status !== assignment.status) {
      await writeAuditLog({
        actorUserId: auth.session?.user.id,
        action: "BOOKING_ASSIGNMENT_STATUS_CHANGED",
        entityType: "BookingAssignment",
        entityId: assignment.id,
        metadata: {
          bookingId: assignment.bookingId,
          bookingReference: assignment.booking.reference,
          assignmentTitle: assignment.title,
          supplierId: assignment.supplierId,
          from: assignment.status,
          to: data.status,
        },
      });
    }

    return NextResponse.json({ assignment: updated });
  } catch (error) {
    console.error("Assignment update error", error);
    return NextResponse.json({ error: "Unable to update assignment." }, { status: 500 });
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;

  try {
    const { id } = await params;
    const assignment = await prisma.bookingAssignment.findUnique({
      where: { id },
      include: { booking: true },
    });

    if (!assignment) return NextResponse.json({ error: "Assignment not found." }, { status: 404 });
    if (assignment.status === "COMPLETED") {
      return NextResponse.json({ error: "Completed assignments cannot be deleted." }, { status: 409 });
    }

    await prisma.bookingAssignment.delete({ where: { id } });

    await writeAuditLog({
      actorUserId: auth.session?.user.id,
      action: "BOOKING_ASSIGNMENT_DELETED",
      entityType: "BookingAssignment",
      entityId: assignment.id,
      metadata: {
        bookingId: assignment.bookingId,
        bookingReference: assignment.booking.reference,
        assignmentTitle: assignment.title,
        supplierId: assignment.supplierId,
      },
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Assignment deletion error", error);
    return NextResponse.json({ error: "Unable to delete assignment." }, { status: 500 });
  }
}
