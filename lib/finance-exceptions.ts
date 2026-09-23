import { prisma } from "@/lib/prisma";

export type FinanceExceptionInput = {
  code: string;
  severity: "CRITICAL" | "HIGH" | "MEDIUM";
  entityType: string;
  entityId: string;
  bookingId?: string;
  paymentId?: string;
  refundId?: string;
  message: string;
  details?: Record<string, unknown>;
};

const ACTIVE_REFUND_STATUSES = new Set(["PENDING", "PROCESSING", "NEEDS_ATTENTION", "PROCESSED"]);

function addException(list: FinanceExceptionInput[], input: FinanceExceptionInput) {
  list.push(input);
}

export async function scanFinanceExceptions() {
  const [bookings, refunds] = await Promise.all([
    prisma.booking.findMany({
      select: {
        id: true,
        reference: true,
        currency: true,
        payments: {
          select: { id: true, bookingId: true, amountMinor: true, currency: true, status: true, provider: true, transactionId: true },
        },
        refunds: {
          select: {
            id: true, bookingId: true, amountMinor: true, currency: true, status: true, provider: true,
            providerTransactionReference: true, providerRefundId: true,
            allocations: {
              select: {
                id: true, paymentId: true, amountMinor: true, currency: true,
                providerTransactionReference: true, providerRefundId: true, providerStatus: true, status: true,
                processedAt: true,
              },
            },
          },
        },
      },
    }),
    prisma.refund.findMany({
      select: {
        id: true, bookingId: true, amountMinor: true, currency: true, status: true, providerRefundId: true,
        allocations: {
          select: {
            id: true, paymentId: true, amountMinor: true, currency: true,
            providerTransactionReference: true, providerRefundId: true, providerStatus: true, status: true,
            processedAt: true,
          },
        },
      },
    }),
  ]);

  const exceptions: FinanceExceptionInput[] = [];
  const paymentsById = new Map<string, (typeof bookings)[number]["payments"][number]>();
  const bookingById = new Map(bookings.map((booking) => [booking.id, booking]));

  for (const booking of bookings) {
    for (const payment of booking.payments) paymentsById.set(payment.id, payment);
  }

  for (const refund of refunds) {
    const booking = bookingById.get(refund.bookingId);
    const allocationTotal = refund.allocations.reduce((sum, a) => sum + a.amountMinor, 0);

    if (refund.allocations.length > 0 && allocationTotal !== refund.amountMinor) {
      addException(exceptions, {
        code: "REFUND_ALLOCATION_TOTAL_MISMATCH", severity: "CRITICAL", entityType: "Refund", entityId: refund.id,
        bookingId: refund.bookingId, refundId: refund.id,
        message: "Refund allocation total does not equal the aggregate refund amount.",
        details: { refundMinor: refund.amountMinor, allocationTotalMinor: allocationTotal },
      });
    }

    if (refund.allocations.length === 0 && refund.status === "PROCESSED" && !refund.providerRefundId) {
      addException(exceptions, {
        code: "PROCESSED_REFUND_MISSING_PROVIDER_ID", severity: "CRITICAL", entityType: "Refund", entityId: refund.id,
        bookingId: refund.bookingId, refundId: refund.id,
        message: "Processed refund has no provider refund ID.",
      });
    }

    if (booking && refund.currency.toUpperCase() !== booking.currency.toUpperCase()) {
      addException(exceptions, {
        code: "REFUND_BOOKING_CURRENCY_MISMATCH", severity: "CRITICAL", entityType: "Refund", entityId: refund.id,
        bookingId: refund.bookingId, refundId: refund.id,
        message: "Refund currency does not match booking currency.",
        details: { refundCurrency: refund.currency, bookingCurrency: booking.currency },
      });
    }

    const allocationStatuses = refund.allocations.map((a) => a.status);
    if (refund.allocations.length > 0) {
      const expected =
        allocationStatuses.every((s) => s === "PROCESSED") ? "PROCESSED" :
        allocationStatuses.includes("NEEDS_ATTENTION") ? "NEEDS_ATTENTION" :
        allocationStatuses.includes("PROCESSING") || allocationStatuses.includes("PENDING") ? "PROCESSING" :
        allocationStatuses.includes("FAILED") ? "FAILED" : "PENDING";

      if (refund.status !== expected) {
        addException(exceptions, {
          code: "REFUND_AGGREGATE_STATUS_MISMATCH", severity: "HIGH", entityType: "Refund", entityId: refund.id,
          bookingId: refund.bookingId, refundId: refund.id,
          message: "Aggregate refund status does not match its allocation statuses.",
          details: { aggregateStatus: refund.status, expectedStatus: expected, allocationStatuses },
        });
      }
    }

    for (const allocation of refund.allocations) {
      const payment = paymentsById.get(allocation.paymentId);

      if (!payment) {
        addException(exceptions, {
          code: "ORPHANED_REFUND_ALLOCATION", severity: "CRITICAL", entityType: "RefundAllocation", entityId: allocation.id,
          bookingId: refund.bookingId, refundId: refund.id, paymentId: allocation.paymentId,
          message: "Refund allocation references a payment that does not exist.",
        });
        continue;
      }

      if (payment.bookingId !== refund.bookingId) {
        addException(exceptions, {
          code: "REFUND_ALLOCATION_BOOKING_MISMATCH", severity: "CRITICAL", entityType: "RefundAllocation", entityId: allocation.id,
          bookingId: refund.bookingId, refundId: refund.id, paymentId: allocation.paymentId,
          message: "Refund allocation payment belongs to a different booking.",
          details: { paymentBookingId: payment.bookingId },
        });
      }

      if (allocation.currency.toUpperCase() !== payment.currency.toUpperCase()) {
        addException(exceptions, {
          code: "REFUND_ALLOCATION_CURRENCY_MISMATCH", severity: "CRITICAL", entityType: "RefundAllocation", entityId: allocation.id,
          bookingId: refund.bookingId, refundId: refund.id, paymentId: allocation.paymentId,
          message: "Refund allocation currency does not match its payment currency.",
          details: { allocationCurrency: allocation.currency, paymentCurrency: payment.currency },
        });
      }

      if (!Number.isInteger(allocation.amountMinor) || allocation.amountMinor <= 0 || allocation.amountMinor > payment.amountMinor) {
        addException(exceptions, {
          code: "REFUND_ALLOCATION_AMOUNT_INVALID", severity: "CRITICAL", entityType: "RefundAllocation", entityId: allocation.id,
          bookingId: refund.bookingId, refundId: refund.id, paymentId: allocation.paymentId,
          message: "Refund allocation amount is outside the payment amount bounds.",
          details: { allocationMinor: allocation.amountMinor, paymentMinor: payment.amountMinor },
        });
      }

      if (payment.transactionId && allocation.providerTransactionReference !== payment.transactionId) {
        addException(exceptions, {
          code: "REFUND_ALLOCATION_TRANSACTION_MISMATCH", severity: "CRITICAL", entityType: "RefundAllocation", entityId: allocation.id,
          bookingId: refund.bookingId, refundId: refund.id, paymentId: allocation.paymentId,
          message: "Refund allocation provider transaction does not match the payment transaction.",
          details: { allocationReference: allocation.providerTransactionReference, paymentTransactionId: payment.transactionId },
        });
      }

      if (allocation.status === "PROCESSED" && (!allocation.providerRefundId || !allocation.providerStatus || !allocation.processedAt)) {
        addException(exceptions, {
          code: "PROCESSED_ALLOCATION_MISSING_PROVIDER_CONFIRMATION", severity: "CRITICAL", entityType: "RefundAllocation", entityId: allocation.id,
          bookingId: refund.bookingId, refundId: refund.id, paymentId: allocation.paymentId,
          message: "Processed refund allocation is missing provider confirmation metadata.",
          details: { providerRefundId: allocation.providerRefundId, providerStatus: allocation.providerStatus, processedAt: allocation.processedAt },
        });
      }
    }
  }

  const providerRefundOwners = new Map<string, { refundId: string; allocationId?: string; bookingId: string }>();
  for (const refund of refunds) {
    if (refund.providerRefundId) {
      const previous = providerRefundOwners.get(refund.providerRefundId);
      if (previous) {
        addException(exceptions, {
          code: "DUPLICATE_PROVIDER_REFUND_ID", severity: "CRITICAL", entityType: "Refund", entityId: refund.id,
          bookingId: refund.bookingId, refundId: refund.id,
          message: "The same provider refund ID is attached to multiple refund records.",
          details: { providerRefundId: refund.providerRefundId, previous },
        });
      } else {
        providerRefundOwners.set(refund.providerRefundId, { refundId: refund.id, bookingId: refund.bookingId });
      }
    }

    for (const allocation of refund.allocations) {
      if (!allocation.providerRefundId) continue;
      const previous = providerRefundOwners.get(allocation.providerRefundId);
      if (previous && previous.refundId !== refund.id) {
        addException(exceptions, {
          code: "DUPLICATE_PROVIDER_REFUND_ID", severity: "CRITICAL", entityType: "RefundAllocation", entityId: allocation.id,
          bookingId: refund.bookingId, refundId: refund.id, paymentId: allocation.paymentId,
          message: "The same provider refund ID is attached to multiple refund records or allocations.",
          details: { providerRefundId: allocation.providerRefundId, previous },
        });
      } else if (!previous) {
        providerRefundOwners.set(allocation.providerRefundId, { refundId: refund.id, allocationId: allocation.id, bookingId: refund.bookingId });
      }
    }
  }

  const activeAllocatedByPayment = new Map<string, number>();
  for (const refund of refunds) {
    for (const allocation of refund.allocations) {
      if (ACTIVE_REFUND_STATUSES.has(allocation.status)) {
        activeAllocatedByPayment.set(allocation.paymentId, (activeAllocatedByPayment.get(allocation.paymentId) ?? 0) + allocation.amountMinor);
      }
    }
  }

  for (const [paymentId, allocatedMinor] of activeAllocatedByPayment) {
    const payment = paymentsById.get(paymentId);
    if (payment && allocatedMinor > payment.amountMinor) {
      addException(exceptions, {
        code: "PAYMENT_REFUND_OVER_ALLOCATION", severity: "CRITICAL", entityType: "Payment", entityId: payment.id,
        bookingId: payment.bookingId, paymentId: payment.id,
        message: "Active refund allocations exceed the payment amount.",
        details: { paymentMinor: payment.amountMinor, allocatedMinor },
      });
    }
  }

  for (const exception of exceptions) {
    await prisma.financeException.upsert({
      where: { code_entityType_entityId: { code: exception.code, entityType: exception.entityType, entityId: exception.entityId } },
      create: { ...exception, details: exception.details, lastDetectedAt: new Date() },
      update: {
        severity: exception.severity, status: "OPEN", message: exception.message, details: exception.details,
        lastDetectedAt: new Date(), acknowledgedAt: null, acknowledgedByUserId: null, resolvedAt: null,
        resolvedByUserId: null, resolutionNote: null,
      },
    });
  }

  return { detected: exceptions.length, exceptions };
}
