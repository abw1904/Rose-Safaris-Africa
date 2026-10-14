function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[character] ?? character;
  });
}

import { betterAuth } from "better-auth";
import { prismaAdapter } from "@better-auth/prisma-adapter";
import { prisma } from "@/lib/prisma";
import { queueNotification } from "@/lib/notifications";
import { sendEmail } from "@/lib/email";

export const auth = betterAuth({
  database: prismaAdapter(prisma, { provider: "postgresql" }),
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    minPasswordLength: 12,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url }) => {
      const safeName = escapeHtml(user.name ?? "");
      const safeUrl = escapeHtml(url);
      try {
        await sendEmail({
          to: user.email,
          subject: "Reset your Rose Safaris Africa password",
          html: `<div style="font-family:Arial,sans-serif;max-width:640px;margin:auto"><h2>ROSE SAFARIS AFRICA</h2><p>Dear ${safeName},</p><p>We received a request to reset your Rose Safaris Africa password.</p><p><a href="${safeUrl}">Reset your password</a></p><p>If you did not request this, you can ignore this email.</p><p>Regards,<br>Rose Safaris Africa</p></div>`,
          text: `Dear ${user.name},\n\nWe received a request to reset your Rose Safaris Africa password.\n\nReset your password: ${url}\n\nIf you did not request this, you can ignore this email.\n\nRose Safaris Africa`,
        });
      } catch (error) {
        console.error("Password reset direct email failed; queuing fallback", error);
        await queueNotification({
          type: "PASSWORD_RESET",
          recipientEmail: user.email,
          recipientName: user.name,
          subject: "Reset your Rose Safaris Africa password",
          payload: { resetUrl: url },
        });
      }
    },
  },
  emailVerification: {
    sendOnSignUp: true,
    sendOnSignIn: true,
    autoSignInAfterVerification: false,
    expiresIn: 60 * 60,
    sendVerificationEmail: async ({ user, url }) => {
      const safeName = escapeHtml(user.name ?? "");
      const safeUrl = escapeHtml(url);
      try {
        await sendEmail({
          to: user.email,
          subject: "Verify your Rose Safaris Africa email",
          html: `<div style="font-family:Arial,sans-serif;max-width:640px;margin:auto"><h2>ROSE SAFARIS AFRICA</h2><p>Dear ${safeName},</p><p>Please verify your email address to activate your private Rose Safaris Africa journey portal.</p><p><a href="${safeUrl}">Verify your email address</a></p><p>This verification link expires in one hour.</p><p>Regards,<br>Rose Safaris Africa</p></div>`,
          text: `Dear ${user.name},\n\nPlease verify your email address to activate your private Rose Safaris Africa journey portal.\n\nVerify your email address: ${url}\n\nThis verification link expires in one hour.\n\nRose Safaris Africa`,
        });
      } catch (error) {
        console.error("Email verification direct email failed; queuing fallback", error);
        await queueNotification({
          type: "EMAIL_VERIFICATION",
          recipientEmail: user.email,
          recipientName: user.name,
          subject: "Verify your Rose Safaris Africa email",
          payload: { verificationUrl: url },
        });
      }
    },
  },
  user: {
    additionalFields: {
      role: {
        type: "string",
        required: false,
        defaultValue: "customer",
        input: false,
      },
    },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24,
  },
  advanced: {
    ipAddress: {
      ipAddressHeaders: ["x-nf-client-connection-ip", "x-real-ip"],
    },
  },
  rateLimit: {
    enabled: true,
    window: 60,
    max: 100,
    customRules: {
      "/sign-in/email": { window: 60, max: 5 },
      "/sign-up/email": { window: 60, max: 3 },
      "/request-password-reset": { window: 300, max: 3 },
      "/send-verification-email": { window: 300, max: 3 },
      "/reset-password": { window: 300, max: 5 },
    },
  },
  trustedOrigins: process.env.BETTER_AUTH_TRUSTED_ORIGINS
    ? process.env.BETTER_AUTH_TRUSTED_ORIGINS.split(",").map((v) => v.trim()).filter(Boolean)
    : undefined,
});
