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

export type PaystackRefundStatus = "pending" | "processing" | "needs-attention" | "failed" | "processed";

export type PaystackRefundStatusResult = {
  refundId: string;
  providerTransactionReference: string;
  providerStatus: PaystackRefundStatus;
  amountMinor: number;
  currency: typeof BOOKING_CURRENCY;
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

  const refundData = body.data;
  const transaction = refundData.transaction;
  if (
    typeof refundData.currency !== "string" ||
    refundData.currency.toUpperCase() !== BOOKING_CURRENCY ||
    refundData.amount !== amountMinor ||
    typeof transaction?.reference !== "string"
  ) {
    throw new Error("PAYSTACK_REFUND_MISMATCH");
  }

  return {
    refundId: String(refundData.id),
    providerTransactionReference: transaction.reference,
    providerStatus,
    amountMinor,
    currency: BOOKING_CURRENCY,
  };
}


export async function fetchPaystackRefund(refundId: string): Promise<PaystackRefundStatusResult> {
  const secret = process.env.PAYSTACK_SECRET_KEY;
  if (!secret) throw new Error("PAYSTACK_NOT_CONFIGURED");
  if (!/^\d+$/.test(refundId)) throw new Error("PAYSTACK_REFUND_ID_REQUIRED");

  const response = await fetch(`https://api.paystack.co/refund/${encodeURIComponent(refundId)}`, {
    headers: { Authorization: `Bearer ${secret}` },
    cache: "no-store",
  });
  const body = (await response.json()) as PaystackRefundResponse;
  const status = typeof body.data?.status === "string" ? body.data.status.toLowerCase() : "";

  if (!response.ok || body.status !== true || !body.data?.id || !body.data?.transaction?.reference || !status) {
    throw new Error(body.message || "PAYSTACK_REFUND_LOOKUP_FAILED");
  }

  if (!["pending", "processing", "needs-attention", "failed", "processed"].includes(status)) {
    throw new Error("PAYSTACK_REFUND_STATUS_UNSUPPORTED");
  }
  const amountMinor = body.data?.amount;
  const currency = body.data?.currency;
  if (typeof amountMinor !== "number" || !Number.isInteger(amountMinor) || amountMinor <= 0) {
    throw new Error("PAYSTACK_REFUND_MISMATCH");
  }
  if (typeof currency !== "string" || currency.toUpperCase() !== BOOKING_CURRENCY) {
    throw new Error("PAYSTACK_REFUND_MISMATCH");
  }

  const refundData = body.data;
  if (!refundData?.id || !refundData.transaction?.reference) {
    throw new Error("PAYSTACK_REFUND_LOOKUP_FAILED");
  }

  return {
    refundId: String(body.data.id),
    providerTransactionReference: body.data.transaction.reference,
    providerStatus: status as PaystackRefundStatus,
    amountMinor,
    currency: BOOKING_CURRENCY,
  };
}
