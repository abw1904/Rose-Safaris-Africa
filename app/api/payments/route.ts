import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/require-admin";

export async function GET() {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;
  try {
    const payments = await prisma.payment.findMany({
      include: { booking: { include: { customer: true } } },
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json({ payments });
  } catch (error) {
    console.error("Payment list error", error);
    return NextResponse.json({ error: "Unable to load payments." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;
  try {
    const body = await request.json();
    const bookingId = typeof body.bookingId === "string" ? body.bookingId : "";
    const amountMinor = Number(body.amountMinor);
    const method = body.method === "CARD" ? "CARD" : body.method === "BANK_TRANSFER" ? "BANK_TRANSFER" : null;
    const status = body.status === "PAID" ? "PAID" : "PENDING";
    const transactionId = typeof body.transactionId === "string" ? body.transactionId.trim() : undefined;

    if (!bookingId || !Number.isInteger(amountMinor) || amountMinor <= 0 || !method) {
      return NextResponse.json({ error: "Booking, positive amount and payment method are required." }, { status: 400 });
    }

    const booking = await prisma.booking.findUnique({ where: { id: bookingId } });
    if (!booking) return NextResponse.json({ error: "Booking not found." }, { status: 404 });

    const paid = await prisma.payment.aggregate({
      where: { bookingId, status: "PAID" },
      _sum: { amountMinor: true },
    });
    const alreadyPaid = paid._sum.amountMinor ?? 0;
    if (status === "PAID" && alreadyPaid + amountMinor > booking.totalMinor) {
      return NextResponse.json({ error: "Payment exceeds the booking balance." }, { status: 400 });
    }

    const payment = await prisma.payment.create({
      data: {
        bookingId, amountMinor, currency: booking.currency, method, status, transactionId,
        receivedAt: status === "PAID" ? new Date() : undefined,
      },
    });

    const newPaid = status === "PAID" ? alreadyPaid + amountMinor : alreadyPaid;
    const remaining = Math.max(booking.totalMinor - newPaid, 0);
    await prisma.booking.update({
      where: { id: bookingId },
      data: { balanceMinor: remaining, status: newPaid >= booking.totalMinor ? "CONFIRMED" : booking.status },
    });

    return NextResponse.json({ payment, paidMinor: newPaid, remainingMinor: remaining }, { status: 201 });
  } catch (error) {
    console.error("Payment creation error", error);
    return NextResponse.json({ error: "Unable to record payment." }, { status: 500 });
  }
}
