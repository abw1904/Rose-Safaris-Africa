export const BOOKING_CURRENCY = "USD" as const;

export function isBookingCurrency(value: unknown): value is typeof BOOKING_CURRENCY {
  return typeof value === "string" && value.toUpperCase() === BOOKING_CURRENCY;
}
