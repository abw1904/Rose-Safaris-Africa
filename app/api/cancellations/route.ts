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
   if (refund != null && (!Number.isInteger(refund) || refund < 0)) return { kind: "INVALID" as const };
   if (charge != null && (!Number.isInteger(charge) || charge < 0)) return { kind: "INVALID" as const };
   const updated = await tx.cancellationRequest.update({ where: { id }, data: { status: nextStatus, reviewedAt: nextStatus === "REQUESTED" ? item.reviewedAt : new Date(), reviewedByUserId: auth.session?.user.id, approvedRefundMinor: refund == null ? item.approvedRefundMinor : refund, assessedChargeMinor: charge == null ? item.assessedChargeMinor : charge, reviewNotes: typeof body?.reviewNotes === "string" ? body.reviewNotes.trim().slice(0, 4000) : item.reviewNotes } });
   if (nextStatus === "APPROVED" && item.booking.status !== "CANCELLED") await tx.booking.update({ where: { id: item.bookingId }, data: { status: "CANCELLED" } });
   return { kind: "UPDATED" as const, updated, booking: item.booking };
  }, { isolationLevel: "Serializable" });
  if (result.kind === "NOT_FOUND") return NextResponse.json({ error: "Cancellation request not found." }, { status: 404 });
  if (result.kind === "REJECTED") return NextResponse.json({ error: "Cannot move cancellation request from " + result.current + " to " + nextStatus + "." }, { status: 409 });
  if (result.kind === "INVALID") return NextResponse.json({ error: "Refund and assessed charge must be non-negative integers in minor currency units." }, { status: 400 });
  const baseUrl = process.env.BETTER_AUTH_URL || process.env.URL || "";
  const message = nextStatus === "APPROVED" ? "The booking has been cancelled. Any approved refund will be processed according to the applicable policy and payment-provider timelines." : nextStatus === "DECLINED" ? "The request was not approved. Please contact our team if you need clarification." : nextStatus === "REFUNDED" ? "The approved refund has been recorded as processed." : "Your request is being reviewed by our team.";
  await writeAuditLog({ actorUserId: auth.session?.user.id, action: "CANCELLATION_" + nextStatus, entityType: "CancellationRequest", entityId: id, metadata: { bookingId: result.updated.bookingId, bookingReference: result.booking.reference, status: nextStatus, approvedRefundMinor: result.updated.approvedRefundMinor, assessedChargeMinor: result.updated.assessedChargeMinor, policyVersion: result.updated.policyVersion } });
  await queueNotification({ type: "CANCELLATION_DECISION", recipientEmail: result.booking.customer.email, recipientName: result.booking.customer.name, subject: "Rose Safaris Africa cancellation update for " + result.booking.reference, payload: { bookingReference: result.booking.reference, status: nextStatus, message, portalUrl: baseUrl + "/account" }, dedupeKey: "CANCELLATION_DECISION:" + id + ":" + nextStatus }).catch(error => console.error("Cancellation decision notification error", error));
  return NextResponse.json({ cancellation: result.updated });
 } catch (error) { console.error("Cancellation update error", error); return NextResponse.json({ error: "Unable to update cancellation request." }, { status: 500 });
 }
}