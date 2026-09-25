import { NextResponse } from "next/server";
import { createHmac, timingSafeEqual } from "crypto";
import { prisma } from "@/lib/prisma";
import { settlePayment } from "@/lib/payment-settlement";
import { assessBookingPaymentIntegrity } from "@/lib/booking-payment-integrity";
import { writeAuditLog } from "@/lib/audit";
import { queueNotification } from "@/lib/notifications";
import { serializableTransaction } from "@/lib/serializable-transaction";
import { CANCELLATION_POLICY_PATH, CURRENT_CANCELLATION_POLICY_VERSION, CURRENT_TERMS_VERSION, TERMS_PATH } from "@/lib/policies";

function validSignature(payload: string, signature: string | null) {
  const secret = process.env.PAYSTACK_SECRET_KEY;
  if (!secret || !signature) return false;
  const expected = createHmac("sha512", secret).update(payload).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  return a.length === b.length && timingSafeEqual(a, b);
}

const MAX_WEBHOOK_BYTES = 256 * 1024;

async function readBodyWithLimit(request: Request) {
  const contentLength = request.headers.get("content-length");
  if (contentLength) {
    const length = Number(contentLength);
    if (!Number.isFinite(length) || length > MAX_WEBHOOK_BYTES) return null;
  }

  if (!request.body) return "";
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > MAX_WEBHOOK_BYTES) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const body = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(body);
}

