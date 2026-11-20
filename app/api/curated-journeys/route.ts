import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const journeys = await prisma.curatedJourney.findMany({
    where: { active: true },
    orderBy: { createdAt: "asc" },
    select: {
      packageCode: true, title: true, priceMinor: true, category: true,
      summary: true, route: true, inclusions: true, exclusions: true,
    },
  });
  return NextResponse.json({ journeys }, { headers: { "Cache-Control": "no-store" } });
}
