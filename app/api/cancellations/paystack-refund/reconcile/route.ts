import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/require-admin";
import { fetchPaystackRefund } from "@/lib/paystack-refunds";
import { writeAuditLog } from "@/lib/audit";
import { queueNotification } from "@/lib/notifications";

const ACTIVE_STATUSES = ["PENDING", "PROCESSING", "NEEDS_ATTENTION", "PROCESSED"] as const;

function mapProviderStatus(status: string) {
  if (status === "processed") return "PROCESSED" as const;
  if (status === "processing") return "PROCESSING" as const;
  if (status === "needs-attention") return "NEEDS_ATTENTION" as const;
  if (status === "failed") return "FAILED" as const;
  return "PENDING" as const;
}

function aggregateRefundStatus(statuses: string[]) {
  if (statuses.length > 0 && statuses.every((status) => status === "PROCESSED")) return "PROCESSED" as const;
  if (statuses.includes("NEEDS_ATTENTION")) return "NEEDS_ATTENTION" as const;
  if (statuses.includes("PROCESSING") || statuses.includes("PENDING")) return "PROCESSING" as const;
  if (statuses.includes("FAILED")) return "FAILED" as const;
  return "PENDING" as const;
}

function isRefundStatusRegression(current: string, next: string) {
  return (
    (current === "PROCESSED" && next !== "PROCESSED") ||
    (current === "NEEDS_ATTENTION" && ["PENDING", "PROCESSING"].includes(next)) ||
    (current === "PROCESSING" && next === "PENDING") ||
    (current === "FAILED" && next === "PENDING")
  );
}

