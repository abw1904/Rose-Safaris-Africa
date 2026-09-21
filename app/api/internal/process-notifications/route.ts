import { NextResponse } from "next/server";
import { processPendingNotifications, queueBalanceReminders } from "@/lib/notifications";

async function run(request: Request) {
  const expected = process.env.CRON_SECRET;
  const supplied = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!expected || supplied !== expected) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  try {
    await queueBalanceReminders();
    const result = await processPendingNotifications(25);
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    console.error("Notification worker error", error);
    return NextResponse.json({ error: "Notification processing failed." }, { status: 500 });
  }
}

export async function GET(request: Request) {
  return run(request);
}

export async function POST(request: Request) {
  return run(request);
}
