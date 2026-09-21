import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { createHmac, timingSafeEqual } from "crypto";

function validSignature(payload: string, signature: string | null) {
  const secret = process.env.PAYMENT_WEBHOOK_SECRET;
  if (!secret || !signature) return false;
  const expected = createHmac("sha256", secret).update(payload).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(request: Request) {
  const raw = await request.text();
  if (!validSignature(raw, request.headers.get("x-payment-signature"))) {
    return NextResponse.json({ error: "Invalid webhook signature." }, { status: 401 });
  }

  try {
    const body = JSON.parse(raw);
    const transactionId = typeof body.transactionId === "string" ? body.transactionId : "";
    const bookingReference = typeof body.bookingReference === "string" ? body.bookingReference : "";
    const amountMinor = Number(body.amountMinor);

    if (!transactionId || !bookingReference || !Number.isInteger(amountMinor) || amountMinor <= 0) {
      return NextResponse.json({ error: "Invalid payment event." }, { status: 400 });
    }

    const existing = await prisma.payment.findFirst({ where: { transactionId } });
    if (existing) return NextResponse.json({ ok: true, duplicate: true });

    const booking = await prisma.booking.findUnique({ where: { reference: bookingReference } });
    if (!booking) return NextResponse.json({ error: "Booking not found." }, { status: 404 });

    const paid = await prisma.payment.aggregate({ where: { bookingId: booking.id, status: "PAID" }, _sum: { amountMinor: true } });
    const alreadyPaid = paid._sum.amountMinor ?? 0;
    if (alreadyPaid + amountMinor > booking.totalMinor) {
      return NextResponse.json({ error: "Payment exceeds booking total." }, { status: 409 });
    }

    const payment = await prisma.payment.create({
      data: {
        bookingId: booking.id,
        amountMinor,
        currency: booking.currency,
        method: "CARD",
        status: "PAID",
        transactionId,
        receivedAt: new Date(),
      },
    });

    const newPaid = alreadyPaid + amountMinor;
    await prisma.booking.update({
      where: { id: booking.id },
      data: { balanceMinor: booking.totalMinor - newPaid, status: newPaid >= booking.totalMinor ? "CONFIRMED" : booking.status },
    });

    return NextResponse.json({ ok: true, paymentId: payment.id });
  } catch (error) {
    console.error("Payment webhook error", error);
    return NextResponse.json({ error: "Unable to process payment event." }, { status: 500 });
  }
}
