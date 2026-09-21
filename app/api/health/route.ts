import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;

    await Promise.all([
      prisma.user.count(),
      prisma.session.count(),
      prisma.account.count(),
      prisma.verification.count(),
    ]);

    return NextResponse.json({
      ok: true,
      service: "rose-safaris-africa",
      database: true,
      authDatabase: true,
    });
  } catch (error) {
    console.error("Health check failed", error);
    return NextResponse.json(
      {
        ok: false,
        service: "rose-safaris-africa",
        database: false,
        authDatabase: false,
      },
      { status: 503 },
    );
  }
}
