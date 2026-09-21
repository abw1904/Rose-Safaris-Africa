import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { headers } from "next/headers";

export async function POST() {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session) {
      return NextResponse.json({ error: "Please sign in to view your booking." }, { status: 401 });
    }

    // Bind an existing CRM customer to the authenticated account once, then
    // use the immutable user/customer relationship for subsequent lookups.
    const customer = await prisma.customer.findUnique({ where: { email: session.user.email } });
    if (customer && !customer.userId) {
      try {
        await prisma.customer.update({
          where: { id: customer.id },
          data: { userId: session.user.id },
        });
      } catch (error) {
        console.error("Customer account binding error", error);
      }
    }

    const booking = await prisma.booking.findFirst({
      where: { customer: { userId: session.user.id } },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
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

    if (!booking) {
      return NextResponse.json({ error: "No booking is associated with this account yet." }, { status: 404 });
    }

    return NextResponse.json({ booking });
  } catch (error) {
    console.error("Customer booking lookup error", error);
    return NextResponse.json({ error: "Unable to load booking." }, { status: 500 });
  }
}
