import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { assessBookingPaymentIntegrity } from "./booking-payment-integrity";

describe("assessBookingPaymentIntegrity", () => {
  it("accepts an exact full-payment ledger", () => {
    assert.deepStrictEqual(
      assessBookingPaymentIntegrity({
        totalMinor: 300000,
        balanceMinor: 0,
        bookingCurrency: "USD",
        paidPayments: [{ amountMinor: 300000, currency: "USD" }],
      }),
      {
        ok: true,
        bookingCurrency: "USD",
        paymentCurrencies: ["USD"],
        paidMinor: 300000,
        expectedBalanceMinor: 0,
      },
    );
  });

  it("accepts multiple partial payments when the stored balance matches the ledger", () => {
    assert.deepStrictEqual(
      assessBookingPaymentIntegrity({
        totalMinor: 300000,
        balanceMinor: 50000,
        bookingCurrency: "USD",
        paidPayments: [
          { amountMinor: 150000, currency: "USD" },
          { amountMinor: 100000, currency: "USD" },
        ],
      }),
      {
        ok: true,
        bookingCurrency: "USD",
        paymentCurrencies: ["USD"],
        paidMinor: 250000,
        expectedBalanceMinor: 50000,
      },
    );
  });

  it("rejects a stored balance that diverges from paid payments", () => {
    const result = assessBookingPaymentIntegrity({
      totalMinor: 300000,
      balanceMinor: 60000,
      bookingCurrency: "USD",
      paidPayments: [{ amountMinor: 250000, currency: "USD" }],
    });

    assert.equal(result.ok, false);
    assert.equal(result.error, "BOOKING_BALANCE_MISMATCH");
  });

  it("rejects a payment currency mismatch", () => {
    const result = assessBookingPaymentIntegrity({
      totalMinor: 300000,
      balanceMinor: 50000,
      bookingCurrency: "USD",
      paidPayments: [{ amountMinor: 250000, currency: "KES" }],
    });

    assert.equal(result.ok, false);
    assert.equal(result.error, "BOOKING_PAYMENT_CURRENCY_MISMATCH");
  });

  it("rejects a non-USD booking currency", () => {
    const result = assessBookingPaymentIntegrity({
      totalMinor: 300000,
      balanceMinor: 0,
      bookingCurrency: "KES",
      paidPayments: [{ amountMinor: 300000, currency: "KES" }],
    });

    assert.equal(result.ok, false);
    assert.equal(result.error, "BOOKING_PAYMENT_CURRENCY_MISMATCH");
  });

  it("rejects paid amounts above the booking total", () => {
    const result = assessBookingPaymentIntegrity({
      totalMinor: 300000,
      balanceMinor: 0,
      bookingCurrency: "USD",
      paidPayments: [
        { amountMinor: 200000, currency: "USD" },
        { amountMinor: 150000, currency: "USD" },
      ],
    });

    assert.equal(result.ok, false);
    assert.equal(result.error, "BOOKING_PAID_EXCEEDS_TOTAL");
  });
});
