import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/require-admin";
import { reconcilePendingPayments } from "@/lib/payment-reconciliation";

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
          balanceMinor: true,
          payments: {
            where: { status: "PAID" },
            select: { amountMinor: true, currency: true },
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
      const paidByCurrency = new Map<string, number>();
      for (const payment of booking.payments) {
        const currency = payment.currency.toUpperCase();
        paidByCurrency.set(currency, (paidByCurrency.get(currency) ?? 0) + payment.amountMinor);
      }

      const expectedPaidMinor = booking.totalMinor - booking.balanceMinor;
      const bookingCurrency = booking.currency.toUpperCase();
      const derivedPaidMinor = paidByCurrency.get(bookingCurrency) ?? 0;
      const currencyMismatch = [...paidByCurrency.keys()].some((currency) => currency !== bookingCurrency);

      if (derivedPaidMinor !== expectedPaidMinor || currencyMismatch) {
        return [{
          bookingId: booking.id,
          reference: booking.reference,
          currency: bookingCurrency,
          recordedPaidMinor: expectedPaidMinor,
          derivedPaidMinor,
          deltaMinor: derivedPaidMinor - expectedPaidMinor,
          paymentCurrencies: [...paidByCurrency.keys()],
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
