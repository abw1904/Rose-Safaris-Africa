import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { isAllowedSupplierCostTransition, isSupplierCostStatus } from "./supplier-cost-policy";

describe("supplier cost policy", () => {
  it("accepts only supported statuses", () => {
    assert.equal(isSupplierCostStatus("ESTIMATED"), true);
    assert.equal(isSupplierCostStatus("PAID"), true);
    assert.equal(isSupplierCostStatus("REFUNDED"), false);
    assert.equal(isSupplierCostStatus(null), false);
  });

  it("allows the intended lifecycle transitions", () => {
    assert.equal(isAllowedSupplierCostTransition("ESTIMATED", "CONFIRMED"), true);
    assert.equal(isAllowedSupplierCostTransition("CONFIRMED", "PAID"), true);
    assert.equal(isAllowedSupplierCostTransition("CANCELLED", "ESTIMATED"), true);
    assert.equal(isAllowedSupplierCostTransition("PAID", "CANCELLED"), false);
    assert.equal(isAllowedSupplierCostTransition("ESTIMATED", "PAID"), false);
  });
});
