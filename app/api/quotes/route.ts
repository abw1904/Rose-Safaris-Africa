import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/require-admin";
import { writeAuditLog } from "@/lib/audit";
import { BOOKING_CURRENCY } from "@/lib/currency";

export async function GET() {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;

  try {
    const quotes = await prisma.quote.findMany({
      include: { enquiry: { include: { customer: true } }, booking: true },
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json({ quotes });
  } catch (error) {
    console.error("Quote list error", error);
    return NextResponse.json({ error: "Unable to load quotes." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;

  try {
    const body = await request.json();
    const enquiryId = typeof body.enquiryId === "string" ? body.enquiryId : "";
    const totalMinor = Number(body.totalMinor);
    const supplierCostMinor = Number(body.supplierCostMinor ?? 0);
    const depositPercent = Number(body.depositPercent ?? 50);
    const currency = typeof body.currency === "string" ? body.currency.toUpperCase() : BOOKING_CURRENCY;

    if (currency !== BOOKING_CURRENCY) {
      return NextResponse.json({ error: `Quotes must be created in ${BOOKING_CURRENCY}.` }, { status: 400 });
    }

    if (!enquiryId || !Number.isInteger(totalMinor) || totalMinor <= 0) {
      return NextResponse.json({ error: "Enquiry and a positive total are required." }, { status: 400 });
    }
    if (!Number.isInteger(supplierCostMinor) || supplierCostMinor < 0 || !Number.isInteger(depositPercent) || depositPercent < 0 || depositPercent > 100) {
      return NextResponse.json({ error: "Supplier cost and deposit percentage are invalid." }, { status: 400 });
    }

    const enquiry = await prisma.journeyEnquiry.findUnique({ where: { id: enquiryId } });
    if (!enquiry) return NextResponse.json({ error: "Enquiry not found." }, { status: 404 });

    const expiresAt = body.expiresAt ? new Date(body.expiresAt) : undefined;
    if (expiresAt && Number.isNaN(expiresAt.getTime())) {
      return NextResponse.json({ error: "Quote expiry must be a valid date." }, { status: 400 });
    }

    const depositMinor = Math.round(totalMinor * depositPercent / 100);
    const balanceMinor = totalMinor - depositMinor;
    const grossMarginMinor = totalMinor - supplierCostMinor;

    const quote = await prisma.quote.create({
      data: {
        enquiryId,
        currency,
        totalMinor,
        depositMinor,
        balanceMinor,
        depositPercent,
        supplierCostMinor,
        grossMarginMinor,
        status: "DRAFT",
        expiresAt,
        notes: typeof body.notes === "string" ? body.notes.trim().slice(0, 5000) : undefined,
      },
    });

    await prisma.journeyEnquiry.update({ where: { id: enquiryId }, data: { status: "QUOTED" } });
    await writeAuditLog({ actorUserId: auth.session?.user.id, action: "QUOTE_CREATED", entityType: "Quote", entityId: quote.id, metadata: { enquiryId, totalMinor, currency } });
    return NextResponse.json({ quote }, { status: 201 });
  } catch (error) {
    console.error("Quote creation error", error);
    return NextResponse.json({ error: "Unable to create quote." }, { status: 500 });
  }
}
