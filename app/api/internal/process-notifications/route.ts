import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { processPendingNotifications, queueBalanceReminders } from "@/lib/notifications";
import { reconcilePendingPayments } from "@/lib/payment-reconciliation";
import { scanFinanceExceptions } from "@/lib/finance-exceptions";

export const dynamic = "force-dynamic";

function secretsMatch(supplied: string | null, expected: string) {
  if (!supplied) return false;
  const suppliedBytes = Buffer.from(supplied, "utf8");
  const expectedBytes = Buffer.from(expected, "utf8");
  return suppliedBytes.length === expectedBytes.length && timingSafeEqual(suppliedBytes, expectedBytes);
}

function authorized(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;

  const authorization = request.headers.get("authorization");
  const bearer = authorization?.startsWith("Bearer ") ? authorization.slice(7) : null;
  const supplied = request.headers.get("x-cron-secret");
  return secretsMatch(bearer, secret) || secretsMatch(supplied, secret);
}

export async function POST(request: Request) {
  if (!authorized(request)) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  try {
    const payments = await reconcilePendingPayments(20);
    const financeExceptions = await scanFinanceExceptions();
    await queueBalanceReminders();
    const notifications = await processPendingNotifications(50);

    return NextResponse.json({
      ok: true,
      payments,
      financeExceptions,
      notifications,
      processedAt: new Date().toISOString(),
    });
  } catch (error) {
    console.error("Scheduled operations processing error", error);
    return NextResponse.json({ error: "Scheduled operations processing failed." }, { status: 500 });
  }
}
