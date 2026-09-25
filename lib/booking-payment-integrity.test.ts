import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { assessBookingPaymentIntegrity, assessBookingRefundIntegrity } from "./booking-payment-integrity";

describe("assessBookingPaymentIntegrity", () => {
  it("accepts a booking whose deposit is unpaid and whose balance excludes that deposit", () => {
    assert.deepStrictEqual(
      assessBookingPaymentIntegrity({
        totalMinor: 20000,
        depositMinor: 10000,
        balanceMinor: 10000,
        bookingCurrency: "USD",
        paidPayments: [],
      }),
      {
        ok: true,
        bookingCurrency: "USD",
        paymentCurrencies: [],
        paidMinor: 0,
        paidAgainstBalanceMinor: 0,
        expectedBalanceMinor: 10000,
      },
    );
  });


  it("accepts an exact full-payment ledger", () => {
    assert.deepStrictEqual(
      assessBookingPaymentIntegrity({
        totalMinor: 300000,
        depositMinor: 100000,
        balanceMinor: 0,
        bookingCurrency: "USD",
        paidPayments: [{ amountMinor: 300000, currency: "USD" }],
      }),
      {
        ok: true,
        bookingCurrency: "USD",
        paymentCurrencies: ["USD"],
        paidMinor: 300000,
        paidAgainstBalanceMinor: 200000,
        expectedBalanceMinor: 0,
      },
    );
  });

  it("accepts multiple partial payments when the stored balance matches the ledger", () => {
    assert.deepStrictEqual(
      assessBookingPaymentIntegrity({
        totalMinor: 300000,
        depositMinor: 100000,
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
        paidAgainstBalanceMinor: 150000,
        expectedBalanceMinor: 50000,
      },
    );
  });

  it("rejects a stored balance that diverges from paid payments", () => {
    const result = assessBookingPaymentIntegrity({
      totalMinor: 300000,
      depositMinor: 100000,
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
      depositMinor: 100000,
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
      depositMinor: 300000,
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
      depositMinor: 100000,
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


describe("assessBookingRefundIntegrity", () => {
  it("accepts processed refunds within gross paid", async () => {
    assert.deepStrictEqual(
      assessBookingRefundIntegrity({
        bookingCurrency: "USD",
        paidPayments: [{ amountMinor: 300000, currency: "USD" }],
        refunds: [{ amountMinor: 50000, currency: "USD", status: "PROCESSED" }],
      }),
      {
        ok: true,
        bookingCurrency: "USD",
        paidMinor: 300000,
        processedRefundMinor: 50000,
        netPaidMinor: 250000,
      },
    );
  });

  it("rejects processed refunds above gross paid", async () => {
    const result = assessBookingRefundIntegrity({
      bookingCurrency: "USD",
      paidPayments: [{ amountMinor: 300000, currency: "USD" }],
      refunds: [{ amountMinor: 350000, currency: "USD", status: "PROCESSED" }],
    });
    assert.equal(result.ok, false);
    assert.equal(result.error, "BOOKING_REFUNDS_EXCEED_PAID");
  });

  it("rejects refund currency mismatches", async () => {
    const result = assessBookingRefundIntegrity({
      bookingCurrency: "USD",
      paidPayments: [{ amountMinor: 300000, currency: "USD" }],
      refunds: [{ amountMinor: 50000, currency: "KES", status: "PROCESSED" }],
    });
    assert.equal(result.ok, false);
    assert.equal(result.error, "BOOKING_PAYMENT_CURRENCY_MISMATCH");
  });
});

