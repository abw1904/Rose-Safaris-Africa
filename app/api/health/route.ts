import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET() {
  const startedAt = Date.now();

  try {
    await prisma.$queryRaw`SELECT 1`;

    const required = [
      ["DATABASE_URL", process.env.DATABASE_URL],
      ["BETTER_AUTH_SECRET", process.env.BETTER_AUTH_SECRET],
      ["BETTER_AUTH_URL", process.env.BETTER_AUTH_URL],
      ["PAYSTACK_SECRET_KEY", process.env.PAYSTACK_SECRET_KEY],
      ["RESEND_API_KEY", process.env.RESEND_API_KEY],
      ["EMAIL_FROM", process.env.EMAIL_FROM],
      ["CRON_SECRET", process.env.CRON_SECRET],
    ] as const;

    const missing = required.filter(([, value]) => !value).map(([name]) => name);

    if (missing.length > 0) {
      return NextResponse.json(
        { status: "degraded", database: "ok", missingConfiguration: missing, responseTimeMs: Date.now() - startedAt },
        { status: 503 },
      );
    }

    return NextResponse.json({
      status: "ok",
      database: "ok",
      responseTimeMs: Date.now() - startedAt,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error("Health check failed", error);
    return NextResponse.json(
      { status: "unhealthy", database: "unavailable", responseTimeMs: Date.now() - startedAt },
      { status: 503 },
    );
  }
}
