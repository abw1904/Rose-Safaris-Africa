import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/require-admin";
import { writeAuditLog } from "@/lib/audit";

const statuses = ["ESTIMATED", "CONFIRMED", "PAID", "CANCELLED"] as const;
type Status = (typeof statuses)[number];

const allowedTransitions: Record<Status, Status[]> = {
  ESTIMATED: ["ESTIMATED", "CONFIRMED", "CANCELLED"],
  CONFIRMED: ["CONFIRMED", "PAID", "CANCELLED"],
  PAID: ["PAID"],
  CANCELLED: ["CANCELLED", "ESTIMATED"],
};

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;

  try {
    const { id } = await params;
    const body = await request.json();
    const cost = await prisma.supplierCost.findUnique({
      where: { id },
      include: { booking: true, supplier: true },
    });

    if (!cost) return NextResponse.json({ error: "Supplier cost not found." }, { status: 404 });

    const data: { status?: Status; dueDate?: Date | null } = {};

    if (typeof body.status === "string") {
      if (!statuses.includes(body.status as Status)) {
        return NextResponse.json({ error: "Invalid supplier cost status." }, { status: 400 });
      }
      const nextStatus = body.status as Status;
      if (!allowedTransitions[cost.status].includes(nextStatus)) {
        return NextResponse.json(
          { error: "This supplier cost cannot move from " + cost.status.toLowerCase() + " to " + nextStatus.toLowerCase() + "." },
          { status: 400 },
        );
      }
      data.status = nextStatus;
    }

    if (body.dueDate === null || body.dueDate === "") {
      data.dueDate = null;
    } else if (typeof body.dueDate === "string") {
      const dueDate = new Date(body.dueDate);
      if (Number.isNaN(dueDate.getTime())) {
        return NextResponse.json({ error: "Invalid due date." }, { status: 400 });
      }
      data.dueDate = dueDate;
    }

    if (!Object.keys(data).length) return NextResponse.json({ error: "No valid changes supplied." }, { status: 400 });

    const updated = await prisma.supplierCost.update({
      where: { id },
      data,
      include: { supplier: true },
    });

    const costs = await prisma.supplierCost.findMany({
      where: { bookingId: cost.bookingId },
      select: { amountMinor: true, status: true },
    });
    const totalSupplierCostMinor = costs.filter((item) => item.status !== "CANCELLED").reduce((sum, item) => sum + item.amountMinor, 0);

    await writeAuditLog({ actorUserId: auth.session?.user.id, action: "SUPPLIER_COST_UPDATED", entityType: "SupplierCost", entityId: cost.id, metadata: { bookingId: cost.bookingId, supplierId: cost.supplierId, description: cost.description, fromStatus: cost.status, toStatus: data.status ?? cost.status, dueDate: data.dueDate === undefined ? cost.dueDate?.toISOString() ?? null : data.dueDate?.toISOString() ?? null } });

    return NextResponse.json({ cost: updated, totalSupplierCostMinor });
  } catch (error) {
    console.error("Supplier cost update error", error);
    return NextResponse.json({ error: "Unable to update supplier cost." }, { status: 500 });
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;

  try {
    const { id } = await params;
    const cost = await prisma.supplierCost.findUnique({ where: { id } });

    if (!cost) return NextResponse.json({ error: "Supplier cost not found." }, { status: 404 });
    if (cost.status === "PAID") {
      return NextResponse.json({ error: "Paid supplier costs cannot be deleted." }, { status: 400 });
    }

    const updated = await prisma.supplierCost.update({
      where: { id },
      data: { status: "CANCELLED" },
      include: { supplier: true },
    });

    await writeAuditLog({ actorUserId: auth.session?.user.id, action: "SUPPLIER_COST_CANCELLED", entityType: "SupplierCost", entityId: cost.id, metadata: { bookingId: cost.bookingId, supplierId: cost.supplierId, description: cost.description, fromStatus: cost.status, toStatus: "CANCELLED" } });

    return NextResponse.json({ cost: updated });
  } catch (error) {
    console.error("Supplier cost cancellation error", error);
    return NextResponse.json({ error: "Unable to cancel supplier cost." }, { status: 500 });
  }
}
