import { NextResponse } from "next/server";
import { processPendingNotifications, queueBalanceReminders } from "@/lib/notifications";

export const dynamic = "force-dynamic";

function authorized(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const authorization = request.headers.get("authorization");
  const supplied = request.headers.get("x-cron-secret");
  return authorization === `Bearer ${secret}` || supplied === secret;
}

export async function POST(request: Request) {
  if (!authorized(request)) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  try {
    await queueBalanceReminders();
    const result = await processPendingNotifications(50);
    return NextResponse.json({ ok: true, ...result, processedAt: new Date().toISOString() });
  } catch (error) {
    console.error("Scheduled notification processing error", error);
    return NextResponse.json({ error: "Notification processing failed." }, { status: 500 });
  }
}
