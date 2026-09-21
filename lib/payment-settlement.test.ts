import { describe, expect, it } from "node:test";
import { settlePayment } from "./payment-settlement";

describe("settlePayment", () => {
  it("calculates the remaining balance for a partial payment", () => {
    expect(
      settlePayment({
        bookingTotalMinor: 300000,
        alreadyPaidMinor: 100000,
        incomingAmountMinor: 50000,
      }),
    ).toEqual({
      nextPaidMinor: 150000,
      remainingMinor: 150000,
      fullyPaid: false,
    });
  });

  it("marks a booking fully paid when the payment reaches the total", () => {
    expect(
      settlePayment({
        bookingTotalMinor: 300000,
        alreadyPaidMinor: 200000,
        incomingAmountMinor: 100000,
      }),
    ).toEqual({
      nextPaidMinor: 300000,
      remainingMinor: 0,
      fullyPaid: true,
    });
  });

  it("rejects overpayment", () => {
    expect(() =>
      settlePayment({
        bookingTotalMinor: 300000,
        alreadyPaidMinor: 250000,
        incomingAmountMinor: 50001,
      }),
    ).toThrow("OVERPAYMENT");
  });

  it("rejects invalid amounts", () => {
    expect(() =>
      settlePayment({
        bookingTotalMinor: 0,
        alreadyPaidMinor: 0,
        incomingAmountMinor: 100,
      }),
    ).toThrow("INVALID_BOOKING_TOTAL");

    expect(() =>
      settlePayment({
        bookingTotalMinor: 1000,
        alreadyPaidMinor: -1,
        incomingAmountMinor: 100,
      }),
    ).toThrow("INVALID_PAID_TOTAL");

    expect(() =>
      settlePayment({
        bookingTotalMinor: 1000,
        alreadyPaidMinor: 0,
        incomingAmountMinor: 0,
      }),
    ).toThrow("INVALID_PAYMENT_AMOUNT");
  });
});
