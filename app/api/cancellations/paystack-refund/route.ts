import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/require-admin";
import { initiatePaystackRefund } from "@/lib/paystack-refunds";
import { allocateRefundAcrossPayments } from "@/lib/refund-allocation";
import { writeAuditLog } from "@/lib/audit";
import { queueNotification } from "@/lib/notifications";

const ACTIVE_REFUND_STATUSES = ["PENDING", "PROCESSING", "NEEDS_ATTENTION", "PROCESSED"] as const;
type ActiveRefundStatus = typeof ACTIVE_REFUND_STATUSES[number];

function isActiveRefundStatus(status: string): status is ActiveRefundStatus {
  return (ACTIVE_REFUND_STATUSES as readonly string[]).includes(status);
}

function isKnownRefundInitiationFailure(message: string) {
  return [
    "PAYSTACK_NOT_CONFIGURED",
    "PAYSTACK_REFUND_MISMATCH",
    "PAYSTACK_TRANSACTION_REFERENCE_REQUIRED",
    "INVALID_REFUND_AMOUNT",
    "UNSUPPORTED_REFUND_CURRENCY",
  ].includes(message);
}

function mapRefundStatus(value: string) {
  if (value === "processed") return "PROCESSED" as const;
  if (value === "processing") return "PROCESSING" as const;
  if (value === "needs-attention") return "NEEDS_ATTENTION" as const;
  if (value === "failed") return "FAILED" as const;
  return "PENDING" as const;
}

function aggregateRefundStatus(statuses: string[]) {
  if (statuses.length > 0 && statuses.every((status) => status === "PROCESSED")) return "PROCESSED" as const;
  if (statuses.includes("NEEDS_ATTENTION")) return "NEEDS_ATTENTION" as const;
  if (statuses.includes("PROCESSING") || statuses.includes("PENDING")) return "PROCESSING" as const;
  if (statuses.includes("FAILED")) return "FAILED" as const;
  return "PENDING" as const;
}

function sumActiveAllocations(
  allocations: Array<{ amountMinor: number; status: string }>,
) {
  return allocations
    .filter((allocation) => isActiveRefundStatus(allocation.status))
    .reduce((sum, allocation) => sum + allocation.amountMinor, 0);
}

