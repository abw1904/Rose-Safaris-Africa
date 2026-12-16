export type FinanceLine = { amountMinor: number; status: string; currency: string };

export function calculateBookingFinance({
  totalMinor,
  bookingCurrency,
  payments,
  supplierCosts,
}: {
  totalMinor: number;
  bookingCurrency: string;
  payments: FinanceLine[];
  supplierCosts: FinanceLine[];
}) {
  const paymentCurrencies = [...new Set(payments.map((item) => item.currency))];
  const supplierCurrencies = [...new Set(supplierCosts.map((item) => item.currency))];
  const paymentCurrencyMismatch = paymentCurrencies.some((currency) => currency !== bookingCurrency);
  const supplierCurrencyMismatch = supplierCurrencies.some((currency) => currency !== bookingCurrency);
  const financialIntegrity = !paymentCurrencyMismatch && !supplierCurrencyMismatch;

  const customerPaidMinor = payments
    .filter((item) => item.status === "PAID" && item.currency === bookingCurrency)
    .reduce((sum, item) => sum + item.amountMinor, 0);
  const customerOutstandingMinor = Math.max(totalMinor - customerPaidMinor, 0);
  const supplierEstimatedMinor = supplierCosts
    .filter((item) => item.status === "ESTIMATED" && item.currency === bookingCurrency)
    .reduce((sum, item) => sum + item.amountMinor, 0);
  const supplierConfirmedMinor = supplierCosts
    .filter((item) => item.status === "CONFIRMED" && item.currency === bookingCurrency)
    .reduce((sum, item) => sum + item.amountMinor, 0);
  const supplierPaidMinor = supplierCosts
    .filter((item) => item.status === "PAID" && item.currency === bookingCurrency)
    .reduce((sum, item) => sum + item.amountMinor, 0);
  const supplierCommittedMinor = supplierConfirmedMinor + supplierPaidMinor;
  const supplierProjectedMinor = supplierEstimatedMinor + supplierCommittedMinor;

  return {
    paymentCurrencies,
    supplierCurrencies,
    paymentCurrencyMismatch,
    supplierCurrencyMismatch,
    financialIntegrity,
    customerPaidMinor,
    customerOutstandingMinor,
    supplierEstimatedMinor,
    supplierConfirmedMinor,
    supplierPaidMinor,
    supplierCommittedMinor,
    supplierProjectedMinor,
    margin: financialIntegrity ? {
      projectedMinor: totalMinor - supplierProjectedMinor,
      committedMinor: totalMinor - supplierCommittedMinor,
      cashAfterPaidSuppliersMinor: customerPaidMinor - supplierPaidMinor,
    } : null,
  };
}
