export type RefundAllocationCandidate = {
  paymentId: string;
  transactionReference: string;
  amountMinor: number;
  allocatedMinor?: number;
  currency: string;
  createdAt: Date;
};

export type RefundAllocation = {
  paymentId: string;
  transactionReference: string;
  amountMinor: number;
};

export function allocateRefundAcrossPayments({
  refundMinor,
  payments,
}: {
  refundMinor: number;
  payments: RefundAllocationCandidate[];
}): RefundAllocation[] {
  if (!Number.isInteger(refundMinor) || refundMinor <= 0) {
    throw new Error("INVALID_REFUND_AMOUNT");
  }

  const ordered = [...payments].sort((a, b) => {
    const created = a.createdAt.getTime() - b.createdAt.getTime();
    return created !== 0 ? created : a.paymentId.localeCompare(b.paymentId);
  });

  let remaining = refundMinor;
  const allocations: RefundAllocation[] = [];

  for (const payment of ordered) {
    if (!payment.transactionReference) throw new Error("PAYSTACK_TRANSACTION_REFERENCE_REQUIRED");
    if (payment.currency.toUpperCase() !== "USD") throw new Error("UNSUPPORTED_REFUND_CURRENCY");
    if (!Number.isInteger(payment.amountMinor) || payment.amountMinor <= 0) {
      throw new Error("INVALID_PAYMENT_AMOUNT");
    }

    const allocatedMinor = payment.allocatedMinor ?? 0;
    if (!Number.isInteger(allocatedMinor) || allocatedMinor < 0 || allocatedMinor > payment.amountMinor) {
      throw new Error("INVALID_PAYMENT_ALLOCATION");
    }

    const availableMinor = payment.amountMinor - allocatedMinor;
    if (availableMinor <= 0 || remaining <= 0) continue;

    const amountMinor = Math.min(availableMinor, remaining);
    allocations.push({
      paymentId: payment.paymentId,
      transactionReference: payment.transactionReference,
      amountMinor,
    });
    remaining -= amountMinor;
  }

  if (remaining !== 0) {
    throw new Error("INSUFFICIENT_REFUNDABLE_PAYMENT_CAPACITY");
  }

  return allocations;
}