export async function POST(request: Request) {
  const raw = await readBodyWithLimit(request);
  if (raw === null) {
    return NextResponse.json({ error: "Webhook payload too large." }, { status: 413 });
  }
  if (!validSignature(raw, request.headers.get("x-paystack-signature"))) {
    return NextResponse.json({ error: "Invalid webhook signature." }, { status: 401 });
  }

  try {
    let body: any;
    try {
      body = JSON.parse(raw);
    } catch {
      return NextResponse.json({ error: "Invalid webhook payload." }, { status: 400 });
    }

    if (typeof body?.event === "string" && body.event.startsWith("refund.")) {
      const transactionReference =
        typeof body?.data?.transaction_reference === "string"
          ? body.data.transaction_reference
          : "";
      const providerRefundReference =
        typeof body?.data?.refund_reference === "string"
          ? body.data.refund_reference
          : null;
      const providerStatus =
        typeof body?.data?.status === "string"
          ? body.data.status.toLowerCase()
          : body.event.replace("refund.", "");
      const amountMinor = Number(body?.data?.amount);
      const currency =
        typeof body?.data?.currency === "string"
          ? body.data.currency.toUpperCase()
          : "";

      if (
        !transactionReference ||
        !Number.isInteger(amountMinor) ||
        amountMinor <= 0 ||
        !currency
      ) {
        return NextResponse.json({ error: "Invalid refund event." }, { status: 400 });
      }

      const mappedStatus =
        providerStatus === "processed"
          ? "PROCESSED"
          : providerStatus === "processing"
            ? "PROCESSING"
            : providerStatus === "needs-attention"
              ? "NEEDS_ATTENTION"
              : providerStatus === "failed"
                ? "FAILED"
                : "PENDING";

      const result = await prisma.$transaction(async (tx) => {
        // The provider refund reference is the authoritative identifier for a
        // refund webhook. The original transaction reference can legitimately
        // occur on multiple refund allocations, so never select an allocation
        // by transaction reference alone when the provider gives us a refund ID.
        const allocationByProviderRefund = providerRefundReference
          ? await tx.refundAllocation.findUnique({
              where: { providerRefundId: providerRefundReference },
              include: { refund: { include: { cancellationRequest: true } } },
            })
          : null;

        const refundByProviderRefund = providerRefundReference
          ? await tx.refund.findUnique({
              where: { providerRefundId: providerRefundReference },
              include: { cancellationRequest: true },
            })
          : null;

        const allocationsByTransaction = await tx.refundAllocation.findMany({
          where: { providerTransactionReference: transactionReference },
          include: { refund: { include: { cancellationRequest: true } } },
        });

        if (
          !allocationByProviderRefund &&
          !refundByProviderRefund &&
          allocationsByTransaction.length > 1
        ) {
          throw new Error("REFUND_ALLOCATION_AMBIGUOUS");
        }

        const allocation =
          allocationByProviderRefund ??
          (allocationsByTransaction.length === 1 ? allocationsByTransaction[0] : null);

        const legacyRefunds =
          !allocation && !refundByProviderRefund
            ? await tx.refund.findMany({
                where: { providerTransactionReference: transactionReference },
                include: { cancellationRequest: true },
                take: 2,
              })
            : [];

        if (!allocation && !refundByProviderRefund && legacyRefunds.length > 1) {
          throw new Error("REFUND_ALLOCATION_AMBIGUOUS");
        }

        const refund =
          allocation?.refund ??
          refundByProviderRefund ??
          (allocationsByTransaction.length === 1
            ? allocationsByTransaction[0].refund
            : legacyRefunds[0] ?? null);

        if (!refund) return { found: false as const };

        // A Paystack refund webhook is tied to the original payment transaction.
        // For multi-payment refunds, the webhook amount is the allocation amount,
        // not the aggregate Refund amount.
        if (refund.currency.toUpperCase() !== currency) {
          throw new Error("REFUND_MISMATCH");
        }
        if (allocation) {
          if (allocation.amountMinor !== amountMinor || allocation.currency.toUpperCase() !== currency) {
            throw new Error("REFUND_ALLOCATION_MISMATCH");
          }
        } else if (refund.amountMinor !== amountMinor) {
          throw new Error("REFUND_MISMATCH");
        }

        const currentStatus = allocation?.status ?? refund.status;
        if (
          (currentStatus === "PROCESSED" && mappedStatus !== "PROCESSED") ||
          (currentStatus === "NEEDS_ATTENTION" && ["PENDING", "PROCESSING"].includes(mappedStatus)) ||
          (currentStatus === "PROCESSING" && mappedStatus === "PENDING") ||
          (currentStatus === "FAILED" && mappedStatus === "PENDING")
        ) {
          return {
            found: true as const,
            refund,
            cancellationRequestId: refund.cancellationRequestId,
            ignoredRegression: true,
          };
        }

        if (providerRefundReference) {
          const duplicateRefund = await tx.refund.findFirst({
            where: { providerRefundId: providerRefundReference, id: { not: refund.id } },
            select: { id: true },
          });
          const duplicateAllocation = await tx.refundAllocation.findFirst({
            where: {
              providerRefundId: providerRefundReference,
              ...(allocation ? { id: { not: allocation.id } } : {}),
            },
            select: { id: true },
          });
          if (duplicateRefund || duplicateAllocation) throw new Error("DUPLICATE_PROVIDER_REFUND_ID");
        }

        const providerRefundId = providerRefundReference ?? allocation?.providerRefundId ?? refund.providerRefundId;

        if (allocation) {
          await tx.refundAllocation.update({
            where: { id: allocation.id },
            data: {
              providerStatus,
              providerRefundId,
              status: mappedStatus,
              processedAt: mappedStatus === "PROCESSED"
                ? allocation.processedAt ?? new Date()
                : allocation.processedAt,
            },
          });

          const allocations = await tx.refundAllocation.findMany({
            where: { refundId: refund.id },
            select: { status: true, amountMinor: true, providerRefundId: true },
          });
          const aggregateStatus =
            allocations.length > 0 && allocations.every((item) => item.status === "PROCESSED")
              ? "PROCESSED"
              : allocations.some((item) => item.status === "NEEDS_ATTENTION")
                ? "NEEDS_ATTENTION"
                : allocations.some((item) => item.status === "PROCESSING" || item.status === "PENDING")
                  ? "PROCESSING"
                  : allocations.some((item) => item.status === "FAILED")
                    ? "FAILED"
                    : "PENDING";
          const processedAt = aggregateStatus === "PROCESSED" ? refund.processedAt ?? new Date() : refund.processedAt;
          const updated = await tx.refund.update({
            where: { id: refund.id },
            data: {
              providerStatus: aggregateStatus === "PROCESSED" ? "processed" : aggregateStatus.toLowerCase(),
              providerRefundId: allocations.length === 1 ? providerRefundId : null,
              providerTransactionReference: allocations.length === 1 ? transactionReference : null,
              status: aggregateStatus,
              processedAt,
            },
          });

          if (aggregateStatus === "PROCESSED" && refund.cancellationRequest.status !== "REFUNDED") {
            await tx.cancellationRequest.update({
              where: { id: refund.cancellationRequestId },
              data: { status: "REFUNDED", reviewedAt: new Date() },
            });
          }

          return { found: true as const, refund: updated, cancellationRequestId: refund.cancellationRequestId, ignoredRegression: false };
        }

        const updated = await tx.refund.update({
          where: { id: refund.id },
          data: {
            providerStatus,
            providerRefundId,
            status: mappedStatus,
            processedAt: mappedStatus === "PROCESSED" ? refund.processedAt ?? new Date() : refund.processedAt,
          },
        });

        if (mappedStatus === "PROCESSED" && refund.cancellationRequest.status !== "REFUNDED") {
          await tx.cancellationRequest.update({
            where: { id: refund.cancellationRequestId },
            data: { status: "REFUNDED", reviewedAt: new Date() },
          });
        }

        return { found: true as const, refund: updated, cancellationRequestId: refund.cancellationRequestId, ignoredRegression: false };
      }, { isolationLevel: "Serializable" });

      if (!result.found) {
        return NextResponse.json({ ok: true, ignored: true, reason: "REFUND_NOT_TRACKED" });
      }

      await writeAuditLog({
        action: result.ignoredRegression ? "PAYSTACK_REFUND_REGRESSION_IGNORED" : "PAYSTACK_REFUND_" + mappedStatus,
        entityType: "Refund",
        entityId: result.refund.id,
        metadata: {
          providerTransactionReference: transactionReference,
          providerRefundId: result.refund.providerRefundId,
          providerStatus,
          amountMinor,
          currency,
        },
      });

      return NextResponse.json({ ok: true, status: mappedStatus });
    }

    if (body?.event !== "charge.success") return NextResponse.json({ ok: true, ignored: true });

    const reference = typeof body?.data?.reference === "string" ? body.data.reference : "";
    const amountMinor = Number(body?.data?.amount);
    const currency = typeof body?.data?.currency === "string" ? body.data.currency.toUpperCase() : "";
    if (!reference || !Number.isInteger(amountMinor) || amountMinor <= 0 || !currency) {
      return NextResponse.json({ error: "Invalid payment event." }, { status: 400 });
    }

    const result = await serializableTransaction(async (tx) => {
      const pending = await tx.payment.findUnique({ where: { transactionId: reference } });
      if (!pending) throw new Error("PAYMENT_NOT_FOUND");
      if (pending.status === "PAID") return { duplicate: true, remainingMinor: 0, paymentId: null, bookingId: null, fullyPaid: false };
      if (pending.provider !== "PAYSTACK") throw new Error("PROVIDER_MISMATCH");
      const expectedProviderAmount = pending.providerAmountMinor ?? pending.amountMinor;
      const expectedProviderCurrency = (pending.providerCurrency ?? pending.currency).toUpperCase();
      if (expectedProviderAmount !== amountMinor || expectedProviderCurrency !== currency) throw new Error("PAYMENT_MISMATCH");

      const booking = await tx.booking.findUnique({ where: { id: pending.bookingId } });
      if (!booking) throw new Error("BOOKING_NOT_FOUND");

      if (pending.currency.toUpperCase() !== booking.currency.toUpperCase()) throw new Error("BOOKING_PAYMENT_CURRENCY_MISMATCH");

      const paidPayments = await tx.payment.findMany({
        where: { bookingId: booking.id, status: "PAID" },
        select: { amountMinor: true, currency: true },
      });
      const integrity = assessBookingPaymentIntegrity({
        totalMinor: booking.totalMinor,
        depositMinor: booking.depositMinor,
        balanceMinor: booking.balanceMinor,
        bookingCurrency: booking.currency,
        paidPayments,
      });
      if (!integrity.ok) throw new Error(integrity.error);

      // amountMinor is the Paystack provider amount (KES in the current
      // configuration). Settlement must use the booking-ledger amount (USD),
      // which is stored on the pending payment. The provider amount was already
      // verified above against providerAmountMinor/providerCurrency.
      const settlement = settlePayment({
        bookingTotalMinor: booking.totalMinor,
        bookingDepositMinor: booking.depositMinor,
        bookingBalanceMinor: booking.balanceMinor,
        alreadyPaidMinor: integrity.paidMinor,
        incomingAmountMinor: pending.amountMinor,
      });

      const receivedAt = body?.data?.paid_at ? new Date(body.data.paid_at) : new Date();
      await tx.payment.update({
        where: { id: pending.id },
        data: { status: "PAID", receivedAt },
      });

      await tx.booking.update({
        where: { id: booking.id },
        data: {
          balanceMinor: settlement.remainingMinor,
          status: settlement.fullyPaid ? "CONFIRMED" : booking.status,
        },
      });

      return { duplicate: false, remainingMinor: settlement.remainingMinor, paymentId: pending.id, bookingId: booking.id, fullyPaid: settlement.fullyPaid };
    });

    if (!result.duplicate && result.paymentId && result.bookingId) {
      const payment = await prisma.payment.findUnique({ where: { id: result.paymentId }, include: { booking: { include: { customer: true } } } });
      if (payment) {
        const baseUrl = process.env.BETTER_AUTH_URL || process.env.URL || "";
        const policyPayload = {
          termsUrl: `${baseUrl}${TERMS_PATH}`,
          cancellationUrl: `${baseUrl}${CANCELLATION_POLICY_PATH}`,
          policyVersion: `Terms ${CURRENT_TERMS_VERSION}; Cancellation ${CURRENT_CANCELLATION_POLICY_VERSION}`,
        };
        const remainingFormatted = `${payment.currency} ${(result.remainingMinor / 100).toFixed(2)}`;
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
        if (result.fullyPaid) {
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
        await writeAuditLog({ action: "PAYMENT_RECEIVED", entityType: "Payment", entityId: payment.id, metadata: { bookingId: payment.bookingId, amountMinor, currency, reference } }).catch((error) => console.error("Payment audit log error", error));
      }
    }
    return NextResponse.json({ ok: true, duplicate: result.duplicate, remainingMinor: result.remainingMinor });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "REFUND_ALLOCATION_AMBIGUOUS") {
      return NextResponse.json(
        { error: "The refund webhook could not be matched uniquely to a refund allocation." },
        { status: 409 },
      );
    }
    if (message === "PAYMENT_NOT_FOUND") return NextResponse.json({ error: "Payment reference not found." }, { status: 404 });
    if (message === "BOOKING_NOT_FOUND") return NextResponse.json({ error: "Booking not found." }, { status: 404 });
    if (
      message === "PROVIDER_MISMATCH" ||
      message === "PAYMENT_MISMATCH" ||
      message === "OVERPAYMENT" ||
      message === "REFUND_MISMATCH" ||
      message === "REFUND_ALLOCATION_MISMATCH" ||
      message === "BOOKING_PAYMENT_CURRENCY_MISMATCH" ||
      message === "DUPLICATE_PROVIDER_REFUND_ID" ||
      message === "BOOKING_PAID_EXCEEDS_TOTAL" ||
      message === "BOOKING_BALANCE_MISMATCH" ||
      message === "INVALID_BOOKING_TOTAL" ||
      message === "INVALID_BOOKING_DEPOSIT" ||
      message === "INVALID_BOOKING_BALANCE"
    ) {
      return NextResponse.json({ error: "Payment could not be reconciled safely." }, { status: 409 });
    }
    console.error("Paystack webhook error", error);
    return NextResponse.json({ error: "Unable to process payment event." }, { status: 500 });
  }
}
