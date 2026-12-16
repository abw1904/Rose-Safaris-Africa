import { prisma } from "@/lib/prisma";
import { settlePayment } from "@/lib/payment-settlement";
import { assessBookingPaymentIntegrity } from "@/lib/booking-payment-integrity";
import { writeAuditLog } from "@/lib/audit";
import { queueNotification } from "@/lib/notifications";
import { CANCELLATION_POLICY_PATH, CURRENT_CANCELLATION_POLICY_VERSION, CURRENT_TERMS_VERSION, TERMS_PATH } from "@/lib/policies";

type PaystackVerification = {
  status?: boolean;
  message?: string;
  data?: {
    status?: string;
    reference?: string;
    amount?: number;
    currency?: string;
    paid_at?: string;
  };
};

export async function reconcilePendingPayments(limit = 20) {
  const secret = process.env.PAYSTACK_SECRET_KEY;
  if (!secret) return { checked: 0, paid: 0, failed: 0 };

  const cutoff = new Date(Date.now() - 10 * 60 * 1000);
  const pending = await prisma.payment.findMany({
    where: {
      provider: "PAYSTACK",
      status: "PENDING",
      createdAt: { lt: cutoff },
    },
    include: { booking: { include: { customer: true } } },
    orderBy: { createdAt: "asc" },
    take: limit,
  });

  let paid = 0;
  let failed = 0;

  for (const payment of pending) {
    if (!payment.transactionId) continue;

    try {
      const response = await fetch(
        `https://api.paystack.co/transaction/verify/${encodeURIComponent(payment.transactionId)}`,
        {
          headers: { Authorization: `Bearer ${secret}` },
          cache: "no-store",
        },
      );

      const result = (await response.json()) as PaystackVerification;
      const remoteStatus = result.data?.status;
      const remoteAmount = result.data?.amount;
      const remoteCurrency = result.data?.currency?.toUpperCase();

      if (
        response.ok &&
        result.status === true &&
        remoteStatus === "success" &&
        remoteAmount === payment.amountMinor &&
        remoteCurrency === payment.currency.toUpperCase()
      ) {
        const settlement = await prisma.$transaction(async (tx) => {
          const current = await tx.payment.findUnique({
            where: { id: payment.id },
            include: { booking: true },
          });

          if (!current || current.status !== "PENDING") return null;

          if (current.currency.toUpperCase() !== current.booking.currency.toUpperCase()) {
            throw new Error("BOOKING_PAYMENT_CURRENCY_MISMATCH");
          }

          const paidPayments = await tx.payment.findMany({
            where: { bookingId: current.bookingId, status: "PAID" },
            select: { amountMinor: true, currency: true },
          });
          const integrity = assessBookingPaymentIntegrity({
            totalMinor: current.booking.totalMinor,
            depositMinor: current.booking.depositMinor,
            balanceMinor: current.booking.balanceMinor,
            bookingCurrency: current.booking.currency,
            paidPayments,
          });
          if (!integrity.ok) throw new Error(integrity.error);

          const settlementResult = settlePayment({
            bookingTotalMinor: current.booking.totalMinor,
            bookingDepositMinor: current.booking.depositMinor,
            bookingBalanceMinor: current.booking.balanceMinor,
            alreadyPaidMinor: integrity.paidMinor,
            incomingAmountMinor: current.amountMinor,
          });

          const verifiedPaidAt = result.data?.paid_at ? new Date(result.data.paid_at) : null;
          const receivedAt = verifiedPaidAt && !Number.isNaN(verifiedPaidAt.getTime()) ? verifiedPaidAt : new Date();

          await tx.payment.update({
            where: { id: current.id },
            data: { status: "PAID", receivedAt },
          });

          await tx.booking.update({
            where: { id: current.bookingId },
            data: {
              balanceMinor: settlementResult.remainingMinor,
              status: settlementResult.fullyPaid ? "CONFIRMED" : current.booking.status,
            },
          });

          return settlementResult;
        }, { isolationLevel: "Serializable" });

        if (settlement) {
          const remainingFormatted = `${payment.currency} ${(settlement.remainingMinor / 100).toFixed(2)}`;
          const baseUrl = process.env.BETTER_AUTH_URL || process.env.URL || "";
          const policyPayload = {
            termsUrl: `${baseUrl}${TERMS_PATH}`,
            cancellationUrl: `${baseUrl}${CANCELLATION_POLICY_PATH}`,
            policyVersion: `Terms ${CURRENT_TERMS_VERSION}; Cancellation ${CURRENT_CANCELLATION_POLICY_VERSION}`,
          };
          await queueNotification({
            type: "PAYMENT_RECEIVED",
            recipientEmail: payment.booking.customer.email,
            recipientName: payment.booking.customer.name,
            subject: "Payment received by Rose Safaris Africa",
            payload: {
              bookingReference: payment.booking.reference,
              remainingFormatted,
              portalUrl: `${baseUrl}/account`,
              ...policyPayload,
            },
            dedupeKey: `PAYMENT_RECEIVED:${payment.id}`,
          }).catch((error) => console.error("Payment received notification queue error", error));

          if (settlement.fullyPaid) {
            await queueNotification({
              type: "BOOKING_CONFIRMED",
              recipientEmail: payment.booking.customer.email,
              recipientName: payment.booking.customer.name,
              subject: "Your Rose Safaris Africa booking is confirmed",
              payload: {
                bookingReference: payment.booking.reference,
                portalUrl: `${baseUrl}/account`,
                ...policyPayload,
              },
              dedupeKey: `BOOKING_CONFIRMED:${payment.booking.id}`,
            }).catch((error) => console.error("Booking confirmation notification queue error", error));
          }

          await writeAuditLog({
            action: "PAYMENT_RECONCILED",
            entityType: "Payment",
            entityId: payment.id,
            metadata: {
              bookingId: payment.bookingId,
              amountMinor: payment.amountMinor,
              currency: payment.currency,
              reference: payment.transactionId,
            },
          }).catch((error) => console.error("Payment reconciliation audit log error", error));

          paid++;
        }
      } else if (
        response.ok &&
        result.status === true &&
        ["failed", "abandoned", "reversed"].includes(remoteStatus || "")
      ) {
        const updated = await prisma.payment.updateMany({
          where: { id: payment.id, status: "PENDING" },
          data: { status: "FAILED" },
        });
        if (updated.count) {
          await queueNotification({
            type: "PAYMENT_FAILED",
            recipientEmail: payment.booking.customer.email,
            recipientName: payment.booking.customer.name,
            subject: "Rose Safaris Africa payment update",
            payload: {
              bookingReference: payment.booking.reference,
              portalUrl: (process.env.BETTER_AUTH_URL || process.env.URL || "") + "/account",
            },
            dedupeKey: "PAYMENT_FAILED:" + payment.id,
          }).catch(error => console.error("Payment failure notification queue error", error));
          await writeAuditLog({
            action: "PAYMENT_RECONCILIATION_FAILED",
            entityType: "Payment",
            entityId: payment.id,
            metadata: {
              bookingId: payment.bookingId,
              amountMinor: payment.amountMinor,
              currency: payment.currency,
              reference: payment.transactionId,
              gatewayStatus: remoteStatus,
            },
          });
          failed++;
        }
      }
    } catch (error) {
      console.error("Pending payment reconciliation error", {
        paymentId: payment.id,
        error,
      });
    }
  }

  return { checked: pending.length, paid, failed };
}
