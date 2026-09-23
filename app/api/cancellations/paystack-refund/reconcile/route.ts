import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/require-admin";
import { fetchPaystackRefund } from "@/lib/paystack-refunds";
import { writeAuditLog } from "@/lib/audit";
import { queueNotification } from "@/lib/notifications";

function mapProviderStatus(status: string) {
  if (status === "processed") return "PROCESSED" as const;
  if (status === "processing") return "PROCESSING" as const;
  if (status === "needs-attention") return "NEEDS_ATTENTION" as const;
  if (status === "failed") return "FAILED" as const;
  return "PENDING" as const;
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
      },
    });

    if (!existing) return NextResponse.json({ error: "Refund not found." }, { status: 404 });
    if (existing.provider !== "PAYSTACK" || !existing.providerRefundId) {
      return NextResponse.json({ error: "This refund does not have a Paystack refund reference to reconcile." }, { status: 409 });
    }
    if (existing.status === "PROCESSED") {
      return NextResponse.json({ refund: existing, reconciled: false, message: "Refund is already processed." });
    }

    const provider = await fetchPaystackRefund(existing.providerRefundId);
    if (provider.amountMinor !== existing.amountMinor || provider.currency !== existing.currency) {
      return NextResponse.json({ error: "Provider refund amount or currency does not match the internal refund ledger." }, { status: 409 });
    }
    if (existing.providerTransactionReference && provider.providerTransactionReference !== existing.providerTransactionReference) {
      return NextResponse.json({ error: "Provider transaction reference does not match the internal refund ledger." }, { status: 409 });
    }

    const status = mapProviderStatus(provider.providerStatus);
    const updated = await prisma.$transaction(async (tx) => {
      const current = await tx.refund.findUnique({ where: { id: existing.id }, include: { cancellationRequest: true } });
      if (!current) throw new Error("REFUND_NOT_FOUND");
      if (current.status === "PROCESSED") return current;

      const refund = await tx.refund.update({
        where: { id: current.id },
        data: {
          providerStatus: provider.providerStatus,
          providerRefundId: provider.refundId,
          providerTransactionReference: provider.providerTransactionReference,
          status,
          processedAt: status === "PROCESSED" ? new Date() : undefined,
        },
        include: { cancellationRequest: true },
      });

      if (status === "PROCESSED" && refund.cancellationRequest?.status === "APPROVED") {
        await tx.cancellationRequest.update({
          where: { id: refund.cancellationRequest.id },
          data: { status: "REFUNDED", reviewedAt: new Date(), reviewedByUserId: auth.session?.user.id },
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

    if (status === "PROCESSED" || status === "FAILED") {
      await queueNotification({
        type: "CANCELLATION_DECISION",
        recipientEmail: existing.booking.customer.email,
        recipientName: existing.booking.customer.name,
        subject: `Rose Safaris Africa refund update for ${existing.booking.reference}`,
        payload: {
          bookingReference: existing.booking.reference,
          status: status === "PROCESSED" ? "REFUNDED" : "REFUND_FAILED",
          message: status === "PROCESSED"
            ? "Your approved refund has been processed by the payment provider."
            : "The payment provider could not complete the refund. Our team is reviewing the next steps.",
          portalUrl: (process.env.BETTER_AUTH_URL || process.env.URL || "") + "/account",
        },
        dedupeKey: `PAYSTACK_REFUND_RECONCILED:${updated.id}:${status}`,
      }).catch((error) => console.error("Refund reconciliation notification error", error));
    }

    return NextResponse.json({ refund: updated, reconciled: true });
  } catch (error) {
    console.error("Paystack refund reconciliation error", error);
    return NextResponse.json({ error: "Unable to reconcile the Paystack refund." }, { status: 502 });
  }
}
