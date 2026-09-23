export const SUPPLIER_COST_STATUSES = ["ESTIMATED", "CONFIRMED", "PAID", "CANCELLED"] as const;
export type SupplierCostStatus = (typeof SUPPLIER_COST_STATUSES)[number];

const ALLOWED_TRANSITIONS: Record<SupplierCostStatus, readonly SupplierCostStatus[]> = {
  ESTIMATED: ["ESTIMATED", "CONFIRMED", "CANCELLED"],
  CONFIRMED: ["CONFIRMED", "PAID", "CANCELLED"],
  PAID: ["PAID"],
  CANCELLED: ["CANCELLED", "ESTIMATED"],
};

export function isSupplierCostStatus(value: unknown): value is SupplierCostStatus {
  return typeof value === "string" && SUPPLIER_COST_STATUSES.includes(value as SupplierCostStatus);
}

export function isAllowedSupplierCostTransition(from: SupplierCostStatus, to: SupplierCostStatus): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to);
}
