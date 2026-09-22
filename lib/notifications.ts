import { Prisma } from "@prisma/client";
import { prisma as db } from "@/lib/prisma";
import { sendEmail } from "@/lib/email";

export type NotificationType =
  | "ENQUIRY_RECEIVED"
  | "QUOTE_READY"
  | "QUOTE_ACCEPTED"
  | "BOOKING_CONFIRMED"
  | "PAYMENT_RECEIVED"
  | "PAYMENT_FAILED"
  | "BALANCE_REMINDER"
  | "ITINERARY_UPDATED"
  | "EMAIL_VERIFICATION"
  | "PASSWORD_RESET";

export async function queueNotification(input: {
  type: NotificationType;
  recipientEmail: string;
  recipientName?: string;
  subject: string;
  payload: Prisma.InputJsonValue;
  dedupeKey?: string;
}) {
  return db.notification.create({
    data: {
      dedupeKey: input.dedupeKey,
      type: input.type,
      recipientEmail: input.recipientEmail,
      recipientName: input.recipientName,
      subject: input.subject,
      payload: input.payload,
    },
  });
}

function esc(value: unknown) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" })[c]!);
}

function render(n: { type: string; recipientName: string | null; subject: string; payload: unknown }) {
  const p = (n.payload && typeof n.payload === "object" ? n.payload : {}) as Record<string, unknown>;
  const name = esc(n.recipientName || "there");
  const verificationUrl = typeof p.verificationUrl === "string" ? p.verificationUrl : "";
  const resetUrl = typeof p.resetUrl === "string" ? p.resetUrl : "";

  if (n.type === "EMAIL_VERIFICATION") {
    return {
      html: `<div style="margin:0;background:#f5f1e9;padding:40px 16px;font-family:Arial,sans-serif;color:#24231f"><div style="max-width:620px;margin:0 auto;background:#fff;padding:42px;border:1px solid #e7e0d5"><p style="margin:0 0 10px;letter-spacing:3px;font-size:12px">ROSE SAFARIS AFRICA</p><h1 style="font-family:Georgia,serif;font-weight:400;font-size:34px;margin:0 0 22px">Your journey begins here.</h1><p style="font-size:16px;line-height:1.7">Dear ${name},</p><p style="font-size:16px;line-height:1.7">Thank you for creating your Rose Safaris Africa account. Please verify your email address to activate your account and continue to your journey.</p><p style="margin:30px 0"><a href="${esc(verificationUrl)}" style="display:inline-block;background:#24231f;color:#fff;text-decoration:none;padding:14px 24px">Verify my email</a></p><p style="font-size:13px;line-height:1.6;color:#706c64">This verification link is valid for one hour. If you did not create this account, you can safely ignore this email.</p><p style="font-size:14px;line-height:1.6;margin-top:32px">Warm regards,<br>Rose Safaris Africa</p></div></div>`,
      text: `Dear ${n.recipientName || "there"},\\n\\nThank you for creating your Rose Safaris Africa account. Please verify your email address to activate your account:\\n\\n${verificationUrl}\\n\\nThis verification link is valid for one hour.\\n\\nRose Safaris Africa`,
    };
  }

  if (n.type === "PASSWORD_RESET") {
    return {
      html: `<div style="margin:0;background:#f5f1e9;padding:40px 16px;font-family:Arial,sans-serif;color:#24231f"><div style="max-width:620px;margin:0 auto;background:#fff;padding:42px;border:1px solid #e7e0d5"><p style="margin:0 0 10px;letter-spacing:3px;font-size:12px">ROSE SAFARIS AFRICA</p><h1 style="font-family:Georgia,serif;font-weight:400;font-size:34px;margin:0 0 22px">Reset your password.</h1><p style="font-size:16px;line-height:1.7">Dear ${name},</p><p style="font-size:16px;line-height:1.7">We received a request to reset the password for your Rose Safaris Africa account.</p><p style="margin:30px 0"><a href="${esc(resetUrl)}" style="display:inline-block;background:#24231f;color:#fff;text-decoration:none;padding:14px 24px">Reset my password</a></p><p style="font-size:13px;line-height:1.6;color:#706c64">If you did not request a password reset, you can safely ignore this email.</p><p style="font-size:14px;line-height:1.6;margin-top:32px">Warm regards,<br>Rose Safaris Africa</p></div></div>`,
      text: `Dear ${n.recipientName || "there"},\\n\\nWe received a request to reset your Rose Safaris Africa password. Use this secure link:\\n\\n${resetUrl}\\n\\nIf you did not request this, you can safely ignore this email.\\n\\nRose Safaris Africa`,
    };
  }

  const lines: Record<string, string> = {
    ENQUIRY_RECEIVED: "Thank you for contacting Rose Safaris Africa. We have received your journey enquiry and our team will review it shortly.",
    QUOTE_READY: "Your Rose Safaris Africa quote is ready. Please review the quote details and contact our team if you would like any changes.",
    QUOTE_ACCEPTED: "Thank you for accepting your Rose Safaris Africa quote. We will now proceed with your booking arrangements.",
    BOOKING_CONFIRMED: "Your Rose Safaris Africa booking is confirmed. We look forward to welcoming you.",
    PAYMENT_RECEIVED: `We have received your payment for booking ${esc(p.bookingReference)}. Your remaining balance is ${esc(p.remainingFormatted)}.`,
    PAYMENT_FAILED: `We could not confirm your payment for booking ${esc(p.bookingReference)}. Please try again or contact our team.`,
    BALANCE_REMINDER: `This is a reminder that booking ${esc(p.bookingReference)} has an outstanding balance of ${esc(p.balanceFormatted)}.`,
    ITINERARY_UPDATED: "Your Rose Safaris Africa itinerary has been updated. Please review the latest itinerary details.",
  };
  const message = lines[n.type] || "There is an update to your Rose Safaris Africa booking.";
  return {
    html: `<div style="font-family:Arial,sans-serif;max-width:640px;margin:auto"><h2>ROSE SAFARIS AFRICA</h2><p>Dear ${name},</p><p>${message}</p><p>Regards,<br>Rose Safaris Africa</p></div>`,
    text: `Dear ${n.recipientName || "there"},\\n\\n${message}\\n\\nRose Safaris Africa`,
  };
}

