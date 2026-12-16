import test from "node:test";
import assert from "node:assert/strict";
import { allocateRefundAcrossPayments } from "./refund-allocation";

const date = (value: string) => new Date(value);

test("allocates an approved refund across multiple Paystack payments in FIFO order", () => {
  const allocations = allocateRefundAcrossPayments({
    refundMinor: 15_000,
    payments: [
      {
        paymentId: "p2",
        transactionReference: "tx-2",
        amountMinor: 10_000,
        currency: "USD",
        createdAt: date("2026-09-02T00:00:00Z"),
      },
      {
        paymentId: "p1",
        transactionReference: "tx-1",
        amountMinor: 10_000,
        currency: "USD",
        createdAt: date("2026-09-01T00:00:00Z"),
      },
    ],
  });

  assert.deepEqual(allocations, [
    { paymentId: "p1", transactionReference: "tx-1", amountMinor: 10_000 },
    { paymentId: "p2", transactionReference: "tx-2", amountMinor: 5_000 },
  ]);
});

test("respects amounts already allocated to a payment", () => {
  const allocations = allocateRefundAcrossPayments({
    refundMinor: 8_000,
    payments: [
      {
        paymentId: "p1",
        transactionReference: "tx-1",
        amountMinor: 10_000,
        allocatedMinor: 7_000,
        currency: "USD",
        createdAt: date("2026-09-01T00:00:00Z"),
      },
      {
        paymentId: "p2",
        transactionReference: "tx-2",
        amountMinor: 10_000,
        currency: "USD",
        createdAt: date("2026-09-02T00:00:00Z"),
      },
    ],
  });

  assert.deepEqual(allocations, [
    { paymentId: "p1", transactionReference: "tx-1", amountMinor: 3_000 },
    { paymentId: "p2", transactionReference: "tx-2", amountMinor: 5_000 },
  ]);
});

test("rejects a refund larger than the refundable payment capacity", () => {
  assert.throws(
    () =>
      allocateRefundAcrossPayments({
        refundMinor: 15_001,
        payments: [
          {
            paymentId: "p1",
            transactionReference: "tx-1",
            amountMinor: 10_000,
            currency: "USD",
            createdAt: date("2026-09-01T00:00:00Z"),
          },
          {
            paymentId: "p2",
            transactionReference: "tx-2",
            amountMinor: 5_000,
            currency: "USD",
            createdAt: date("2026-09-02T00:00:00Z"),
          },
        ],
      }),
    /INSUFFICIENT_REFUNDABLE_PAYMENT_CAPACITY/,
  );
});
