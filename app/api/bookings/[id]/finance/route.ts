import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/require-admin";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;

  try {
    const { id } = await params;
    const booking = await prisma.booking.findUnique({
      where: { id },
      include: {
        payments: { select: { amountMinor: true, status: true, currency: true } },
        supplierCosts: { select: { amountMinor: true, status: true, dueDate: true, currency: true } },
      },
    });

    if (!booking) return NextResponse.json({ error: "Booking not found." }, { status: 404 });

    const paymentCurrencies = [...new Set(booking.payments.map((payment) => payment.currency))];
    const supplierCurrencies = [...new Set(booking.supplierCosts.map((cost) => cost.currency))];
    const paymentCurrencyMismatch = paymentCurrencies.some((currency) => currency !== booking.currency);
    const supplierCurrencyMismatch = supplierCurrencies.some((currency) => currency !== booking.currency);
    const financialIntegrity = !paymentCurrencyMismatch && !supplierCurrencyMismatch;

    const customerPaidMinor = booking.payments
      .filter((payment) => payment.status === "PAID" && payment.currency === booking.currency)
      .reduce((sum, payment) => sum + payment.amountMinor, 0);

    const customerOutstandingMinor = Math.max(booking.totalMinor - customerPaidMinor, 0);

    const supplierEstimatedMinor = booking.supplierCosts
      .filter((cost) => cost.status === "ESTIMATED" && cost.currency === booking.currency)
      .reduce((sum, cost) => sum + cost.amountMinor, 0);

    const supplierConfirmedMinor = booking.supplierCosts
      .filter((cost) => cost.status === "CONFIRMED" && cost.currency === booking.currency)
      .reduce((sum, cost) => sum + cost.amountMinor, 0);

    const supplierPaidMinor = booking.supplierCosts
      .filter((cost) => cost.status === "PAID" && cost.currency === booking.currency)
      .reduce((sum, cost) => sum + cost.amountMinor, 0);

    const supplierCommittedMinor = supplierConfirmedMinor + supplierPaidMinor;
    const supplierProjectedMinor = supplierEstimatedMinor + supplierCommittedMinor;
    const projectedMarginMinor = booking.totalMinor - supplierProjectedMinor;
    const committedMarginMinor = booking.totalMinor - supplierCommittedMinor;
    const cashAfterPaidSuppliersMinor = customerPaidMinor - supplierPaidMinor;

    return NextResponse.json({
      bookingId: booking.id,
      reference: booking.reference,
      currency: booking.currency,
      financialIntegrity,
      integrityIssues: [
        ...(paymentCurrencyMismatch ? ["One or more customer payments use a currency different from the booking currency."] : []),
        ...(supplierCurrencyMismatch ? ["One or more supplier costs use a currency different from the booking currency."] : []),
      ],
      currencies: {
        booking: booking.currency,
        payments: paymentCurrencies,
        suppliers: supplierCurrencies,
      },
      revenue: {
        totalMinor: booking.totalMinor,
        paidMinor: customerPaidMinor,
        outstandingMinor: customerOutstandingMinor,
      },
      suppliers: {
        estimatedMinor: supplierEstimatedMinor,
        confirmedMinor: supplierConfirmedMinor,
        paidMinor: supplierPaidMinor,
        committedMinor: supplierCommittedMinor,
        projectedMinor: supplierProjectedMinor,
      },
      margin: financialIntegrity ? {
        projectedMinor: projectedMarginMinor,
        committedMinor: committedMarginMinor,
        cashAfterPaidSuppliersMinor,
      } : null,
      supplierDueDates: booking.supplierCosts
        .filter((cost) => cost.status !== "PAID" && cost.status !== "CANCELLED" && cost.dueDate)
        .map((cost) => cost.dueDate),
    });
  } catch (error) {
    console.error("Booking finance summary error", error);
    return NextResponse.json({ error: "Unable to load booking financial summary." }, { status: 500 });
  }
}