export async function POST(request: Request) {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;

  try {
    const body = await request.json();
    const cancellationRequestId =
      typeof body?.cancellationRequestId === "string" ? body.cancellationRequestId : "";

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
                orderBy: { createdAt: "asc" },
              },
              refunds: {
                include: { allocations: true },
                orderBy: { createdAt: "asc" },
              },
            },
          },
          refund: {
            include: { allocations: true },
          },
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
      if (
        existing &&
        (existing.status === "PENDING" ||
          existing.status === "PROCESSING" ||
          existing.status === "NEEDS_ATTENTION" ||
          existing.status === "PROCESSED")
      ) {
        return { kind: "ALREADY_IN_PROGRESS" as const, status: existing.status };
      }

      const paymentById = new Map(cancellation.booking.payments.map((payment) => [payment.id, payment]));

      const usedByPayment = new Map<string, number>();
      for (const payment of cancellation.booking.payments) {
        usedByPayment.set(payment.id, 0);
      }

      for (const refund of cancellation.booking.refunds) {
        if (existing?.id === refund.id) continue;

        for (const allocation of refund.allocations) {
          if (isActiveRefundStatus(allocation.status)) {
            usedByPayment.set(
              allocation.paymentId,
              (usedByPayment.get(allocation.paymentId) ?? 0) + allocation.amountMinor,
            );
          }
        }

        // Refunds created before the allocation ledger are still protected by
        // their provider transaction reference. Only count these legacy rows
        // when they have no allocation records.
        if (
          refund.allocations.length === 0 &&
          refund.providerTransactionReference &&
          isActiveRefundStatus(refund.status)
        ) {
          const payment = cancellation.booking.payments.find(
            (candidate) => candidate.transactionId === refund.providerTransactionReference,
          );
          if (payment) {
            usedByPayment.set(
              payment.id,
              (usedByPayment.get(payment.id) ?? 0) + refund.amountMinor,
            );
          }
        }
      }

      if (existing?.status === "FAILED" && existing.allocations.length > 0) {
        const activeExisting = existing.allocations.filter((allocation) =>
          isActiveRefundStatus(allocation.status),
        );
        if (activeExisting.length > 0) {
          return { kind: "INCONSISTENT_STATE" as const };
        }

        const retryable = existing.allocations.filter((allocation) => allocation.status === "FAILED");
        for (const allocation of retryable) {
          const payment = paymentById.get(allocation.paymentId);
          const otherUsed = usedByPayment.get(allocation.paymentId) ?? 0;
          if (
            !payment ||
            !payment.transactionId ||
            allocation.currency !== cancellation.booking.currency ||
            allocation.providerTransactionReference !== payment.transactionId ||
            allocation.amountMinor <= 0 ||
            allocation.amountMinor > payment.amountMinor - otherUsed
          ) {
            return { kind: "ALLOCATION_CAPACITY_CHANGED" as const };
          }
        }

        await tx.refund.update({
          where: { id: existing.id },
          data: {
            status: "PENDING",
            providerStatus: "initiating",
            providerRefundId: null,
            providerTransactionReference: null,
            notes: "Retrying failed Paystack refund allocations under controlled retry.",
          },
        });

        await tx.refundAllocation.updateMany({
          where: { refundId: existing.id, status: "FAILED" },
          data: {
            status: "PENDING",
            providerStatus: "initiating",
            providerRefundId: null,
            processedAt: null,
          },
        });

        return {
          kind: "CLAIMED" as const,
          refundId: existing.id,
          bookingId: cancellation.bookingId,
          bookingReference: cancellation.booking.reference,
          customerEmail: cancellation.booking.customer.email,
          customerName: cancellation.booking.customer.name,
          amountMinor: existing.amountMinor,
          currency: existing.currency,
        };
      }

      const allocations = allocateRefundAcrossPayments({
        refundMinor: cancellation.approvedRefundMinor,
        payments: cancellation.booking.payments
          .filter((payment) => payment.transactionId)
          .map((payment) => ({
            paymentId: payment.id,
            transactionReference: payment.transactionId!,
            amountMinor: payment.amountMinor,
            allocatedMinor: usedByPayment.get(payment.id) ?? 0,
            currency: payment.currency,
            createdAt: payment.createdAt,
          })),
      });

      const refund = existing
        ? await tx.refund.update({
            where: { id: existing.id },
            data: {
              amountMinor: cancellation.approvedRefundMinor,
              currency: cancellation.booking.currency,
              provider: "PAYSTACK",
              reference: `PAYSTACK-PENDING-${cancellation.id}-${Date.now()}`,
              providerTransactionReference: null,
              providerRefundId: null,
              providerStatus: "initiating",
              status: "PENDING",
              processedAt: null,
              notes:
                allocations.length > 1
                  ? "Paystack multi-payment refund initiation in progress."
                  : "Paystack refund initiation in progress.",
            },
          })
        : await tx.refund.create({
            data: {
              bookingId: cancellation.bookingId,
              cancellationRequestId,
              amountMinor: cancellation.approvedRefundMinor,
              currency: cancellation.booking.currency,
              provider: "PAYSTACK",
              reference: `PAYSTACK-PENDING-${cancellation.id}-${Date.now()}`,
              providerStatus: "initiating",
              status: "PENDING",
              notes:
                allocations.length > 1
                  ? "Paystack multi-payment refund initiation in progress."
                  : "Paystack refund initiation in progress.",
              allocations: {
                create: allocations.map((allocation) => ({
                  paymentId: allocation.paymentId,
                  amountMinor: allocation.amountMinor,
                  currency: cancellation.booking.currency,
                  providerTransactionReference: allocation.transactionReference,
                  status: "PENDING",
                  providerStatus: "initiating",
                })),
              },
            },
          });

      if (existing) {
        await tx.refundAllocation.deleteMany({ where: { refundId: existing.id } });
        await tx.refundAllocation.createMany({
          data: allocations.map((allocation) => ({
            refundId: refund.id,
            paymentId: allocation.paymentId,
            amountMinor: allocation.amountMinor,
            currency: cancellation.booking.currency,
            providerTransactionReference: allocation.transactionReference,
            status: "PENDING" as const,
            providerStatus: "initiating",
          })),
        });
      }

      return {
        kind: "CLAIMED" as const,
        refundId: refund.id,
        bookingId: cancellation.bookingId,
        bookingReference: cancellation.booking.reference,
        customerEmail: cancellation.booking.customer.email,
        customerName: cancellation.booking.customer.name,
        amountMinor: cancellation.approvedRefundMinor,
        currency: cancellation.booking.currency,
      };
    }, { isolationLevel: "Serializable" });

    if (claim.kind === "NOT_FOUND") {
      return NextResponse.json({ error: "Cancellation request not found." }, { status: 404 });
    }

    if (claim.kind === "INVALID") {
      const errors: Record<string, string> = {
        CANCELLATION_NOT_APPROVED:
          "The cancellation must be approved before a gateway refund can be initiated.",
        NO_REFUND_DUE: "There is no approved refund amount to process.",
        UNSUPPORTED_CURRENCY: "Only USD refunds are supported by the booking payment policy.",
      };
      return NextResponse.json(
        { error: errors[claim.reason] ?? "Refund cannot be initiated." },
        { status: 409 },
      );
    }

    if (claim.kind === "ALREADY_IN_PROGRESS") {
      return NextResponse.json(
        { error: `A Paystack refund is already ${claim.status.toLowerCase()} for this cancellation request.` },
        { status: 409 },
      );
    }

    if (claim.kind === "INCONSISTENT_STATE") {
      return NextResponse.json(
        { error: "The refund ledger contains an active allocation while the aggregate refund is marked failed. Reconcile the provider state before retrying." },
        { status: 409 },
      );
    }

    if (claim.kind === "ALLOCATION_CAPACITY_CHANGED") {
      return NextResponse.json(
        { error: "A refund allocation no longer fits the available payment capacity. Review the booking payment ledger before retrying." },
        { status: 409 },
      );
    }

    if (claim.kind === "CLAIMED") {
      // Continue below.
    }

    const allocations = await prisma.refundAllocation.findMany({
      where: { refundId: claim.refundId, status: "PENDING" },
      orderBy: { createdAt: "asc" },
    });

    let haltedOnUncertainOutcome = false;

    for (const allocation of allocations) {
      try {
        const initiated = await initiatePaystackRefund({
          transactionReference: allocation.providerTransactionReference,
          amountMinor: allocation.amountMinor,
          currency: allocation.currency,
          merchantNote: `Rose Safaris Africa refund for booking ${claim.bookingReference}`,
          customerNote: `Refund for Rose Safaris Africa booking ${claim.bookingReference}`,
        });

        const status = mapRefundStatus(initiated.providerStatus);

        const persistence = await prisma.$transaction(async (tx) => {
          const current = await tx.refundAllocation.findUnique({
            where: { id: allocation.id },
            select: { status: true, providerRefundId: true },
          });
          if (!current) return { persisted: false, currentStatus: null as string | null };
          // A Paystack webhook can arrive between the provider call and this
          // database write. Once the webhook has attached a provider refund ID
          // or advanced the state, never overwrite that authoritative state
          // with the response from the initiation request.
          if (current.status !== "PENDING" || current.providerRefundId) {
            return { persisted: false, currentStatus: current.status };
          }

          await tx.refundAllocation.update({
            where: {
              id: allocation.id,
              status: "PENDING",
              providerRefundId: null,
            },
            data: {
              providerRefundId: initiated.refundId,
              providerTransactionReference: initiated.providerTransactionReference,
              providerStatus: initiated.providerStatus,
              status,
              processedAt: status === "PROCESSED" ? new Date() : null,
            },
          });

          return { persisted: true, currentStatus: status };
        }, { isolationLevel: "Serializable" });

        if (!persistence.persisted) {
          if (
            persistence.currentStatus === "NEEDS_ATTENTION" ||
            persistence.currentStatus === "PROCESSING"
          ) {
            haltedOnUncertainOutcome = persistence.currentStatus === "NEEDS_ATTENTION";
            break;
          }
          continue;
        }

        if (status === "NEEDS_ATTENTION") {
          haltedOnUncertainOutcome = true;
          break;
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : "PAYSTACK_REFUND_FAILED";
        const uncertain = !isKnownRefundInitiationFailure(message);

        await prisma.refundAllocation.updateMany({
          where: {
            id: allocation.id,
            status: "PENDING",
            providerRefundId: null,
          },
          data: {
            status: uncertain ? "NEEDS_ATTENTION" : "FAILED",
            providerStatus: uncertain ? "unknown" : "failed",
          },
        }).catch((updateError) =>
          console.error("Refund allocation failure state update error", updateError),
        );

        if (uncertain) {
          haltedOnUncertainOutcome = true;
          break;
        }
      }
    }

    const finalState = await prisma.$transaction(async (tx) => {
      const refund = await tx.refund.findUnique({
        where: { id: claim.refundId },
        include: { allocations: true },
      });
      if (!refund) throw new Error("REFUND_NOT_FOUND");

      const status = aggregateRefundStatus(refund.allocations.map((allocation) => allocation.status));
      const processedMinor = refund.allocations
        .filter((allocation) => allocation.status === "PROCESSED")
        .reduce((sum, allocation) => sum + allocation.amountMinor, 0);

      const updated = await tx.refund.update({
        where: { id: refund.id },
        data: {
          status,
          providerTransactionReference:
            refund.allocations.length === 1
              ? refund.allocations[0].providerTransactionReference
              : null,
          providerRefundId:
            refund.allocations.length === 1
              ? refund.allocations[0].providerRefundId
              : null,
          providerStatus:
            refund.allocations.length === 1
              ? refund.allocations[0].providerStatus
              : status.toLowerCase(),
          processedAt: status === "PROCESSED" ? new Date() : null,
          notes:
            refund.allocations.length > 1
              ? `Multi-payment refund: ${refund.allocations.length} Paystack payment allocation(s), ${processedMinor}/${refund.amountMinor} minor units processed.`
              : refund.notes,
        },
      });

      if (status === "PROCESSED") {
        await tx.cancellationRequest.update({
          where: { id: cancellationRequestId },
          data: {
            status: "REFUNDED",
            reviewedAt: new Date(),
            reviewedByUserId: auth.session?.user.id,
          },
        });
      }

      return { refund: updated, allocations: refund.allocations, processedMinor };
    }, { isolationLevel: "Serializable" });

    await writeAuditLog({
      actorUserId: auth.session?.user.id,
      action: "PAYSTACK_REFUND_INITIATED",
      entityType: "Refund",
      entityId: finalState.refund.id,
      metadata: {
        bookingId: claim.bookingId,
        bookingReference: claim.bookingReference,
        amountMinor: claim.amountMinor,
        currency: claim.currency,
        allocationCount: finalState.allocations.length,
        allocations: finalState.allocations.map((allocation) => ({
          paymentId: allocation.paymentId,
          amountMinor: allocation.amountMinor,
          providerRefundId: allocation.providerRefundId,
          providerTransactionReference: allocation.providerTransactionReference,
          status: allocation.status,
        })),
        aggregateStatus: finalState.refund.status,
      },
    });

    const customerStatus =
      finalState.refund.status === "PROCESSED"
        ? "REFUNDED"
        : finalState.refund.status === "NEEDS_ATTENTION"
          ? "REFUND_PROCESSING"
          : finalState.refund.status === "FAILED"
            ? "REFUND_FAILED"
            : "REFUND_PROCESSING";

    await queueNotification({
      type: "CANCELLATION_DECISION",
      recipientEmail: claim.customerEmail,
      recipientName: claim.customerName,
      subject: `Rose Safaris Africa refund update for ${claim.bookingReference}`,
      payload: {
        bookingReference: claim.bookingReference,
        status: customerStatus,
        message:
          finalState.refund.status === "PROCESSED"
            ? "Your approved refund has been processed by the payment provider."
            : finalState.refund.status === "NEEDS_ATTENTION"
              ? "Your approved refund is being reviewed by our team because the payment provider status could not be confirmed."
              : finalState.refund.status === "FAILED"
                ? "The payment provider could not complete the refund. Our team can retry the failed refund allocations through the controlled refund workflow."
                : "Your approved refund has been submitted to the payment provider and is being processed.",
        portalUrl: (process.env.BETTER_AUTH_URL || process.env.URL || "") + "/account",
      },
      dedupeKey: `PAYSTACK_REFUND:${finalState.refund.id}:${finalState.refund.status}`,
    }).catch((error) => console.error("Paystack refund notification error", error));

    return NextResponse.json(
      {
        refund: finalState.refund,
        allocations: finalState.allocations,
        haltedOnUncertainOutcome,
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("Paystack refund route error", error);
    return NextResponse.json({ error: "Unable to initiate Paystack refund." }, { status: 500 });
  }
}
