export const BOOKING_CURRENCY = "USD" as const;

export function isBookingCurrency(value: unknown): value is typeof BOOKING_CURRENCY {
  return typeof value === "string" && value.toUpperCase() === BOOKING_CURRENCY;
}

export function getPaystackPaymentCurrency(): "KES" | "USD" {
  const value = (process.env.PAYSTACK_PAYMENT_CURRENCY || "KES").trim().toUpperCase();

  if (value !== "KES" && value !== "USD") {
    throw new Error("PAYSTACK_PAYMENT_CURRENCY must be KES or USD.");
  }

  return value;
}

export function getUsdKesRate(): number {
  const rate = Number(process.env.PAYSTACK_USD_KES_RATE);

  if (!Number.isFinite(rate) || rate <= 0) {
    throw new Error("PAYSTACK_USD_KES_RATE must be a positive number.");
  }

  return rate;
}

export function convertBookingMinorToPaystackMinor(
  amountMinor: number,
  currency: "KES" | "USD",
) {
  if (!Number.isInteger(amountMinor) || amountMinor <= 0) {
    throw new Error("INVALID_PAYMENT_AMOUNT");
  }

  if (currency === BOOKING_CURRENCY) {
    return { amountMinor, fxRateBps: 10000 };
  }

  const rate = getUsdKesRate();

  return {
    amountMinor: Math.round(amountMinor * rate),
    fxRateBps: Math.round(rate * 100),
  };
}
