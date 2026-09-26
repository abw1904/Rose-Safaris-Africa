import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/require-admin";
import { settlePayment } from "@/lib/payment-settlement";
import { writeAuditLog } from "@/lib/audit";
import { adminListParams, dateWhere } from "@/lib/admin-list-query";

export async function GET(request: Request) {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;
  try {
    const params = adminListParams(new URL(request.url));
    const where = { createdAt: dateWhere(params.from, params.to) };
    const orderBy = params.sort === "oldest" ? { createdAt: "asc" as const }
      : params.sort === "amount_desc" ? { amountMinor: "desc" as const }
      : params.sort === "amount_asc" ? { amountMinor: "asc" as const }
      : params.sort === "status" ? { status: "asc" as const }
      : { createdAt: "desc" as const };
    const [payments, total] = await prisma.$transaction([
      prisma.payment.findMany({
        where,
        include: { booking: { include: { customer: true, refunds: { where: { status: "PROCESSED" }, orderBy: { processedAt: "desc" } } } } },
        orderBy,
        skip: params.skip,
        take: params.pageSize,
      }),
      prisma.payment.count({ where }),
    ]);
    return NextResponse.json({ payments, pagination: { total, page: params.page, pageSize: params.pageSize, range: params.range, sort: params.sort } });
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
    const transactionId = typeof body.transactionId === "string" ? body.transactionId.trim().slice(0, 200) : undefined;

    if (!bookingId || !Number.isInteger(amountMinor) || amountMinor <= 0 || !method) {
      return NextResponse.json({ error: "Booking, positive amount and payment method are required." }, { status: 400 });
    }

    const result = await prisma.$transaction(async (tx) => {
      const booking = await tx.booking.findUnique({ where: { id: bookingId } });
      if (!booking) throw new Error("BOOKING_NOT_FOUND");

      const paid = await tx.payment.aggregate({
        where: { bookingId, status: "PAID" },
        _sum: { amountMinor: true },
      });
      const alreadyPaid = paid._sum.amountMinor ?? 0;
      const settlement = status === "PAID"
        ? settlePayment({
            bookingTotalMinor: booking.totalMinor,
            bookingDepositMinor: booking.depositMinor,
            bookingBalanceMinor: booking.balanceMinor,
            alreadyPaidMinor: alreadyPaid,
            incomingAmountMinor: amountMinor,
          })
        : {
            nextPaidMinor: alreadyPaid,
            remainingMinor: booking.balanceMinor,
            fullyPaid: booking.balanceMinor === 0,
          };

      const payment = await tx.payment.create({
        data: {
          bookingId,
          amountMinor,
          currency: booking.currency,
          method,
          status,
          transactionId,
          receivedAt: status === "PAID" ? new Date() : undefined,
        },
      });

      await tx.booking.update({
        where: { id: bookingId },
        data: {
          balanceMinor: settlement.remainingMinor,
          status: settlement.fullyPaid ? "CONFIRMED" : booking.status,
        },
      });

      return {
        payment,
        paidMinor: settlement.nextPaidMinor,
        remainingMinor: settlement.remainingMinor,
      };
    }, { isolationLevel: "Serializable" });

    await writeAuditLog({
      actorUserId: auth.session?.user.id,
      action: "PAYMENT_RECORDED",
      entityType: "Payment",
      entityId: result.payment.id,
      metadata: {
        bookingId,
        amountMinor,
        currency: result.payment.currency,
        method,
        provider: result.payment.provider,
        status,
        transactionId: transactionId ?? null,
        remainingMinor: result.remainingMinor,
      },
    });
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "BOOKING_NOT_FOUND") return NextResponse.json({ error: "Booking not found." }, { status: 404 });
    if (message === "OVERPAYMENT") return NextResponse.json({ error: "Payment exceeds the booking balance." }, { status: 400 });
    console.error("Payment creation error", error);
    return NextResponse.json({ error: "Unable to record payment." }, { status: 500 });
  }
}
