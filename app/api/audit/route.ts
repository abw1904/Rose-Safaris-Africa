import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/require-admin";

export async function GET(request: Request) {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;

  const url = new URL(request.url);
  const entityType = url.searchParams.get("entityType")?.trim();
  const action = url.searchParams.get("action")?.trim();
  const entityId = url.searchParams.get("entityId")?.trim();
  const limitValue = Number(url.searchParams.get("limit") || 100);
  const take = Number.isInteger(limitValue) ? Math.min(Math.max(limitValue, 1), 200) : 100;

  try {
    const events = await prisma.auditLog.findMany({
      where: {
        ...(entityType ? { entityType } : {}),
        ...(action ? { action } : {}),
        ...(entityId ? { entityId } : {}),
      },
      orderBy: { createdAt: "desc" },
      take,
    });
    return NextResponse.json({ events });
  } catch (error) {
    console.error("Audit list error", error);
    return NextResponse.json({ error: "Unable to load audit activity." }, { status: 500 });
  }
}