export async function queueBalanceReminders() {
  const bookings = await db.booking.findMany({
    where: { status: { in: ["PENDING", "CONFIRMED"] }, balanceMinor: { gt: 0 } },
    include: { customer: true },
  });
  const today = new Date().toISOString().slice(0, 10);
  for (const booking of bookings) {
    const dedupeKey = `BALANCE_REMINDER:${booking.id}:${today}`;
    await queueNotification({
      type: "BALANCE_REMINDER",
      recipientEmail: booking.customer.email,
      recipientName: booking.customer.name,
      subject: "Rose Safaris Africa payment reminder",
      payload: { bookingReference: booking.reference, balanceFormatted: `${booking.currency} ${(booking.balanceMinor / 100).toFixed(2)}` },
      dedupeKey,
    }).catch((error) => {
      if (!(error instanceof Error) || !error.message.includes("Unique constraint")) throw error;
    });
  }
}

export async function processPendingNotifications(limit = 25) {
  const notifications = await db.notification.findMany({
    where: { status: "PENDING", attempts: { lt: 5 } },
    orderBy: { createdAt: "asc" },
    take: limit,
  });
  let sent = 0;
  for (const notification of notifications) {
    try {
      const rendered = render(notification);
      await sendEmail({ to: notification.recipientEmail, subject: notification.subject, ...rendered });
      await db.notification.update({ where: { id: notification.id }, data: { status: "SENT", sentAt: new Date(), attempts: { increment: 1 } } });
      sent++;
    } catch (error) {
      await db.notification.update({
        where: { id: notification.id },
        data: { attempts: { increment: 1 }, lastError: error instanceof Error ? error.message : "EMAIL_SEND_FAILED" },
      });
    }
  }
  return { processed: notifications.length, sent };
}
