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

    const result = await prisma.$transaction(async (tx) => {
      const cost = await tx.supplierCost.findUnique({
        where: { id },
        include: { booking: true, supplier: true },
      });

      if (!cost) return { kind: "NOT_FOUND" as const };

      const data: { status?: Status; dueDate?: Date | null } = {};

      if (typeof body.status === "string") {
        if (!statuses.includes(body.status as Status)) {
          return { kind: "INVALID_STATUS" as const };
        }
        const nextStatus = body.status as Status;
        if (!allowedTransitions[cost.status].includes(nextStatus)) {
          return { kind: "INVALID_TRANSITION" as const, current: cost.status, nextStatus };
        }
        data.status = nextStatus;
      }

      if (body.dueDate === null || body.dueDate === "") {
        data.dueDate = null;
      } else if (typeof body.dueDate === "string") {
        const dueDate = new Date(body.dueDate);
        if (Number.isNaN(dueDate.getTime())) {
          return { kind: "INVALID_DATE" as const };
        }
        data.dueDate = dueDate;
      }

      if (!Object.keys(data).length) return { kind: "NO_CHANGES" as const };

      const updated = await tx.supplierCost.update({
        where: { id },
        data,
        include: { supplier: true },
      });

      const costs = await tx.supplierCost.findMany({
        where: { bookingId: cost.bookingId },
        select: { amountMinor: true, status: true, currency: true },
      });

      return {
        kind: "UPDATED" as const,
        cost,
        updated,
        data,
        totalSupplierCostMinor: costs
          .filter((item) => item.status !== "CANCELLED" && item.currency === cost.booking.currency)
          .reduce((sum, item) => sum + item.amountMinor, 0),
      };
    }, { isolationLevel: "Serializable" });

    if (result.kind === "NOT_FOUND") return NextResponse.json({ error: "Supplier cost not found." }, { status: 404 });
    if (result.kind === "INVALID_STATUS") return NextResponse.json({ error: "Invalid supplier cost status." }, { status: 400 });
    if (result.kind === "INVALID_DATE") return NextResponse.json({ error: "Invalid due date." }, { status: 400 });
    if (result.kind === "NO_CHANGES") return NextResponse.json({ error: "No valid changes supplied." }, { status: 400 });
    if (result.kind === "INVALID_TRANSITION") {
      return NextResponse.json(
        { error: "This supplier cost cannot move from " + result.current.toLowerCase() + " to " + result.nextStatus.toLowerCase() + "." },
        { status: 400 },
      );
    }

    await writeAuditLog({
      actorUserId: auth.session?.user.id,
      action: "SUPPLIER_COST_UPDATED",
      entityType: "SupplierCost",
      entityId: result.cost.id,
      metadata: {
        bookingId: result.cost.bookingId,
        supplierId: result.cost.supplierId,
        description: result.cost.description,
        amountMinor: result.cost.amountMinor,
        currency: result.cost.currency,
        fromStatus: result.cost.status,
        toStatus: result.data.status ?? result.cost.status,
        dueDate: result.data.dueDate === undefined ? result.cost.dueDate?.toISOString() ?? null : result.data.dueDate?.toISOString() ?? null,
      },
    });

    return NextResponse.json({ cost: result.updated, totalSupplierCostMinor: result.totalSupplierCostMinor });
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
    const result = await prisma.$transaction(async (tx) => {
      const cost = await tx.supplierCost.findUnique({ where: { id } });
      if (!cost) return { kind: "NOT_FOUND" as const };
      if (cost.status === "PAID") return { kind: "PAID" as const };

      const updated = await tx.supplierCost.update({
        where: { id },
        data: { status: "CANCELLED" },
        include: { supplier: true },
      });
      return { kind: "CANCELLED" as const, cost, updated };
    }, { isolationLevel: "Serializable" });

    if (result.kind === "NOT_FOUND") return NextResponse.json({ error: "Supplier cost not found." }, { status: 404 });
    if (result.kind === "PAID") return NextResponse.json({ error: "Paid supplier costs cannot be deleted." }, { status: 400 });

    await writeAuditLog({
      actorUserId: auth.session?.user.id,
      action: "SUPPLIER_COST_CANCELLED",
      entityType: "SupplierCost",
      entityId: result.cost.id,
      metadata: {
        bookingId: result.cost.bookingId,
        supplierId: result.cost.supplierId,
        description: result.cost.description,
        amountMinor: result.cost.amountMinor,
        currency: result.cost.currency,
        fromStatus: result.cost.status,
        toStatus: "CANCELLED",
      },
    });

    return NextResponse.json({ cost: result.updated });
  } catch (error) {
    console.error("Supplier cost cancellation error", error);
    return NextResponse.json({ error: "Unable to cancel supplier cost." }, { status: 500 });
  }
}
