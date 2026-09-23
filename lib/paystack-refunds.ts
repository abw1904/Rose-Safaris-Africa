import { BOOKING_CURRENCY } from "@/lib/currency";

type PaystackRefundResponse = {
  status?: boolean;
  message?: string;
  data?: {
    id?: number;
    amount?: number;
    currency?: string;
    status?: string;
    transaction?: { reference?: string };
  };
};

export type InitiatedPaystackRefund = {
  refundId: string;
  providerTransactionReference: string;
  providerStatus: string;
  amountMinor: number;
  currency: typeof BOOKING_CURRENCY;
};

export async function initiatePaystackRefund({
  transactionReference,
  amountMinor,
  currency,
  merchantNote,
  customerNote,
}: {
  transactionReference: string;
  amountMinor: number;
  currency: string;
  merchantNote: string;
  customerNote: string;
}): Promise<InitiatedPaystackRefund> {
  const secret = process.env.PAYSTACK_SECRET_KEY;
  if (!secret) throw new Error("PAYSTACK_NOT_CONFIGURED");
  if (!transactionReference) throw new Error("PAYSTACK_TRANSACTION_REFERENCE_REQUIRED");
  if (!Number.isInteger(amountMinor) || amountMinor <= 0) throw new Error("INVALID_REFUND_AMOUNT");
  if (currency.toUpperCase() !== BOOKING_CURRENCY) throw new Error("UNSUPPORTED_REFUND_CURRENCY");

  const response = await fetch("https://api.paystack.co/refund", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secret}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      transaction: transactionReference,
      amount: amountMinor,
      currency: BOOKING_CURRENCY,
      merchant_note: merchantNote.slice(0, 2000),
      customer_note: customerNote.slice(0, 1000),
    }),
    cache: "no-store",
  });

  const body = (await response.json()) as PaystackRefundResponse;
  const providerStatus = typeof body.data?.status === "string" ? body.data.status.toLowerCase() : "";

  if (!response.ok || body.status !== true || !body.data?.transaction?.reference || !body.data?.id || !providerStatus) {
    const error = new Error(body.message || "PAYSTACK_REFUND_FAILED");
    error.name = "PAYSTACK_REFUND_FAILED";
    throw error;
  }

  if (body.data.currency?.toUpperCase() !== BOOKING_CURRENCY || body.data.amount !== amountMinor) {
    throw new Error("PAYSTACK_REFUND_MISMATCH");
  }

  return {
    refundId: String(body.data.id),
    providerTransactionReference: body.data.transaction.reference,
    providerStatus,
    amountMinor,
    currency: BOOKING_CURRENCY,
  };
}
