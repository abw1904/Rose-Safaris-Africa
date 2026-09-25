export function settlePayment({
  bookingTotalMinor,
  bookingDepositMinor,
  bookingBalanceMinor,
  alreadyPaidMinor,
  incomingAmountMinor,
}: {
  bookingTotalMinor: number;
  bookingDepositMinor: number;
  bookingBalanceMinor: number;
  alreadyPaidMinor: number;
  incomingAmountMinor: number;
}) {
  if (!Number.isInteger(bookingTotalMinor) || bookingTotalMinor <= 0) {
    throw new Error("INVALID_BOOKING_TOTAL");
  }
  if (!Number.isInteger(bookingDepositMinor) || bookingDepositMinor < 0 || bookingDepositMinor > bookingTotalMinor) {
    throw new Error("INVALID_BOOKING_DEPOSIT");
  }
  if (!Number.isInteger(bookingBalanceMinor) || bookingBalanceMinor < 0 || bookingBalanceMinor > bookingTotalMinor - bookingDepositMinor) {
    throw new Error("INVALID_BOOKING_BALANCE");
  }
  if (!Number.isInteger(alreadyPaidMinor) || alreadyPaidMinor < 0) {
    throw new Error("INVALID_PAID_TOTAL");
  }
  if (!Number.isInteger(incomingAmountMinor) || incomingAmountMinor <= 0) {
    throw new Error("INVALID_PAYMENT_AMOUNT");
  }

  const nextPaidMinor = alreadyPaidMinor + incomingAmountMinor;
  if (nextPaidMinor > bookingTotalMinor) throw new Error("OVERPAYMENT");

  const isInitialDeposit = alreadyPaidMinor === 0 && incomingAmountMinor === bookingDepositMinor;
  if (isInitialDeposit) {
    return {
      nextPaidMinor,
      remainingMinor: bookingBalanceMinor,
      fullyPaid: bookingBalanceMinor === 0,
    };
  }

  const nextBalanceMinor = bookingBalanceMinor - incomingAmountMinor;
  if (nextBalanceMinor < 0) throw new Error("OVERPAYMENT");

  return {
    nextPaidMinor,
    remainingMinor: nextBalanceMinor,
    fullyPaid: nextBalanceMinor === 0,
  };
}
