import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const [journeys, configuredCount] = await Promise.all([prisma.curatedJourney.findMany({
    where: { active: true },
    orderBy: { createdAt: "asc" },
    select: {
      packageCode: true, title: true, priceMinor: true, showPrice: true, category: true,
      summary: true, route: true, inclusions: true, exclusions: true,
    },
  }), prisma.curatedJourney.count()]);
  const publicJourneys = journeys.map(({ priceMinor, showPrice, ...journey }) => ({ ...journey, showPrice, priceMinor: showPrice ? priceMinor : null }));
  return NextResponse.json({ journeys: publicJourneys, configuredCount }, { headers: { "Cache-Control": "no-store" } });
}
