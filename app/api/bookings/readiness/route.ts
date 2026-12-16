import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/require-admin";

export async function GET(request: Request) {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;

  const bookingId = new URL(request.url).searchParams.get("bookingId")?.trim();
  if (!bookingId) return NextResponse.json({ error: "Booking ID is required." }, { status: 400 });

  try {
    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      select: {
        id: true,
        reference: true,
        status: true,
        totalMinor: true,
        currency: true,
        balanceMinor: true,
        travelStart: true,
        travelEnd: true,
        itinerary: { select: { id: true, days: { select: { id: true } } } },
        assignments: { select: { id: true, status: true, supplierId: true, title: true } },
        payments: { select: { status: true, currency: true } },
        supplierCosts: { select: { id: true, status: true, amountMinor: true, currency: true } },
      },
    });

    if (!booking) return NextResponse.json({ error: "Booking not found." }, { status: 404 });

    const activeAssignments = booking.assignments.filter((a) => a.status !== "CANCELLED");
    const unconfirmedAssignments = activeAssignments.filter((a) => a.status !== "CONFIRMED" && a.status !== "COMPLETED");
    const missingSupplierAssignments = activeAssignments.filter((a) => !a.supplierId);
    const activeCosts = booking.supplierCosts.filter((c) => c.status !== "CANCELLED");
    const paymentCurrencies = [...new Set(booking.payments.map((payment) => payment.currency))];
    const supplierCurrencies = [...new Set(booking.supplierCosts.map((cost) => cost.currency))];
    const currencyIntegrity =
      paymentCurrencies.every((currency) => currency === booking.currency) &&
      supplierCurrencies.every((currency) => currency === booking.currency);
    const estimatedCosts = activeCosts.filter((c) => c.status === "ESTIMATED");
    const unpaidConfirmedCosts = activeCosts.filter((c) => c.status === "CONFIRMED");
    const checks = [
      { key: "payment", label: "Customer balance fully settled", state: booking.balanceMinor === 0 ? "READY" : "ACTION_REQUIRED", detail: booking.balanceMinor === 0 ? "Paid in full." : "Outstanding customer balance remains." },
      { key: "dates", label: "Travel dates recorded", state: booking.travelStart && booking.travelEnd && booking.travelEnd >= booking.travelStart ? "READY" : "ACTION_REQUIRED", detail: booking.travelStart && booking.travelEnd && booking.travelEnd >= booking.travelStart ? "Travel window is recorded." : "Add valid departure and return dates." },
      { key: "currency", label: "Booking financial currencies match", state: currencyIntegrity ? "READY" : "ACTION_REQUIRED", detail: currencyIntegrity ? "Payments and supplier costs use the booking currency." : "One or more payment or supplier-cost currencies do not match the booking currency." },
      { key: "itinerary", label: "Customer itinerary prepared", state: booking.itinerary?.days.length ? "READY" : "ACTION_REQUIRED", detail: booking.itinerary?.days.length ? `${booking.itinerary.days.length} itinerary day(s) published.` : "Create and publish the customer itinerary." },
      { key: "assignments", label: "Operational assignments confirmed", state: activeAssignments.length > 0 && unconfirmedAssignments.length === 0 ? "READY" : activeAssignments.length === 0 ? "ACTION_REQUIRED" : "ACTION_REQUIRED", detail: activeAssignments.length === 0 ? "No active operational assignments have been added." : unconfirmedAssignments.length === 0 ? `${activeAssignments.length} active assignment(s) confirmed or completed.` : `${unconfirmedAssignments.length} assignment(s) still require confirmation.` },
      { key: "suppliers", label: "Assignments have suppliers", state: activeAssignments.length === 0 || missingSupplierAssignments.length > 0 ? "ACTION_REQUIRED" : "READY", detail: missingSupplierAssignments.length ? `${missingSupplierAssignments.length} active assignment(s) are unassigned.` : activeAssignments.length === 0 ? "No active operational assignments have been added." : "All active assignments have suppliers." },
      { key: "supplier-costs", label: "Supplier commitments reviewed", state: estimatedCosts.length > 0 ? "ACTION_REQUIRED" : unpaidConfirmedCosts.length > 0 ? "WARNING" : activeCosts.length > 0 ? "READY" : "REVIEW", detail: estimatedCosts.length > 0 ? `${estimatedCosts.length} supplier cost(s) are still estimated. Confirm or cancel them before execution.` : unpaidConfirmedCosts.length > 0 ? `${unpaidConfirmedCosts.length} confirmed supplier cost(s) remain unpaid; supplier payment is still outstanding.` : activeCosts.length > 0 ? "All active supplier costs have been reviewed." : "No active supplier costs have been recorded yet." },
    ];

    const blocking = checks.filter((check) => check.state === "ACTION_REQUIRED");
    const overall = blocking.length === 0 ? "READY" : "ACTION_REQUIRED";

    return NextResponse.json({
      booking: { id: booking.id, reference: booking.reference, status: booking.status, totalMinor: booking.totalMinor },
      overall,
      checks,
      summary: {
        activeAssignments: activeAssignments.length,
        unconfirmedAssignments: unconfirmedAssignments.length,
        missingSupplierAssignments: missingSupplierAssignments.length,
        itineraryDays: booking.itinerary?.days.length ?? 0,
        activeSupplierCosts: activeCosts.length,
        currencyIntegrity,
      },
    });
  } catch (error) {
    console.error("Booking readiness error", error);
    return NextResponse.json({ error: "Unable to calculate booking readiness." }, { status: 500 });
  }
}
