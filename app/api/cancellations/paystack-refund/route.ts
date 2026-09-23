import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/require-admin";
import { initiatePaystackRefund } from "@/lib/paystack-refunds";
import { writeAuditLog } from "@/lib/audit";
import { queueNotification } from "@/lib/notifications";


function isKnownRefundInitiationFailure(message: string) {
  return message === "PAYSTACK_NOT_CONFIGURED" || message === "PAYSTACK_REFUND_MISMATCH";
}

function mapRefundStatus(value: string) {
  if (value === "processed") return "PROCESSED" as const;
  if (value === "processing") return "PROCESSING" as const;
  if (value === "needs-attention") return "NEEDS_ATTENTION" as const;
  if (value === "failed") return "FAILED" as const;
  return "PENDING" as const;
}

export async function POST(request: Request) {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;

  try {
    const body = await request.json();
    const cancellationRequestId = typeof body?.cancellationRequestId === "string" ? body.cancellationRequestId : "";
    if (!cancellationRequestId) {
      return NextResponse.json({ error: "Cancellation request ID is required." }, { status: 400 });
    }

    const claim = await prisma.$transaction(async (tx) => {
      const cancellation = await tx.cancellationRequest.findUnique({
        where: { id: cancellationRequestId },
        include: {
          booking: {
            include: {
              customer: true,
              payments: {
                where: { provider: "PAYSTACK", status: "PAID" },
                orderBy: { createdAt: "desc" },
              },
            },
          },
          refund: true,
        },
      });

      if (!cancellation) return { kind: "NOT_FOUND" as const };
      if (cancellation.status !== "APPROVED") {
        return { kind: "INVALID" as const, reason: "CANCELLATION_NOT_APPROVED" };
      }
      if (!cancellation.approvedRefundMinor || cancellation.approvedRefundMinor <= 0) {
        return { kind: "INVALID" as const, reason: "NO_REFUND_DUE" };
      }
      if (cancellation.booking.currency !== "USD") {
        return { kind: "INVALID" as const, reason: "UNSUPPORTED_CURRENCY" };
      }

      const existing = cancellation.refund;
      if (existing && ["PENDING", "PROCESSING", "NEEDS_ATTENTION", "PROCESSED"].includes(existing.status)) {
        return { kind: "ALREADY_IN_PROGRESS" as const, status: existing.status };
      }

      const payment = cancellation.booking.payments.find(
        (item) =>
          item.transactionId &&
          item.amountMinor >= cancellation.approvedRefundMinor!,
      );

      if (!payment?.transactionId) {
        return { kind: "NO_SINGLE_PAYMENT" as const };
      }

      const placeholder = `PAYSTACK-PENDING-${cancellation.id}-${Date.now()}`;

      const refund = existing
        ? await tx.refund.update({
            where: { id: existing.id },
            data: {
              amountMinor: cancellation.approvedRefundMinor,
              currency: cancellation.booking.currency,
              provider: "PAYSTACK",
              reference: placeholder,
              providerTransactionReference: payment.transactionId,
              providerRefundId: null,
              providerStatus: "initiating",
              status: "PENDING",
              notes: "Paystack refund initiation in progress.",
            },
          })
        : await tx.refund.create({
            data: {
              bookingId: cancellation.bookingId,
              cancellationRequestId,
              amountMinor: cancellation.approvedRefundMinor,
              currency: cancellation.booking.currency,
              provider: "PAYSTACK",
              reference: placeholder,
              providerTransactionReference: payment.transactionId,
              providerStatus: "initiating",
              status: "PENDING",
              notes: "Paystack refund initiation in progress.",
            },
          });

      return {
        kind: "CLAIMED" as const,
        refundId: refund.id,
        bookingId: cancellation.bookingId,
        bookingReference: cancellation.booking.reference,
        customerEmail: cancellation.booking.customer.email,
        customerName: cancellation.booking.customer.name,
        amountMinor: cancellation.approvedRefundMinor,
        currency: cancellation.booking.currency,
        transactionReference: payment.transactionId,
      };
    }, { isolationLevel: "Serializable" });

    if (claim.kind === "NOT_FOUND") {
      return NextResponse.json({ error: "Cancellation request not found." }, { status: 404 });
    }
    if (claim.kind === "INVALID") {
      const errors: Record<string, string> = {
        CANCELLATION_NOT_APPROVED: "The cancellation must be approved before a gateway refund can be initiated.",
        NO_REFUND_DUE: "There is no approved refund amount to process.",
        UNSUPPORTED_CURRENCY: "Only USD refunds are supported by the booking payment policy.",
      };
      return NextResponse.json({ error: errors[claim.reason] ?? "Refund cannot be initiated." }, { status: 409 });
    }
    if (claim.kind === "ALREADY_IN_PROGRESS") {
      return NextResponse.json({ error: `A Paystack refund is already ${claim.status.toLowerCase()} for this cancellation request.` }, { status: 409 });
    }
    if (claim.kind === "NO_SINGLE_PAYMENT") {
      return NextResponse.json({
        error: "The approved refund spans more than one Paystack payment. Use the manual refund workflow or process the payment transactions separately.",
      }, { status: 409 });
    }

    try {
      const initiated = await initiatePaystackRefund({
        transactionReference: claim.transactionReference,
        amountMinor: claim.amountMinor,
        currency: claim.currency,
        merchantNote: `Rose Safaris Africa refund for booking ${claim.bookingReference}`,
        customerNote: `Refund for Rose Safaris Africa booking ${claim.bookingReference}`,
      });

      const status = mapRefundStatus(initiated.providerStatus);
      const updated = await prisma.$transaction(async (tx) => {
        const refund = await tx.refund.update({
          where: { id: claim.refundId },
          data: {
            reference: `PAYSTACK-${initiated.refundId}`,
            providerTransactionReference: initiated.providerTransactionReference,
            providerRefundId: initiated.refundId,
            providerStatus: initiated.providerStatus,
            status,
            processedAt: status === "PROCESSED" ? new Date() : undefined,
          },
        });

        if (status === "PROCESSED") {
          await tx.cancellationRequest.update({
            where: { id: cancellationRequestId },
            data: { status: "REFUNDED", reviewedAt: new Date(), reviewedByUserId: auth.session?.user.id },
          });
        }

        return refund;
      }, { isolationLevel: "Serializable" });

      await writeAuditLog({
        actorUserId: auth.session?.user.id,
        action: "PAYSTACK_REFUND_INITIATED",
        entityType: "Refund",
        entityId: updated.id,
        metadata: {
          bookingId: claim.bookingId,
          bookingReference: claim.bookingReference,
          amountMinor: claim.amountMinor,
          currency: claim.currency,
          providerRefundId: initiated.refundId,
          providerTransactionReference: initiated.providerTransactionReference,
          providerStatus: initiated.providerStatus,
        },
      });

      await queueNotification({
        type: "CANCELLATION_DECISION",
        recipientEmail: claim.customerEmail,
        recipientName: claim.customerName,
        subject: `Rose Safaris Africa refund update for ${claim.bookingReference}`,
        payload: {
          bookingReference: claim.bookingReference,
          status: status === "PROCESSED" ? "REFUNDED" : "REFUND_PROCESSING",
          message:
            status === "PROCESSED"
              ? "Your approved refund has been processed by the payment provider."
              : "Your approved refund has been submitted to the payment provider and is being processed.",
          portalUrl: (process.env.BETTER_AUTH_URL || process.env.URL || "") + "/account",
        },
        dedupeKey: `PAYSTACK_REFUND:${updated.id}:${status}`,
      }).catch((error) => console.error("Paystack refund notification error", error));

      return NextResponse.json({ refund: updated }, { status: 201 });
    } catch (error) {
      const message = error instanceof Error ? error.message : "PAYSTACK_REFUND_FAILED";
      const providerMayHaveAcceptedRequest = !isKnownRefundInitiationFailure(message);

      await prisma.refund.update({
        where: { id: claim.refundId },
        data: {
          status: providerMayHaveAcceptedRequest ? "NEEDS_ATTENTION" : "FAILED",
          providerStatus: providerMayHaveAcceptedRequest ? "unknown" : "failed",
          notes: providerMayHaveAcceptedRequest
            ? "Refund initiation outcome is uncertain. Verify the provider transaction/refund status before retrying."
            : message.slice(0, 2000),
        },
      }).catch((updateError) => console.error("Refund failure state update error", updateError));

      const safeMessage =
        message === "PAYSTACK_NOT_CONFIGURED"
          ? "Paystack refunds are not configured."
          : message === "PAYSTACK_REFUND_MISMATCH"
            ? "Paystack returned a refund amount or currency that did not match the approved refund."
            : providerMayHaveAcceptedRequest
            ? "Paystack refund initiation could not be confirmed. Verify the provider refund status before retrying."
            : "Paystack could not initiate the refund. The refund remains available for a controlled retry.";

      return NextResponse.json({ error: safeMessage }, { status: 502 });
    }
  } catch (error) {
    console.error("Paystack refund route error", error);
    return NextResponse.json({ error: "Unable to initiate Paystack refund." }, { status: 500 });
  }
}
