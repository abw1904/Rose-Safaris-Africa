import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { processPendingNotifications, queueBalanceReminders, closeUnpaidJourneys, completePastJourneys } from "@/lib/notifications";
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

  const errors: string[] = [];

  const runStage = async <T>(name: string, operation: () => Promise<T>, fallback: T): Promise<T> => {
    try {
      return await operation();
    } catch (error) {
      console.error(`Scheduled operations stage failed: ${name}`, error);
      errors.push(name);
      return fallback;
    }
  };

  const payments = await runStage(
    "payment-reconciliation",
    () => reconcilePendingPayments(5),
    { checked: 0, paid: 0, failed: 0 },
  );
  const financeExceptions = await runStage(
    "finance-exception-scan",
    () => scanFinanceExceptions(),
    { detected: 0, exceptions: [] },
  );
  const balanceReminders = await runStage("balance-reminders", () => queueBalanceReminders(), { queued: 0 });
  const journeyClosures = await runStage("journey-closures", () => closeUnpaidJourneys(), { closed: 0 });
  const journeyCompletions = await runStage("journey-completions", () => completePastJourneys(), { completed: 0 });
  const notifications = await runStage(
    "notification-processing",
    () => processPendingNotifications(5),
    { processed: 0, sent: 0 },
  );

  return NextResponse.json({
    ok: errors.length === 0,
    errors,
    payments,
    financeExceptions,
    balanceReminders,
    journeyClosures,
    journeyCompletions,
    notifications,
    processedAt: new Date().toISOString(),
  });
}
