export const BOOKING_CURRENCY = "USD" as const;

export const BOOKING_PAYMENT_INTEGRITY_ERRORS = {
  INVALID_TOTAL: "INVALID_BOOKING_TOTAL",
  INVALID_DEPOSIT: "INVALID_BOOKING_DEPOSIT",
  INVALID_BALANCE: "INVALID_BOOKING_BALANCE",
  CURRENCY_MISMATCH: "BOOKING_PAYMENT_CURRENCY_MISMATCH",
  PAID_EXCEEDS_TOTAL: "BOOKING_PAID_EXCEEDS_TOTAL",
  BALANCE_MISMATCH: "BOOKING_BALANCE_MISMATCH",
} as const;

export type PaymentLedgerLine = {
  amountMinor: number;
  currency: string;
};

export type RefundLedgerLine = {
  amountMinor: number;
  currency: string;
  status: string;
};

export function assessBookingPaymentIntegrity({
  totalMinor,
  depositMinor,
  balanceMinor,
  bookingCurrency,
  paidPayments,
}: {
  totalMinor: number;
  depositMinor: number;
  balanceMinor: number;
  bookingCurrency: string;
  paidPayments: PaymentLedgerLine[];
}) {
  if (!Number.isInteger(totalMinor) || totalMinor <= 0) {
    return { ok: false as const, error: BOOKING_PAYMENT_INTEGRITY_ERRORS.INVALID_TOTAL };
  }

  if (!Number.isInteger(depositMinor) || depositMinor < 0 || depositMinor > totalMinor) {
    return { ok: false as const, error: BOOKING_PAYMENT_INTEGRITY_ERRORS.INVALID_DEPOSIT };
  }

  const maximumBalanceMinor = totalMinor - depositMinor;
  if (!Number.isInteger(balanceMinor) || balanceMinor < 0 || balanceMinor > maximumBalanceMinor) {
    return { ok: false as const, error: BOOKING_PAYMENT_INTEGRITY_ERRORS.INVALID_BALANCE };
  }

  const currency = bookingCurrency.toUpperCase();
  const paymentCurrencies = [...new Set(paidPayments.map((payment) => payment.currency.toUpperCase()))];
  if (currency !== BOOKING_CURRENCY || paymentCurrencies.some((paymentCurrency) => paymentCurrency !== currency)) {
    return {
      ok: false as const,
      error: BOOKING_PAYMENT_INTEGRITY_ERRORS.CURRENCY_MISMATCH,
      paymentCurrencies,
      bookingCurrency: currency,
    };
  }

  const paidMinor = paidPayments.reduce((sum, payment) => sum + payment.amountMinor, 0);
  if (!Number.isInteger(paidMinor) || paidMinor < 0 || paidMinor > totalMinor) {
    return {
      ok: false as const,
      error: BOOKING_PAYMENT_INTEGRITY_ERRORS.PAID_EXCEEDS_TOTAL,
      paidMinor,
    };
  }

  // Booking.balanceMinor represents the amount still due after the contractual
  // deposit. The deposit itself is therefore part of the payment ledger but does
  // not reduce balanceMinor. Only amounts paid above the deposit reduce it.
  const paidAgainstBalanceMinor = Math.max(paidMinor - depositMinor, 0);
  const expectedBalanceMinor = Math.max(maximumBalanceMinor - paidAgainstBalanceMinor, 0);

  if (balanceMinor !== expectedBalanceMinor) {
    return {
      ok: false as const,
      error: BOOKING_PAYMENT_INTEGRITY_ERRORS.BALANCE_MISMATCH,
      paidMinor,
      paidAgainstBalanceMinor,
      expectedBalanceMinor,
      recordedBalanceMinor: balanceMinor,
    };
  }

  return {
    ok: true as const,
    bookingCurrency: currency,
    paymentCurrencies,
    paidMinor,
    paidAgainstBalanceMinor,
    expectedBalanceMinor,
  };
}

export function assessBookingRefundIntegrity({
  bookingCurrency,
  paidPayments,
  refunds,
}: {
  bookingCurrency: string;
  paidPayments: PaymentLedgerLine[];
  refunds: RefundLedgerLine[];
}) {
  const currency = bookingCurrency.toUpperCase();
  const paymentCurrencies = [...new Set(paidPayments.map((payment) => payment.currency.toUpperCase()))];
  const refundCurrencies = [...new Set(refunds.map((refund) => refund.currency.toUpperCase()))];

  if (
    currency !== BOOKING_CURRENCY ||
    paymentCurrencies.some((value) => value !== currency) ||
    refundCurrencies.some((value) => value !== currency)
  ) {
    return {
      ok: false as const,
      error: BOOKING_PAYMENT_INTEGRITY_ERRORS.CURRENCY_MISMATCH,
      bookingCurrency: currency,
      paymentCurrencies,
      refundCurrencies,
    };
  }

  const paidMinor = paidPayments.reduce((sum, payment) => sum + payment.amountMinor, 0);
  const processedRefundMinor = refunds
    .filter((refund) => refund.status === "PROCESSED")
    .reduce((sum, refund) => sum + refund.amountMinor, 0);

  if (
    !Number.isInteger(paidMinor) ||
    paidMinor < 0 ||
    !Number.isInteger(processedRefundMinor) ||
    processedRefundMinor < 0 ||
    processedRefundMinor > paidMinor
  ) {
    return {
      ok: false as const,
      error: "BOOKING_REFUNDS_EXCEED_PAID",
      paidMinor,
      processedRefundMinor,
    };
  }

  return {
    ok: true as const,
    bookingCurrency: currency,
    paidMinor,
    processedRefundMinor,
    netPaidMinor: paidMinor - processedRefundMinor,
  };
}
