import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/require-admin";
import { reconcilePendingPayments } from "@/lib/payment-reconciliation";

export async function GET() {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;

  try {
    const cutoff = new Date(Date.now() - 10 * 60 * 1000);
    const [pending, paid, failed, refunds, reconciled] = await Promise.all([
      prisma.payment.count({ where: { provider: "PAYSTACK", status: "PENDING", createdAt: { lt: cutoff } } }),
      prisma.payment.aggregate({ where: { status: "PAID" }, _sum: { amountMinor: true }, _count: { _all: true } }),
      prisma.payment.aggregate({ where: { status: "FAILED" }, _sum: { amountMinor: true }, _count: { _all: true } }),
      prisma.refund.aggregate({ where: { status: "PROCESSED" }, _sum: { amountMinor: true }, _count: { _all: true } }),
      prisma.auditLog.findMany({
        where: { action: "PAYMENT_RECONCILED", entityType: "Payment" },
        orderBy: { createdAt: "desc" },
        take: 10,
      }),
    ]);

    return NextResponse.json({
      pendingOlderThanTenMinutes: pending,
      paid: { count: paid._count._all, amountMinor: paid._sum.amountMinor ?? 0 },
      failed: { count: failed._count._all, amountMinor: failed._sum.amountMinor ?? 0 },
      refunds: { count: refunds._count._all, amountMinor: refunds._sum.amountMinor ?? 0 },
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
