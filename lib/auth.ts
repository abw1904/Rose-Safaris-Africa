import { betterAuth } from "better-auth";
import { prismaAdapter } from "@better-auth/prisma-adapter";
import { prisma } from "@/lib/prisma";
import { queueNotification } from "@/lib/notifications";

export const auth = betterAuth({
  database: prismaAdapter(prisma, { provider: "postgresql" }),
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    minPasswordLength: 12,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url }) => {
      await queueNotification({
        type: "PASSWORD_RESET",
        recipientEmail: user.email,
        recipientName: user.name,
        subject: "Reset your Rose Safaris Africa password",
        payload: { resetUrl: url },
      }).catch((error) => console.error("Password reset notification queue error", error));
    },
  },
  emailVerification: {
    sendOnSignUp: true,
    sendOnSignIn: true,
    autoSignInAfterVerification: false,
    expiresIn: 60 * 60,
    sendVerificationEmail: async ({ user, url }) => {
      await queueNotification({
        type: "EMAIL_VERIFICATION",
        recipientEmail: user.email,
        recipientName: user.name,
        subject: "Verify your Rose Safaris Africa email",
        payload: { verificationUrl: url },
      }).catch((error) => console.error("Email verification notification queue error", error));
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
  rateLimit: {
    enabled: true,
    window: 60,
    max: 100,
    customRules: {
      "/sign-in/email": { window: 60, max: 5 },
      "/sign-up/email": { window: 60, max: 3 },
      "/request-password-reset": { window: 300, max: 3 },
    },
  },
  trustedOrigins: process.env.BETTER_AUTH_TRUSTED_ORIGINS
    ? process.env.BETTER_AUTH_TRUSTED_ORIGINS.split(",").map((v) => v.trim()).filter(Boolean)
    : undefined,
});
