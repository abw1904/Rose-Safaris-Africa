import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/require-admin";
import { reconcilePendingPayments } from "@/lib/payment-reconciliation";
import { assessBookingPaymentIntegrity, assessBookingRefundIntegrity } from "@/lib/booking-payment-integrity";

type CurrencyTotal = {
  currency: string;
  count: number;
  amountMinor: number;
};

export async function GET() {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;

  try {
    const cutoff = new Date(Date.now() - 10 * 60 * 1000);
    const [pending, paidPayments, failedPayments, processedRefunds, bookings, reconciled] = await Promise.all([
      prisma.payment.count({
        where: { provider: "PAYSTACK", status: "PENDING", createdAt: { lt: cutoff } },
      }),
      prisma.payment.findMany({
        where: { status: "PAID" },
        select: { amountMinor: true, currency: true },
      }),
      prisma.payment.findMany({
        where: { status: "FAILED" },
        select: { amountMinor: true, currency: true },
      }),
      prisma.refund.findMany({
        where: { status: "PROCESSED" },
        select: { amountMinor: true, currency: true },
      }),
      prisma.booking.findMany({
        where: { status: { not: "CANCELLED" } },
        select: {
          id: true,
          reference: true,
          currency: true,
          totalMinor: true,
          depositMinor: true,
          balanceMinor: true,
          payments: {
            where: { status: "PAID" },
            select: { amountMinor: true, currency: true },
          },
          refunds: {
            where: { status: { in: ["PENDING", "PROCESSING", "NEEDS_ATTENTION", "PROCESSED"] } },
            select: { amountMinor: true, currency: true, status: true },
          },
        },
      }),
      prisma.auditLog.findMany({
        where: { action: "PAYMENT_RECONCILED", entityType: "Payment" },
        orderBy: { createdAt: "desc" },
        take: 10,
      }),
    ]);

    const groupByCurrency = (rows: { amountMinor: number; currency: string }[]): CurrencyTotal[] => {
      const grouped = new Map<string, CurrencyTotal>();
      for (const row of rows) {
        const currency = row.currency.toUpperCase();
        const current = grouped.get(currency) ?? { currency, count: 0, amountMinor: 0 };
        current.count += 1;
        current.amountMinor += row.amountMinor;
        grouped.set(currency, current);
      }
      return [...grouped.values()].sort((a, b) => a.currency.localeCompare(b.currency));
    };

    const balanceExceptions = bookings.flatMap((booking) => {
      const integrity = assessBookingPaymentIntegrity({
        totalMinor: booking.totalMinor,
        depositMinor: booking.depositMinor,
        balanceMinor: booking.balanceMinor,
        bookingCurrency: booking.currency,
        paidPayments: booking.payments,
      });

      if (!integrity.ok) {
        return [{
          bookingId: booking.id,
          reference: booking.reference,
          currency: booking.currency.toUpperCase(),
          recordedPaidMinor: booking.totalMinor - booking.balanceMinor,
          derivedPaidMinor: "paidMinor" in integrity ? integrity.paidMinor : null,
          deltaMinor:
            "paidMinor" in integrity && typeof integrity.paidMinor === "number"
              ? integrity.paidMinor - (booking.totalMinor - booking.balanceMinor)
              : null,
          paymentCurrencies: integrity.paymentCurrencies ?? [],
          error: integrity.error,
        }];
      }
      return [];
    });

    const refundExceptions = bookings.flatMap((booking) => {
      const integrity = assessBookingRefundIntegrity({
        bookingCurrency: booking.currency,
        paidPayments: booking.payments,
        refunds: booking.refunds,
      });

      if (!integrity.ok) {
        return [{
          bookingId: booking.id,
          reference: booking.reference,
          currency: booking.currency.toUpperCase(),
          paidMinor: "paidMinor" in integrity ? integrity.paidMinor : null,
          processedRefundMinor: "processedRefundMinor" in integrity ? integrity.processedRefundMinor : null,
          error: integrity.error,
        }];
      }
      return [];
    });

    return NextResponse.json({
      pendingOlderThanTenMinutes: pending,
      paid: groupByCurrency(paidPayments),
      failed: groupByCurrency(failedPayments),
      refunds: groupByCurrency(processedRefunds),
      balanceExceptions,
      refundExceptions,
      recentReconciliations: reconciled,
    });
  } catch (error) {
    console.error("Payment reconciliation dashboard error", error);
    return NextResponse.json({ error: "Unable to load reconciliation status." }, { status: 500 });
  }
}

export async function POST() {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;

  try {
    const result = await reconcilePendingPayments(20);
    return NextResponse.json(result);
  } catch (error) {
    console.error("Payment reconciliation run error", error);
    return NextResponse.json({ error: "Unable to run payment reconciliation." }, { status: 500 });
  }
}
