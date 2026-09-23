import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/require-admin";
import { writeAuditLog } from "@/lib/audit";
import { queueNotification } from "@/lib/notifications";

const STATUSES = ["REQUESTED", "UNDER_REVIEW", "APPROVED", "DECLINED", "REFUNDED"] as const;
type Status = typeof STATUSES[number];
const allowed: Record<Status, Status[]> = { REQUESTED: ["REQUESTED", "UNDER_REVIEW", "DECLINED"], UNDER_REVIEW: ["UNDER_REVIEW", "APPROVED", "DECLINED"], APPROVED: ["APPROVED", "REFUNDED"], DECLINED: ["DECLINED"], REFUNDED: ["REFUNDED"] };

export async function GET() {
 const auth = await requireAdmin(); if (auth.response) return auth.response;
 try { const cancellations = await prisma.cancellationRequest.findMany({ orderBy: { requestedAt: "desc" }, include: { booking: { select: { id: true, reference: true, status: true, totalMinor: true, balanceMinor: true, currency: true, customer: { select: { name: true, email: true } } } } } }); return NextResponse.json({ cancellations }); }
 catch (error) { console.error("Cancellation list error", error); return NextResponse.json({ error: "Unable to load cancellation requests." }, { status: 500 }); }
}

export async function PATCH(request: Request) {
 const auth = await requireAdmin(); if (auth.response) return auth.response;
 try {
  const body = await request.json(); const id = typeof body?.id === "string" ? body.id : ""; const nextStatus = body?.status as Status;
  if (!id || !STATUSES.includes(nextStatus)) return NextResponse.json({ error: "Cancellation ID and valid status are required." }, { status: 400 });
  const result = await prisma.$transaction(async tx => {
   const item = await tx.cancellationRequest.findUnique({ where: { id }, include: { booking: { include: { customer: true } } } });
   if (!item) return { kind: "NOT_FOUND" as const };
   if (!allowed[item.status].includes(nextStatus)) return { kind: "REJECTED" as const, current: item.status };
   const refund = body?.approvedRefundMinor; const charge = body?.assessedChargeMinor;
   const paidMinor = item.booking.totalMinor - item.booking.balanceMinor;
   if (nextStatus === "APPROVED" && (refund == null || charge == null)) return { kind: "INVALID" as const, reason: "APPROVAL_AMOUNTS_REQUIRED" };
   if (refund != null && (!Number.isInteger(refund) || refund < 0 || refund > paidMinor)) return { kind: "INVALID" as const, reason: "REFUND_EXCEEDS_PAID" };
   if (charge != null && (!Number.isInteger(charge) || charge < 0 || charge > paidMinor)) return { kind: "INVALID" as const, reason: "CHARGE_EXCEEDS_PAID" };
   if (refund != null && charge != null && refund + charge > paidMinor) return { kind: "INVALID" as const, reason: "REFUND_CHARGE_EXCEED_PAID" }
   if (refund != null && (!Number.isInteger(refund) || refund < 0)) return { kind: "INVALID" as const };
   if (charge != null && (!Number.isInteger(charge) || charge < 0)) return { kind: "INVALID" as const };
   const updated = await tx.cancellationRequest.update({ where: { id }, data: { status: nextStatus, reviewedAt: nextStatus === "REQUESTED" ? item.reviewedAt : new Date(), reviewedByUserId: auth.session?.user.id, approvedRefundMinor: refund == null ? item.approvedRefundMinor : refund, assessedChargeMinor: charge == null ? item.assessedChargeMinor : charge, reviewNotes: typeof body?.reviewNotes === "string" ? body.reviewNotes.trim().slice(0, 4000) : item.reviewNotes } });
   if (nextStatus === "APPROVED" && item.booking.status !== "CANCELLED") await tx.booking.update({ where: { id: item.bookingId }, data: { status: "CANCELLED" } });
   return { kind: "UPDATED" as const, updated, booking: item.booking };
  }, { isolationLevel: "Serializable" });
  if (result.kind === "NOT_FOUND") return NextResponse.json({ error: "Cancellation request not found." }, { status: 404 });
  if (result.kind === "REJECTED") return NextResponse.json({ error: "Cannot move cancellation request from " + result.current + " to " + nextStatus + "." }, { status: 409 });
  if (result.kind === "INVALID") {
   const errors: Record<string,string> = { APPROVAL_AMOUNTS_REQUIRED: "Approval requires both an assessed charge and approved refund amount.", REFUND_EXCEEDS_PAID: "Approved refund cannot exceed the amount already paid.", CHARGE_EXCEEDS_PAID: "Assessed charge cannot exceed the amount already paid.", REFUND_CHARGE_EXCEED_PAID: "Refund plus assessed charge cannot exceed the amount already paid." };
   const reason = "reason" in result ? result.reason : undefined;
   return NextResponse.json({ error: (reason ? errors[reason] : undefined) ?? "Refund and assessed charge are invalid." }, { status: 400 });
  }
  if (nextStatus === "REFUNDED") {
   if (result.updated.approvedRefundMinor == null) return NextResponse.json({ error: "An approved refund amount is required before recording a refund." }, { status: 400 });
   await prisma.$transaction(async tx => {
    const existing = await tx.refund.findUnique({ where: { cancellationRequestId: id } });
    if (existing) return;
    const reference = typeof body?.refundReference === "string" ? body.refundReference.trim().slice(0, 120) : "";
   if (!reference) throw new Error("REFUND_REFERENCE_REQUIRED");
    await tx.refund.create({ data: { bookingId: result.updated.bookingId, cancellationRequestId: id, amountMinor: result.updated.approvedRefundMinor!, currency: result.booking.currency, provider: "MANUAL", reference, notes: typeof body?.refundNotes === "string" ? body.refundNotes.trim().slice(0, 2000) : null } });
    await writeAuditLog({ actorUserId: auth.session?.user.id, action: "REFUND_RECORDED", entityType: "Refund", entityId: id, metadata: { bookingId: result.updated.bookingId, bookingReference: result.booking.reference, amountMinor: result.updated.approvedRefundMinor, reference } });
   }, { isolationLevel: "Serializable" });
  }
  const baseUrl = process.env.BETTER_AUTH_URL || process.env.URL || "";
  const message = nextStatus === "APPROVED" ? "The booking has been cancelled. Any approved refund will be processed according to the applicable policy and payment-provider timelines." : nextStatus === "DECLINED" ? "The request was not approved. Please contact our team if you need clarification." : nextStatus === "REFUNDED" ? "The approved refund has been recorded as processed." : "Your request is being reviewed by our team.";
  await writeAuditLog({ actorUserId: auth.session?.user.id, action: "CANCELLATION_" + nextStatus, entityType: "CancellationRequest", entityId: id, metadata: { bookingId: result.updated.bookingId, bookingReference: result.booking.reference, status: nextStatus, approvedRefundMinor: result.updated.approvedRefundMinor, assessedChargeMinor: result.updated.assessedChargeMinor, policyVersion: result.updated.policyVersion } });
  await queueNotification({ type: "CANCELLATION_DECISION", recipientEmail: result.booking.customer.email, recipientName: result.booking.customer.name, subject: "Rose Safaris Africa cancellation update for " + result.booking.reference, payload: { bookingReference: result.booking.reference, status: nextStatus, message, portalUrl: baseUrl + "/account" }, dedupeKey: "CANCELLATION_DECISION:" + id + ":" + nextStatus }).catch(error => console.error("Cancellation decision notification error", error));
  return NextResponse.json({ cancellation: result.updated });
 } catch (error) { console.error("Cancellation update error", error); if (error instanceof Error && error.message === "REFUND_REFERENCE_REQUIRED") return NextResponse.json({ error: "A refund reference is required." }, { status: 400 }); return NextResponse.json({ error: "Unable to update cancellation request." }, { status: 500 });
 }
}