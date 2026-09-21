import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const reference = typeof body.reference === "string" ? body.reference.trim().toUpperCase() : "";
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";

    if (!reference || !email) {
      return NextResponse.json({ error: "Booking reference and email are required." }, { status: 400 });
    }

    const booking = await prisma.booking.findFirst({
      where: { reference, customer: { email } },
      select: {
        reference: true,
        currency: true,
        totalMinor: true,
        depositMinor: true,
        balanceMinor: true,
        status: true,
        travelStart: true,
        travelEnd: true,
        customer: { select: { name: true, email: true } },
        payments: {
          where: { status: { in: ["PAID", "PARTIALLY_REFUNDED"] } },
          select: { amountMinor: true, currency: true, status: true, receivedAt: true },
          orderBy: { createdAt: "desc" },
        },
        itinerary: {
          select: {
            title: true,
            notes: true,
            days: {
              orderBy: { dayNumber: "asc" },
              select: { dayNumber: true, date: true, title: true, description: true, location: true },
            },
          },
        },
      },
    });

    if (!booking) return NextResponse.json({ error: "Booking not found." }, { status: 404 });

    return NextResponse.json({ booking });
  } catch (error) {
    console.error("Customer booking lookup error", error);
    return NextResponse.json({ error: "Unable to load booking." }, { status: 500 });
  }
}
