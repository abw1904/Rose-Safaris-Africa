import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/require-admin";
import { writeAuditLog } from "@/lib/audit";
import { queueNotification } from "@/lib/notifications";
import { assessCancellation } from "@/lib/cancellation-policy";
import { adminListParams, dateWhere } from "@/lib/admin-list-query";

const STATUSES = ["REQUESTED", "UNDER_REVIEW", "APPROVED", "DECLINED", "REFUNDED"] as const;
type Status = typeof STATUSES[number];

const allowed: Record<Status, Status[]> = {
  REQUESTED: ["REQUESTED", "UNDER_REVIEW", "DECLINED"],
  UNDER_REVIEW: ["UNDER_REVIEW", "APPROVED", "DECLINED"],
  APPROVED: ["APPROVED", "REFUNDED"],
  DECLINED: ["DECLINED"],
  REFUNDED: ["REFUNDED"],
};

const errors: Record<string, string> = {
  TRAVEL_DATE_REQUIRED: "A travel start date is required before a cancellation can be approved.",
  POLICY_OVERRIDE_NOTE_REQUIRED: "A policy amount override requires review notes.",
  CHARGE_BELOW_POLICY: "The assessed charge cannot be lower than the applicable cancellation policy charge.",
  REFUND_ABOVE_POLICY: "The approved refund cannot exceed the applicable cancellation policy refund.",
  REFUND_EXCEEDS_PAID: "Approved refund cannot exceed the amount already paid.",
  CHARGE_EXCEEDS_PAID: "Assessed charge cannot exceed the amount already paid.",
  REFUND_CHARGE_EXCEED_PAID: "Refund plus assessed charge cannot exceed the amount already paid.",
  REFUND_REFERENCE_REQUIRED: "A refund reference is required.",
  REFUND_ALREADY_RECORDED: "A processed refund is already recorded for this cancellation request.",
  REFUND_AMOUNT_MUTATION_FORBIDDEN: "A processed refund cannot change its approved amount or assessed charge.",
};