export async function POST(request: Request) {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;

  try {
    const body = await request.json();
    const refundId = typeof body?.refundId === "string" ? body.refundId : "";
    if (!refundId) return NextResponse.json({ error: "Refund ID is required." }, { status: 400 });

    const existing = await prisma.refund.findUnique({
      where: { id: refundId },
      include: {
        booking: { include: { customer: true } },
        cancellationRequest: true,
        allocations: true,
      },
    });

    if (!existing) return NextResponse.json({ error: "Refund not found." }, { status: 404 });
    if (existing.provider !== "PAYSTACK") {
      return NextResponse.json({ error: "This refund is not a Paystack refund." }, { status: 409 });
    }

    if (existing.allocations.length === 0) {
      if (!existing.providerRefundId) {
        return NextResponse.json(
          { error: "This refund has no Paystack refund reference to reconcile." },
          { status: 409 },
        );
      }

      const provider = await fetchPaystackRefund(existing.providerRefundId);
      if (provider.amountMinor !== existing.amountMinor || provider.currency !== existing.currency) {
        return NextResponse.json(
          { error: "Provider refund amount or currency does not match the internal refund ledger." },
          { status: 409 },
        );
      }
      if (
        existing.providerTransactionReference &&
        provider.providerTransactionReference !== existing.providerTransactionReference
      ) {
        return NextResponse.json(
          { error: "Provider transaction reference does not match the internal refund ledger." },
          { status: 409 },
        );
      }

      const status = mapProviderStatus(provider.providerStatus);
      const updated = await prisma.$transaction(async (tx) => {
        const current = await tx.refund.findUnique({
          where: { id: existing.id },
          include: { cancellationRequest: true },
        });
        if (!current) throw new Error("REFUND_NOT_FOUND");
        if (isRefundStatusRegression(current.status, status)) return current;

        const refund = await tx.refund.update({
          where: { id: current.id },
          data: {
            providerStatus: provider.providerStatus,
            providerRefundId: provider.refundId,
            providerTransactionReference: provider.providerTransactionReference,
            status,
            processedAt: status === "PROCESSED" ? current.processedAt ?? new Date() : current.processedAt,
          },
        });

        if (status === "PROCESSED" && current.cancellationRequest.status === "APPROVED") {
          await tx.cancellationRequest.update({
            where: { id: current.cancellationRequest.id },
            data: {
              status: "REFUNDED",
              reviewedAt: new Date(),
              reviewedByUserId: auth.session?.user.id,
            },
          });
        }

        return refund;
      }, { isolationLevel: "Serializable" });

      await writeAuditLog({
        actorUserId: auth.session?.user.id,
        action: "PAYSTACK_REFUND_RECONCILED",
        entityType: "Refund",
        entityId: updated.id,
        metadata: {
          providerRefundId: provider.refundId,
          providerTransactionReference: provider.providerTransactionReference,
          providerStatus: provider.providerStatus,
          status,
          amountMinor: provider.amountMinor,
          currency: provider.currency,
        },
      }).catch((error) => console.error("Refund reconciliation audit error", error));

      return NextResponse.json({ refund: updated, allocations: [], reconciled: true });
    }

    const reconciled = [];
    let blocked = false;

    for (const allocation of existing.allocations) {
      if (allocation.status === "PROCESSED") continue;
      if (!allocation.providerRefundId) {
        if ((ACTIVE_STATUSES as readonly string[]).includes(allocation.status)) blocked = true;
        continue;
      }

      const provider = await fetchPaystackRefund(allocation.providerRefundId);
      if (provider.amountMinor !== allocation.amountMinor || provider.currency !== allocation.currency) {
        return NextResponse.json(
          { error: "Provider refund amount or currency does not match the internal refund allocation ledger." },
          { status: 409 },
        );
      }
      if (provider.providerTransactionReference !== allocation.providerTransactionReference) {
        return NextResponse.json(
          { error: "Provider transaction reference does not match the internal refund allocation ledger." },
          { status: 409 },
        );
      }

      const status = mapProviderStatus(provider.providerStatus);
      await prisma.$transaction(async (tx) => {
        const current = await tx.refundAllocation.findUnique({ where: { id: allocation.id } });
        if (!current || isRefundStatusRegression(current.status, status)) return;

        await tx.refundAllocation.update({
          where: { id: current.id },
          data: {
            providerStatus: provider.providerStatus,
            providerRefundId: provider.refundId,
            providerTransactionReference: provider.providerTransactionReference,
            status,
            processedAt: status === "PROCESSED" ? current.processedAt ?? new Date() : current.processedAt,
          },
        });
      }, { isolationLevel: "Serializable" });

      reconciled.push({
        allocationId: allocation.id,
        paymentId: allocation.paymentId,
        amountMinor: allocation.amountMinor,
        providerRefundId: provider.refundId,
        status,
      });
    }

    const finalState = await prisma.$transaction(async (tx) => {
      const refund = await tx.refund.findUnique({
        where: { id: refundId },
        include: { allocations: true, cancellationRequest: true },
      });
      if (!refund) throw new Error("REFUND_NOT_FOUND");

      const status = aggregateRefundStatus(refund.allocations.map((allocation) => allocation.status));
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
        },
      });

      if (status === "PROCESSED" && refund.cancellationRequest.status === "APPROVED") {
        await tx.cancellationRequest.update({
          where: { id: refund.cancellationRequest.id },
          data: {
            status: "REFUNDED",
            reviewedAt: new Date(),
            reviewedByUserId: auth.session?.user.id,
          },
        });
      }

      return { refund: updated, allocations: refund.allocations };
    }, { isolationLevel: "Serializable" });

    await writeAuditLog({
      actorUserId: auth.session?.user.id,
      action: "PAYSTACK_REFUND_RECONCILED",
      entityType: "Refund",
      entityId: finalState.refund.id,
      metadata: {
        providerStatus: finalState.refund.providerStatus,
        status: finalState.refund.status,
        amountMinor: finalState.refund.amountMinor,
        currency: finalState.refund.currency,
        allocationCount: finalState.allocations.length,
        reconciledAllocations: reconciled,
        blockedAllocationCount: finalState.allocations.filter(
          (allocation) => allocation.status === "NEEDS_ATTENTION" && !allocation.providerRefundId,
        ).length,
      },
    }).catch((error) => console.error("Refund reconciliation audit error", error));

    if (finalState.refund.status === "PROCESSED" || finalState.refund.status === "FAILED") {
      await queueNotification({
        type: "CANCELLATION_DECISION",
        recipientEmail: existing.booking.customer.email,
        recipientName: existing.booking.customer.name,
        subject: `Rose Safaris Africa refund update for ${existing.booking.reference}`,
        payload: {
          bookingReference: existing.booking.reference,
          status: finalState.refund.status === "PROCESSED" ? "REFUNDED" : "REFUND_FAILED",
          message:
            finalState.refund.status === "PROCESSED"
              ? "Your approved refund has been processed by the payment provider."
              : "The payment provider could not complete the refund. Our team is reviewing the next steps.",
          portalUrl: (process.env.BETTER_AUTH_URL || process.env.URL || "") + "/account",
        },
        dedupeKey: `PAYSTACK_REFUND_RECONCILED:${finalState.refund.id}:${finalState.refund.status}`,
      }).catch((error) => console.error("Refund reconciliation notification error", error));
    }

    return NextResponse.json({
      refund: finalState.refund,
      allocations: finalState.allocations,
      reconciled: reconciled.length > 0,
      blocked,
    });
  } catch (error) {
    console.error("Paystack refund reconciliation error", error);
    return NextResponse.json({ error: "Unable to reconcile the Paystack refund." }, { status: 502 });
  }
}
