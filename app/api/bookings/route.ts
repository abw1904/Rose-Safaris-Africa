import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/require-admin";
import { writeAuditLog } from "@/lib/audit";
import { adminListParams, dateWhere } from "@/lib/admin-list-query";

function reference() {
  return `RSA-${new Date().getFullYear()}-${randomUUID().replace(/-/g, "").slice(0, 12).toUpperCase()}`;
}

export async function GET(request: Request) {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;
  try {
    const params = adminListParams(new URL(request.url));
    const where = { createdAt: dateWhere(params.from, params.to) };
    const orderBy = params.sort === "oldest" ? { createdAt: "asc" as const }
      : params.sort === "status" ? { status: "asc" as const }
      : params.sort === "name" ? { customer: { name: "asc" as const } }
      : { createdAt: "desc" as const };
    const [bookings, total] = await prisma.$transaction([
      prisma.booking.findMany({
        where,
        include: { customer: true, quote: true, payments: true, supplierCosts: true },
        orderBy,
        skip: params.skip,
        take: params.pageSize,
      }),
      prisma.booking.count({ where }),
    ]);
    return NextResponse.json({ bookings, pagination: { total, page: params.page, pageSize: params.pageSize, range: params.range, sort: params.sort } });
  } catch (error) {
    console.error("Booking list error", error);
    return NextResponse.json({ error: "Unable to load bookings." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;

  let quoteId = "";
  try {
    const body = await request.json();
    quoteId = typeof body.quoteId === "string" ? body.quoteId : "";
    if (!quoteId) return NextResponse.json({ error: "Quote ID is required." }, { status: 400 });

    const booking = await prisma.$transaction(async (tx) => {
      const quote = await tx.quote.findUnique({
        where: { id: quoteId },
        include: { enquiry: true, booking: true },
      });
      if (!quote) throw new Error("QUOTE_NOT_FOUND");
      if (quote.status !== "ACCEPTED") throw new Error("QUOTE_NOT_ACCEPTED");
      if (quote.expiresAt && quote.expiresAt.getTime() <= Date.now()) {
        throw new Error("QUOTE_EXPIRED");
      }
      if (quote.booking) return quote.booking;

      const created = await tx.booking.create({
        data: {
          reference: reference(),
          customerId: quote.enquiry.customerId,
          quoteId: quote.id,
          currency: quote.currency,
          totalMinor: quote.totalMinor,
          depositMinor: quote.depositMinor,
          balanceMinor: quote.balanceMinor,
          status: "PENDING",
          travelStart: quote.enquiry.startDate,
          travelEnd: quote.enquiry.endDate,
        },
      });

      await tx.journeyEnquiry.update({
        where: { id: quote.enquiryId },
        data: { status: "CONVERTED" },
      });
      return created;
    });

    await writeAuditLog({ actorUserId: auth.session?.user.id, action: "BOOKING_CREATED", entityType: "Booking", entityId: booking.id, metadata: { quoteId: booking.quoteId, reference: booking.reference } });
    return NextResponse.json({ booking }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "QUOTE_NOT_FOUND") return NextResponse.json({ error: "Quote not found." }, { status: 404 });
    if (message === "QUOTE_NOT_ACCEPTED") return NextResponse.json({ error: "Only accepted quotes can become bookings." }, { status: 400 });
    if (message === "QUOTE_EXPIRED") return NextResponse.json({ error: "This quote has expired." }, { status: 409 });

    // A concurrent request may have created the booking first because quoteId is unique.
    if (typeof error === "object" && error !== null && "code" in error && (error as { code?: string }).code === "P2002") {
      const existing = await prisma.booking.findUnique({ where: { quoteId } });
      if (existing) return NextResponse.json({ booking: existing });
    }

    console.error("Booking creation error", error);
    return NextResponse.json({ error: "Unable to create booking." }, { status: 500 });
  }
}
