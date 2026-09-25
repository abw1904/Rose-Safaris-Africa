import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { settlePayment } from "./payment-settlement";

describe("settlePayment", () => {
  it("keeps the contractual balance unchanged when the initial deposit is paid", () => {
    assert.deepStrictEqual(
      settlePayment({
        bookingTotalMinor: 300000,
        bookingDepositMinor: 100000,
        bookingBalanceMinor: 200000,
        alreadyPaidMinor: 0,
        incomingAmountMinor: 100000,
      }),
      { nextPaidMinor: 100000, remainingMinor: 200000, fullyPaid: false },
    );
  });

  it("reduces the outstanding balance for a balance payment", () => {
    assert.deepStrictEqual(
      settlePayment({
        bookingTotalMinor: 300000,
        bookingDepositMinor: 100000,
        bookingBalanceMinor: 200000,
        alreadyPaidMinor: 100000,
        incomingAmountMinor: 50000,
      }),
      { nextPaidMinor: 150000, remainingMinor: 150000, fullyPaid: false },
    );
  });

  it("marks a booking fully paid after the balance is settled", () => {
    assert.deepStrictEqual(
      settlePayment({
        bookingTotalMinor: 300000,
        bookingDepositMinor: 100000,
        bookingBalanceMinor: 100000,
        alreadyPaidMinor: 200000,
        incomingAmountMinor: 100000,
      }),
      { nextPaidMinor: 300000, remainingMinor: 0, fullyPaid: true },
    );
  });

  it("rejects overpayment", () => {
    assert.throws(
      () => settlePayment({
        bookingTotalMinor: 300000,
        bookingDepositMinor: 100000,
        bookingBalanceMinor: 50000,
        alreadyPaidMinor: 250000,
        incomingAmountMinor: 50001,
      }),
      /OVERPAYMENT/,
    );
  });

  it("rejects invalid amounts", () => {
    assert.throws(
      () => settlePayment({
        bookingTotalMinor: 0,
        bookingDepositMinor: 0,
        bookingBalanceMinor: 0,
        alreadyPaidMinor: 0,
        incomingAmountMinor: 100,
      }),
      /INVALID_BOOKING_TOTAL/,
    );
    assert.throws(
      () => settlePayment({
        bookingTotalMinor: 1000,
        bookingDepositMinor: 100,
        bookingBalanceMinor: 900,
        alreadyPaidMinor: -1,
        incomingAmountMinor: 100,
      }),
      /INVALID_PAID_TOTAL/,
    );
    assert.throws(
      () => settlePayment({
        bookingTotalMinor: 1000,
        bookingDepositMinor: 100,
        bookingBalanceMinor: 900,
        alreadyPaidMinor: 0,
        incomingAmountMinor: 0,
      }),
      /INVALID_PAYMENT_AMOUNT/,
    );
  });
});
