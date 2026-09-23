import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { settlePayment } from "@/lib/payment-settlement";
import { queueNotification } from "@/lib/notifications";
import { enforceRateLimit, requestIp } from "@/lib/rate-limit";

export async function GET(request: Request) {
  const limit = await enforceRateLimit(`payment-status:${requestIp(request)}`, 30, 60);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many payment status requests. Please try again shortly." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfter) } },
    );
  }

  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user?.email) {
    return NextResponse.json({ error: "You must be signed in." }, { status: 401 });
  }

  const reference = new URL(request.url).searchParams.get("reference")?.trim();
  if (!reference) {
    return NextResponse.json({ error: "Payment reference is required." }, { status: 400 });
  }

  try {
    const payment = await prisma.payment.findFirst({
      where: {
        transactionId: reference,
        booking: { customer: { email: session.user.email } },
      },
      include: { booking: true },
    });

    if (!payment) return NextResponse.json({ error: "Payment not found." }, { status: 404 });

    if (payment.status === "PENDING" && payment.provider === "PAYSTACK") {
      const secret = process.env.PAYSTACK_SECRET_KEY;
      if (secret) {
        const verifyResponse = await fetch("https://api.paystack.co/transaction/verify/" + encodeURIComponent(reference), {
          headers: { Authorization: `Bearer ${secret}` },
          cache: "no-store",
        });
        const verifyData = await verifyResponse.json();

        if (verifyResponse.ok && verifyData?.status && verifyData?.data?.reference === reference) {
          const gateway = verifyData.data;
          const successful = gateway.status === "success";
          const amountMatches = Number(gateway.amount) === payment.amountMinor;
          const currencyMatches = String(gateway.currency).toUpperCase() === payment.currency.toUpperCase();

          if (successful && amountMatches && currencyMatches) {
            await prisma.$transaction(async (tx) => {
              const current = await tx.payment.findUnique({ where: { id: payment.id } });
              if (!current || current.status !== "PENDING") return;

              const paid = await tx.payment.aggregate({
                where: { bookingId: current.bookingId, status: "PAID", id: { not: current.id } },
                _sum: { amountMinor: true },
              });
              const paidMinor = paid._sum.amountMinor ?? 0;
              const booking = await tx.booking.findUnique({ where: { id: current.bookingId } });
              if (!booking) throw new Error("BOOKING_NOT_FOUND");

              const settlement = settlePayment({
                bookingTotalMinor: booking.totalMinor,
                alreadyPaidMinor: paidMinor,
                incomingAmountMinor: current.amountMinor,
              });

              await tx.payment.update({
                where: { id: current.id },
                data: { status: "PAID", receivedAt: gateway.paid_at ? new Date(gateway.paid_at) : new Date() },
              });

              await tx.booking.update({
                where: { id: current.bookingId },
                data: {
                  balanceMinor: settlement.remainingMinor,
                  status: settlement.fullyPaid ? "CONFIRMED" : "PENDING",
                },
              });
            }, { isolationLevel: "Serializable" });
            await queueNotification({ type: "PAYMENT_RECEIVED", recipientEmail: session.user.email, recipientName: session.user.name, subject: "Payment received by Rose Safaris Africa", payload: { bookingReference: payment.booking.reference, remainingFormatted: `${payment.currency} ${(payment.booking.balanceMinor / 100).toFixed(2)}` }, dedupeKey: `PAYMENT_RECEIVED:${payment.id}` });
          } else if (["failed", "abandoned", "reversed"].includes(String(gateway.status))) {
            await prisma.payment.update({ where: { id: payment.id }, data: { status: "FAILED" } });
            await queueNotification({ type: "PAYMENT_FAILED", recipientEmail: session.user.email, recipientName: session.user.name, subject: "Rose Safaris Africa payment update", payload: { bookingReference: payment.booking.reference }, dedupeKey: `PAYMENT_FAILED:${payment.id}` });
          }
        }
      }
    }

    const current = await prisma.payment.findUnique({
      where: { id: payment.id },
      include: { booking: { select: { reference: true, balanceMinor: true, status: true } } },
    });

    return NextResponse.json({
      payment: {
        amountMinor: current?.amountMinor ?? payment.amountMinor,
        currency: current?.currency ?? payment.currency,
        status: current?.status ?? payment.status,
        receivedAt: current?.receivedAt ?? payment.receivedAt,
      },
      booking: current?.booking ?? {
        reference: payment.booking.reference,
        balanceMinor: payment.booking.balanceMinor,
        status: payment.booking.status,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "BOOKING_NOT_FOUND" || message === "OVERPAYMENT") {
      return NextResponse.json({ error: "Payment could not be reconciled safely." }, { status: 409 });
    }
    console.error("Customer payment status error", error);
    return NextResponse.json({ error: "Unable to load payment status." }, { status: 500 });
  }
}
