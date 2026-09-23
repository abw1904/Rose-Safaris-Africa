import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/require-admin";
import { writeAuditLog } from "@/lib/audit";

export async function POST(request: Request) {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;
  try {
    const body = await request.json();
    const bookingId = typeof body.bookingId === "string" ? body.bookingId : "";
    const supplierId = typeof body.supplierId === "string" ? body.supplierId : "";
    const description = typeof body.description === "string" ? body.description.trim() : "";
    const amountMinor = Number(body.amountMinor);
    const currency = typeof body.currency === "string" ? body.currency.toUpperCase() : "USD";
    const dueDate = body.dueDate ? new Date(body.dueDate) : null;

    if (!bookingId || !supplierId || !description || !Number.isInteger(amountMinor) || amountMinor <= 0 || (dueDate && Number.isNaN(dueDate.getTime()))) {
      return NextResponse.json({ error: "Booking, supplier, description and a positive whole-unit amount are required." }, { status: 400 });
    }

    const [booking, supplier] = await Promise.all([
      prisma.booking.findUnique({ where: { id: bookingId } }),
      prisma.supplier.findUnique({ where: { id: supplierId } }),
    ]);
    if (!booking) return NextResponse.json({ error: "Booking not found." }, { status: 404 });
    if (!supplier) return NextResponse.json({ error: "Supplier not found." }, { status: 404 });
    if (currency !== booking.currency) return NextResponse.json({ error: "Supplier cost currency must match the booking currency." }, { status: 400 });

    const cost = await prisma.supplierCost.create({
      data: { bookingId, supplierId, description, amountMinor, currency, status: "ESTIMATED", dueDate },
      include: { supplier: true },
    });

    const costs = await prisma.supplierCost.aggregate({
      where: { bookingId, status: { not: "CANCELLED" } },
      _sum: { amountMinor: true },
    });

    await writeAuditLog({
      actorUserId: auth.session?.user.id,
      action: "SUPPLIER_COST_CREATED",
      entityType: "SupplierCost",
      entityId: cost.id,
      metadata: {
        bookingId,
        supplierId,
        description,
        amountMinor,
        currency,
        status: "ESTIMATED",
        dueDate: dueDate?.toISOString() ?? null,
      },
    });

    return NextResponse.json({ cost, totalSupplierCostMinor: costs._sum.amountMinor ?? 0 }, { status: 201 });
  } catch (error) {
    console.error("Supplier cost creation error", error);
    return NextResponse.json({ error: "Unable to add supplier cost." }, { status: 500 });
  }
}

export async function GET(request: Request) {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;
  try {
    const bookingId = new URL(request.url).searchParams.get("bookingId");
    if (!bookingId) return NextResponse.json({ error: "Booking ID is required." }, { status: 400 });

    const costs = await prisma.supplierCost.findMany({
      where: { bookingId },
      include: { supplier: true },
      orderBy: { createdAt: "desc" },
    });

    const total = costs.filter(c => c.status !== "CANCELLED").reduce((sum, c) => sum + c.amountMinor, 0);
    const currencies = [...new Set(costs.map((c) => c.currency))];
    return NextResponse.json({
      costs,
      totalSupplierCostMinor: total,
      currencyIntegrity: currencies.length <= 1,
      currencies,
    });
  } catch (error) {
    console.error("Supplier cost list error", error);
    return NextResponse.json({ error: "Unable to load supplier costs." }, { status: 500 });
  }
}
