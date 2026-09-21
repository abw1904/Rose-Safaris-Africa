export function settlePayment({
  bookingTotalMinor,
  alreadyPaidMinor,
  incomingAmountMinor,
}: {
  bookingTotalMinor: number;
  alreadyPaidMinor: number;
  incomingAmountMinor: number;
}) {
  if (!Number.isInteger(bookingTotalMinor) || bookingTotalMinor <= 0) throw new Error("INVALID_BOOKING_TOTAL");
  if (!Number.isInteger(alreadyPaidMinor) || alreadyPaidMinor < 0) throw new Error("INVALID_PAID_TOTAL");
  if (!Number.isInteger(incomingAmountMinor) || incomingAmountMinor <= 0) throw new Error("INVALID_PAYMENT_AMOUNT");

  const nextPaidMinor = alreadyPaidMinor + incomingAmountMinor;
  if (nextPaidMinor > bookingTotalMinor) throw new Error("OVERPAYMENT");

  return {
    nextPaidMinor,
    remainingMinor: bookingTotalMinor - nextPaidMinor,
    fullyPaid: nextPaidMinor === bookingTotalMinor,
  };
}
