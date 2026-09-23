export const CANCELLATION_BANDS = [
  { minDays: 61, chargePercent: 30, label: "61+ days before travel" },
  { minDays: 45, chargePercent: 50, label: "45–60 days before travel" },
  { minDays: 30, chargePercent: 75, label: "30–44 days before travel" },
  { minDays: 15, chargePercent: 90, label: "15–29 days before travel" },
  { minDays: 0, chargePercent: 100, label: "0–14 days before travel" },
] as const;

function utcDateOnly(value: Date): number {
  return Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate());
}

export function daysUntilTravel(travelStart: Date, requestedAt: Date): number {
  if (!(travelStart instanceof Date) || Number.isNaN(travelStart.getTime())) throw new Error("INVALID_TRAVEL_DATE");
  if (!(requestedAt instanceof Date) || Number.isNaN(requestedAt.getTime())) throw new Error("INVALID_REQUEST_DATE");
  return Math.max(0, Math.floor((utcDateOnly(travelStart) - utcDateOnly(requestedAt)) / 86_400_000));
}

export function cancellationChargePercent(days: number): number {
  if (!Number.isInteger(days) || days < 0) throw new Error("INVALID_DAYS");
  return CANCELLATION_BANDS.find((band) => days >= band.minDays)?.chargePercent ?? 100;
}

export function assessCancellation({
  totalMinor,
  balanceMinor,
  travelStart,
  requestedAt,
}: {
  totalMinor: number;
  balanceMinor: number;
  travelStart: Date;
  requestedAt: Date;
}) {
  if (!Number.isInteger(totalMinor) || totalMinor < 0) throw new Error("INVALID_TOTAL");
  if (!Number.isInteger(balanceMinor) || balanceMinor < 0 || balanceMinor > totalMinor) throw new Error("INVALID_BALANCE");

  const paidMinor = totalMinor - balanceMinor;
  const days = daysUntilTravel(travelStart, requestedAt);
  const chargePercent = cancellationChargePercent(days);
  const assessedChargeMinor = Math.round((paidMinor * chargePercent) / 100);
  const recommendedRefundMinor = paidMinor - assessedChargeMinor;
  const band = CANCELLATION_BANDS.find((item) => days >= item.minDays) ?? CANCELLATION_BANDS[CANCELLATION_BANDS.length - 1];

  return {
    daysUntilTravel: days,
    chargePercent,
    policyBand: band.label,
    paidMinor,
    assessedChargeMinor,
    recommendedRefundMinor,
  };
}
