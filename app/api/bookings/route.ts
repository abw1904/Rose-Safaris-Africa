import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/require-admin";

function reference() {
  return `RSA-${new Date().getFullYear()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
}

export async function GET() {
  try {
    const bookings = await prisma.booking.findMany({
      include: { customer: true, quote: true, payments: true, supplierCosts: true },
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json({ bookings });
  } catch (error) {
    console.error("Booking list error", error);
    return NextResponse.json({ error: "Unable to load bookings." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const quoteId = typeof body.quoteId === "string" ? body.quoteId : "";
    if (!quoteId) return NextResponse.json({ error: "Quote ID is required." }, { status: 400 });

    const quote = await prisma.quote.findUnique({
      where: { id: quoteId },
      include: { enquiry: true },
    });
    if (!quote) return NextResponse.json({ error: "Quote not found." }, { status: 404 });
    if (quote.status !== "ACCEPTED") return NextResponse.json({ error: "Only accepted quotes can become bookings." }, { status: 400 });

    const existing = await prisma.booking.findUnique({ where: { quoteId } });
    if (existing) return NextResponse.json({ booking: existing });

    const booking = await prisma.booking.create({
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

    await prisma.journeyEnquiry.update({ where: { id: quote.enquiryId }, data: { status: "CONVERTED" } });
    return NextResponse.json({ booking }, { status: 201 });
  } catch (error) {
    console.error("Booking creation error", error);
    return NextResponse.json({ error: "Unable to create booking." }, { status: 500 });
  }
}
