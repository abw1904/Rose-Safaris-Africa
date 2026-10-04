import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
export async function GET() {
  const departures = await prisma.curatedDeparture.findMany({ where: { active: true }, orderBy: { startDate: "asc" } });
  return NextResponse.json({ departures }, { headers: { "Cache-Control": "public, max-age=300, s-maxage=300" } });
}