export async function GET(request: Request) {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;

  try {
    const params = adminListParams(new URL(request.url));
    const where = { requestedAt: dateWhere(params.from, params.to) };
    const orderBy = params.sort === "oldest" ? { requestedAt: "asc" as const }
      : params.sort === "status" ? { status: "asc" as const }
      : { requestedAt: "desc" as const };
    const [cancellations, total] = await prisma.$transaction([
      prisma.cancellationRequest.findMany({
      where,
      orderBy,
      include: {
        refund: {
          select: {
            id: true,
            amountMinor: true,
            currency: true,
            provider: true,
            reference: true,
            providerTransactionReference: true,
            providerRefundId: true,
            providerStatus: true,
            status: true,
            processedAt: true,
            createdAt: true,
          },
        },
        booking: {
          select: {
            id: true,
            reference: true,
            status: true,
            totalMinor: true,
            balanceMinor: true,
            currency: true,
            travelStart: true,
            customer: { select: { name: true, email: true } },
          },
        },
      },
      skip: params.skip,
      take: params.pageSize,
    }),
    prisma.cancellationRequest.count({ where }),
    ]);

    return NextResponse.json({
      cancellations: cancellations.map((item) => ({
        ...item,
        policyAssessment: item.booking.travelStart
          ? assessCancellation({
              totalMinor: item.booking.totalMinor,
              balanceMinor: item.booking.balanceMinor,
              travelStart: item.booking.travelStart,
              requestedAt: item.requestedAt,
            })
          : null,
      })),
      pagination: { total, page: params.page, pageSize: params.pageSize, range: params.range, sort: params.sort },
    });
  } catch (error) {
    console.error("Cancellation list error", error);
    return NextResponse.json({ error: "Unable to load cancellation requests." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;

  try {
    const body = await request.json();
    const id = typeof body?.id === "string" ? body.id : "";
    const nextStatus = body?.status as Status;

    if (!id || !STATUSES.includes(nextStatus)) {
      return NextResponse.json({ error: "Cancellation ID and valid status are required." }, { status: 400 });
    }

    const result = await prisma.$transaction(async (tx) => {
      const item = await tx.cancellationRequest.findUnique({
        where: { id },
        include: { booking: { include: { customer: true } } },
      });

      if (!item) return { kind: "NOT_FOUND" as const };
      if (!allowed[item.status].includes(nextStatus)) {
        return { kind: "REJECTED" as const, current: item.status };
      }

      const paidMinor = item.booking.totalMinor - item.booking.balanceMinor;
      const policyAssessment = item.booking.travelStart
        ? assessCancellation({
            totalMinor: item.booking.totalMinor,
            balanceMinor: item.booking.balanceMinor,
            travelStart: item.booking.travelStart,
            requestedAt: item.requestedAt,
          })
        : null;

      if ((nextStatus === "APPROVED" || nextStatus === "REFUNDED") && !policyAssessment) {
        return { kind: "INVALID" as const, reason: "TRAVEL_DATE_REQUIRED" };
      }

      const suppliedRefund = body?.approvedRefundMinor;
      const suppliedCharge = body?.assessedChargeMinor;

      if (nextStatus === "REFUNDED" && (suppliedRefund != null || suppliedCharge != null)) {
        return { kind: "INVALID" as const, reason: "REFUND_AMOUNT_MUTATION_FORBIDDEN" };
      }

      const charge =
        nextStatus === "APPROVED" && suppliedCharge == null
          ? policyAssessment!.assessedChargeMinor
          : nextStatus === "REFUNDED"
            ? item.assessedChargeMinor
            : suppliedCharge;
      const refund =
        nextStatus === "APPROVED" && suppliedRefund == null
          ? policyAssessment!.recommendedRefundMinor
          : nextStatus === "REFUNDED"
            ? item.approvedRefundMinor
            : suppliedRefund;

      const reviewNotes =
        typeof body?.reviewNotes === "string"
          ? body.reviewNotes.trim().slice(0, 4000)
          : item.reviewNotes;

      const override =
        nextStatus === "APPROVED" &&
        (suppliedCharge != null || suppliedRefund != null);

      if (override && !reviewNotes) {
        return { kind: "INVALID" as const, reason: "POLICY_OVERRIDE_NOTE_REQUIRED" };
      }
      if (nextStatus === "APPROVED" && charge! < policyAssessment!.assessedChargeMinor) {
        return { kind: "INVALID" as const, reason: "CHARGE_BELOW_POLICY" };
      }
      if (nextStatus === "APPROVED" && refund! > policyAssessment!.recommendedRefundMinor) {
        return { kind: "INVALID" as const, reason: "REFUND_ABOVE_POLICY" };
      }
      if (refund != null && (!Number.isInteger(refund) || refund < 0 || refund > paidMinor)) {
        return { kind: "INVALID" as const, reason: "REFUND_EXCEEDS_PAID" };
      }
      if (charge != null && (!Number.isInteger(charge) || charge < 0 || charge > paidMinor)) {
        return { kind: "INVALID" as const, reason: "CHARGE_EXCEEDS_PAID" };
      }
      if (refund != null && charge != null && refund + charge > paidMinor) {
        return { kind: "INVALID" as const, reason: "REFUND_CHARGE_EXCEED_PAID" };
      }

      let refundReference: string | null = null;
      if (nextStatus === "REFUNDED") {
        if (item.approvedRefundMinor == null) {
          return { kind: "INVALID" as const, reason: "REFUND_EXCEEDS_PAID" };
        }
        const existing = await tx.refund.findUnique({
          where: { cancellationRequestId: id },
        });
        if (existing) {
          return { kind: "INVALID" as const, reason: "REFUND_ALREADY_RECORDED" };
        }
        refundReference =
          typeof body?.refundReference === "string"
            ? body.refundReference.trim().slice(0, 120)
            : "";
        if (!refundReference) {
          return { kind: "INVALID" as const, reason: "REFUND_REFERENCE_REQUIRED" };
        }
      }

      const updated = await tx.cancellationRequest.update({
        where: { id },
        data: {
          status: nextStatus,
          reviewedAt: nextStatus === "REQUESTED" ? item.reviewedAt : new Date(),
          reviewedByUserId: auth.session?.user.id,
          approvedRefundMinor:
            nextStatus === "REFUNDED"
              ? item.approvedRefundMinor
              : refund == null
                ? item.approvedRefundMinor
                : refund,
          assessedChargeMinor:
            nextStatus === "REFUNDED"
              ? item.assessedChargeMinor
              : charge == null
                ? item.assessedChargeMinor
                : charge,
          reviewNotes,
        },
      });

      if (nextStatus === "APPROVED" && item.booking.status !== "CANCELLED") {
        await tx.booking.update({
          where: { id: item.bookingId },
          data: { status: "CANCELLED" },
        });
      }

      if (nextStatus === "REFUNDED") {
        const existing = await tx.refund.findUnique({
          where: { cancellationRequestId: id },
        });

        if (!existing) {
          await tx.refund.create({
            data: {
              bookingId: item.bookingId,
              cancellationRequestId: id,
              amountMinor: item.approvedRefundMinor!,
              currency: item.booking.currency,
              provider: "MANUAL",
              reference: refundReference!,
              notes:
                typeof body?.refundNotes === "string"
                  ? body.refundNotes.trim().slice(0, 2000)
                  : null,
            },
          });
        }
      }

      return {
        kind: "UPDATED" as const,
        updated,
        booking: item.booking,
        refundReference,
      };
    }, { isolationLevel: "Serializable" });

    if (result.kind === "NOT_FOUND") {
      return NextResponse.json({ error: "Cancellation request not found." }, { status: 404 });
    }

    if (result.kind === "REJECTED") {
      return NextResponse.json(
        { error: "Cannot move cancellation request from " + result.current + " to " + nextStatus + "." },
        { status: 409 },
      );
    }

    if (result.kind === "INVALID") {
      return NextResponse.json(
        { error: errors[result.reason] ?? "Refund and assessed charge are invalid." },
        { status: 400 },
      );
    }

    await writeAuditLog({
      actorUserId: auth.session?.user.id,
      action: "CANCELLATION_" + nextStatus,
      entityType: "CancellationRequest",
      entityId: id,
      metadata: {
        bookingId: result.updated.bookingId,
        bookingReference: result.booking.reference,
        status: nextStatus,
        approvedRefundMinor: result.updated.approvedRefundMinor,
        assessedChargeMinor: result.updated.assessedChargeMinor,
        policyVersion: result.updated.policyVersion,
      },
    });

    if (nextStatus === "REFUNDED") {
      await writeAuditLog({
        actorUserId: auth.session?.user.id,
        action: "REFUND_RECORDED",
        entityType: "Refund",
        entityId: id,
        metadata: {
          bookingId: result.updated.bookingId,
          bookingReference: result.booking.reference,
          amountMinor: result.updated.approvedRefundMinor,
          reference: result.refundReference,
        },
      });
    }

    const baseUrl = process.env.BETTER_AUTH_URL || process.env.URL || "";
    const message =
      nextStatus === "APPROVED"
        ? "The booking has been cancelled. Any approved refund will be processed according to the applicable policy and payment-provider timelines."
        : nextStatus === "DECLINED"
          ? "The request was not approved. Please contact our team if you need clarification."
          : nextStatus === "REFUNDED"
            ? "The approved refund has been recorded as processed."
            : "Your request is being reviewed by our team.";

    await queueNotification({
      type: "CANCELLATION_DECISION",
      recipientEmail: result.booking.customer.email,
      recipientName: result.booking.customer.name,
      subject: "Rose Safaris Africa cancellation update for " + result.booking.reference,
      payload: {
        bookingReference: result.booking.reference,
        status: nextStatus,
        message,
        portalUrl: baseUrl + "/account",
      },
      dedupeKey: "CANCELLATION_DECISION:" + id + ":" + nextStatus,
    }).catch((error) =>
      console.error("Cancellation decision notification error", error),
    );

    return NextResponse.json({ cancellation: result.updated });
  } catch (error) {
    console.error("Cancellation update error", error);
    return NextResponse.json({ error: "Unable to update cancellation request." }, { status: 500 });
  }
}
