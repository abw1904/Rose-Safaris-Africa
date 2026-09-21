import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { settlePayment } from "./payment-settlement";

describe("settlePayment", () => {
  it("calculates the remaining balance for a partial payment", () => {
    assert.deepStrictEqual(
      settlePayment({ bookingTotalMinor: 300000, alreadyPaidMinor: 100000, incomingAmountMinor: 50000 }),
      { nextPaidMinor: 150000, remainingMinor: 150000, fullyPaid: false },
    );
  });

  it("marks a booking fully paid when the payment reaches the total", () => {
    assert.deepStrictEqual(
      settlePayment({ bookingTotalMinor: 300000, alreadyPaidMinor: 200000, incomingAmountMinor: 100000 }),
      { nextPaidMinor: 300000, remainingMinor: 0, fullyPaid: true },
    );
  });

  it("rejects overpayment", () => {
    assert.throws(
      () => settlePayment({ bookingTotalMinor: 300000, alreadyPaidMinor: 250000, incomingAmountMinor: 50001 }),
      /OVERPAYMENT/,
    );
  });

  it("rejects invalid amounts", () => {
    assert.throws(
      () => settlePayment({ bookingTotalMinor: 0, alreadyPaidMinor: 0, incomingAmountMinor: 100 }),
      /INVALID_BOOKING_TOTAL/,
    );
    assert.throws(
      () => settlePayment({ bookingTotalMinor: 1000, alreadyPaidMinor: -1, incomingAmountMinor: 100 }),
      /INVALID_PAID_TOTAL/,
    );
    assert.throws(
      () => settlePayment({ bookingTotalMinor: 1000, alreadyPaidMinor: 0, incomingAmountMinor: 0 }),
      /INVALID_PAYMENT_AMOUNT/,
    );
  });
});
