import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { calculateBookingFinance } from "./booking-finance";

const usd = (amountMinor: number, status: string) => ({ amountMinor, status, currency: "USD" });

describe("booking finance", () => {
  it("separates paid revenue from outstanding balance and supplier commitments", () => {
    const result = calculateBookingFinance({
      totalMinor: 100000,
      bookingCurrency: "USD",
      payments: [usd(30000, "PAID"), usd(5000, "PENDING")],
      supplierCosts: [usd(10000, "ESTIMATED"), usd(20000, "CONFIRMED"), usd(5000, "PAID")],
    });
    assert.equal(result.customerPaidMinor, 30000);
    assert.equal(result.customerOutstandingMinor, 70000);
    assert.equal(result.supplierProjectedMinor, 35000);
    assert.deepEqual(result.margin, {
      projectedMinor: 65000,
      committedMinor: 75000,
      cashAfterPaidSuppliersMinor: 25000,
    });
  });

  it("withholds margin when currencies do not match", () => {
    const result = calculateBookingFinance({
      totalMinor: 100000,
      bookingCurrency: "USD",
      payments: [usd(50000, "PAID")],
      supplierCosts: [{ amountMinor: 10000, status: "CONFIRMED", currency: "KES" }],
    });
    assert.equal(result.financialIntegrity, false);
    assert.equal(result.margin, null);
    assert.deepEqual(result.supplierCurrencies, ["KES"]);
  });
});
