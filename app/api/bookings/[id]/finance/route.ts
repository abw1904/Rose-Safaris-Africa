import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/require-admin";
import { calculateBookingFinance } from "@/lib/booking-finance";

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

    const finance = calculateBookingFinance({
      totalMinor: booking.totalMinor,
      bookingCurrency: booking.currency,
      payments: booking.payments,
      supplierCosts: booking.supplierCosts,
    });

    return NextResponse.json({
      bookingId: booking.id,
      reference: booking.reference,
      currency: booking.currency,
      financialIntegrity: finance.financialIntegrity,
      integrityIssues: [
        ...(finance.paymentCurrencyMismatch ? ["One or more customer payments use a currency different from the booking currency."] : []),
        ...(finance.supplierCurrencyMismatch ? ["One or more supplier costs use a currency different from the booking currency."] : []),
      ],
      currencies: {
        booking: booking.currency,
        payments: finance.paymentCurrencies,
        suppliers: finance.supplierCurrencies,
      },
      revenue: {
        totalMinor: booking.totalMinor,
        paidMinor: finance.customerPaidMinor,
        outstandingMinor: finance.customerOutstandingMinor,
      },
      suppliers: {
        estimatedMinor: finance.supplierEstimatedMinor,
        confirmedMinor: finance.supplierConfirmedMinor,
        paidMinor: finance.supplierPaidMinor,
        committedMinor: finance.supplierCommittedMinor,
        projectedMinor: finance.supplierProjectedMinor,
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
