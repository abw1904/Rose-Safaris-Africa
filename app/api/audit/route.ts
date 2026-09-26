import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/require-admin";
import { adminListParams, dateWhere } from "@/lib/admin-list-query";

export async function GET(request: Request) {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;

  const url = new URL(request.url);
  const entityType = url.searchParams.get("entityType")?.trim();
  const action = url.searchParams.get("action")?.trim();
  const entityId = url.searchParams.get("entityId")?.trim();
  const params = adminListParams(url);
  const where = {
    ...(entityType ? { entityType } : {}),
    ...(action ? { action } : {}),
    ...(entityId ? { entityId } : {}),
    createdAt: dateWhere(params.from, params.to),
  };
  try {
    const orderBy = params.sort === "oldest" ? { createdAt: "asc" as const }
      : params.sort === "status" ? { action: "asc" as const }
      : { createdAt: "desc" as const };
    const [events, total] = await prisma.$transaction([
      prisma.auditLog.findMany({ where, orderBy, skip: params.skip, take: params.pageSize }),
      prisma.auditLog.count({ where }),
    ]);
    return NextResponse.json({ events, pagination: { total, page: params.page, pageSize: params.pageSize, range: params.range, sort: params.sort } });
  } catch (error) {
    console.error("Audit list error", error);
    return NextResponse.json({ error: "Unable to load audit activity." }, { status: 500 });
  }
}
