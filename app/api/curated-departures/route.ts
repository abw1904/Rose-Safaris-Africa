import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
export async function GET() {
  const journeys = await prisma.curatedJourney.findMany({ where: { active: true }, select: { packageCode: true } });
  const departures = await prisma.curatedDeparture.findMany({ where: { active: true, packageCode: { in: journeys.map((journey) => journey.packageCode) } }, orderBy: { startDate: "asc" } });
  return NextResponse.json({ departures }, { headers: { "Cache-Control": "no-store" } });
}