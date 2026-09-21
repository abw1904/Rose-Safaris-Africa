import { NextResponse } from "next/server";
import { createHmac, timingSafeEqual } from "crypto";
import { prisma } from "@/lib/prisma";

function validSignature(payload: string, signature: string | null) {
  const secret = process.env.PAYSTACK_SECRET_KEY;
  if (!secret || !signature) return false;
  const expected = createHmac("sha512", secret).update(payload).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(request: Request) {
  const raw = await request.text();
  if (!validSignature(raw, request.headers.get("x-paystack-signature"))) {
    return NextResponse.json({ error: "Invalid webhook signature." }, { status: 401 });
  }

  try {
    const body = JSON.parse(raw);
    if (body?.event !== "charge.success") return NextResponse.json({ ok: true, ignored: true });

    const reference = typeof body?.data?.reference === "string" ? body.data.reference : "";
    const amountMinor = Number(body?.data?.amount);
    const currency = typeof body?.data?.currency === "string" ? body.data.currency : "";
    if (!reference || !Number.isInteger(amountMinor) || amountMinor <= 0 || !currency) {
      return NextResponse.json({ error: "Invalid payment event." }, { status: 400 });
    }

    const pending = await prisma.payment.findUnique({ where: { transactionId: reference } });
    if (!pending) return NextResponse.json({ error: "Payment reference not found." }, { status: 404 });
    if (pending.status === "PAID") return NextResponse.json({ ok: true, duplicate: true });
    if (pending.provider !== "PAYSTACK") return NextResponse.json({ error: "Payment provider mismatch." }, { status: 409 });
    if (pending.amountMinor !== amountMinor || pending.currency !== currency) {
      return NextResponse.json({ error: "Payment amount or currency mismatch." }, { status: 409 });
    }

    const booking = await prisma.booking.findUnique({ where: { id: pending.bookingId } });
    if (!booking) return NextResponse.json({ error: "Booking not found." }, { status: 404 });

    const paid = await prisma.payment.aggregate({
      where: { bookingId: booking.id, status: "PAID" },
      _sum: { amountMinor: true },
    });
    const alreadyPaid = paid._sum.amountMinor ?? 0;
    if (alreadyPaid + amountMinor > booking.totalMinor) {
      return NextResponse.json({ error: "Payment exceeds booking total." }, { status: 409 });
    }

    await prisma.$transaction([
      prisma.payment.update({ where: { id: pending.id }, data: { status: "PAID", receivedAt: new Date() } }),
      prisma.booking.update({
        where: { id: booking.id },
        data: {
          balanceMinor: Math.max(booking.totalMinor - alreadyPaid - amountMinor, 0),
          status: alreadyPaid + amountMinor >= booking.totalMinor ? "CONFIRMED" : booking.status,
        },
      }),
    ]);

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Paystack webhook error", error);
    return NextResponse.json({ error: "Unable to process payment event." }, { status: 500 });
  }
}
