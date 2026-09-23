import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { assessCancellation, cancellationChargePercent, daysUntilTravel } from "./cancellation-policy";

const date = (value: string) => new Date(value);

describe("cancellation policy", () => {
  it("uses calendar days rather than clock hours", () => {
    assert.equal(daysUntilTravel(date("2026-12-01T23:00:00.000Z"), date("2026-09-23T01:00:00.000Z")), 69);
  });

  it("maps every policy band correctly", () => {
    assert.equal(cancellationChargePercent(61), 30);
    assert.equal(cancellationChargePercent(60), 50);
    assert.equal(cancellationChargePercent(45), 50);
    assert.equal(cancellationChargePercent(44), 75);
    assert.equal(cancellationChargePercent(30), 75);
    assert.equal(cancellationChargePercent(29), 90);
    assert.equal(cancellationChargePercent(15), 90);
    assert.equal(cancellationChargePercent(14), 100);
    assert.equal(cancellationChargePercent(0), 100);
  });

  it("calculates the baseline charge and refund from the amount paid", () => {
    assert.deepStrictEqual(
      assessCancellation({
        totalMinor: 100000,
        balanceMinor: 70000,
        travelStart: date("2026-12-01T00:00:00.000Z"),
        requestedAt: date("2026-10-02T12:00:00.000Z"),
      }),
      {
        daysUntilTravel: 60,
        chargePercent: 50,
        policyBand: "45–60 days before travel",
        paidMinor: 30000,
        assessedChargeMinor: 15000,
        recommendedRefundMinor: 15000,
      },
    );
  });

  it("clamps past travel requests to the 0–14 day band", () => {
    const result = assessCancellation({
      totalMinor: 50000,
      balanceMinor: 0,
      travelStart: date("2026-09-20T00:00:00.000Z"),
      requestedAt: date("2026-09-23T00:00:00.000Z"),
    });
    assert.equal(result.daysUntilTravel, 0);
    assert.equal(result.chargePercent, 100);
    assert.equal(result.assessedChargeMinor, 50000);
    assert.equal(result.recommendedRefundMinor, 0);
  });
});
