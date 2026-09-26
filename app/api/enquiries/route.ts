import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/require-admin";
import { adminListParams, dateWhere } from "@/lib/admin-list-query";

export async function GET(request: Request) {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;
  try {
    const params = adminListParams(new URL(request.url));
    const where = { createdAt: dateWhere(params.from, params.to) };
    const orderBy = params.sort === "oldest" ? { createdAt: "asc" as const }
      : params.sort === "status" ? { status: "asc" as const }
      : params.sort === "name" ? { customer: { name: "asc" as const } }
      : { createdAt: "desc" as const };
    const [enquiries, total] = await prisma.$transaction([
      prisma.journeyEnquiry.findMany({
        where,
        include: {
          customer: true,
          quotes: {
            include: { booking: { select: { id: true, reference: true } } },
            orderBy: { createdAt: "desc" },
          },
        },
        orderBy,
        skip: params.skip,
        take: params.pageSize,
      }),
      prisma.journeyEnquiry.count({ where }),
    ]);
    return NextResponse.json({ enquiries, pagination: { total, page: params.page, pageSize: params.pageSize, range: params.range, sort: params.sort } });
  } catch (error) {
    console.error("Enquiry list error", error);
    return NextResponse.json({ error: "Unable to load enquiries." }, { status: 500 });
  }
}
