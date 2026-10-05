import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/require-admin";

const PACKAGES = new Set(["CLASSIC_3000", "SKY_5500"]);

export async function GET() {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;
  const departures = await prisma.curatedDeparture.findMany({ orderBy: [{ packageCode: "asc" }, { startDate: "asc" }] });
  return NextResponse.json({ departures });
}

export async function POST(request: Request) {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;
  try {
    const body = await request.json();
    const packageCode = typeof body.packageCode === "string" ? body.packageCode : "";
    const startDate = new Date(body.startDate);
    const endDate = new Date(body.endDate);
    if (!PACKAGES.has(packageCode)) return NextResponse.json({ error: "Select a valid curated package." }, { status: 400 });
    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime()) || endDate <= startDate) return NextResponse.json({ error: "Enter valid departure dates." }, { status: 400 });
    const departure = await prisma.curatedDeparture.create({ data: { packageCode, startDate, endDate } });
    return NextResponse.json({ departure }, { status: 201 });
  } catch (error) {
    console.error("Curated departure creation error", error);
    return NextResponse.json({ error: "Unable to add departure. It may already exist." }, { status: 400 });
  }
}

export async function PATCH(request: Request) {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;
  try {
    const body = await request.json();
    if (typeof body.id !== "string") return NextResponse.json({ error: "Departure id is required." }, { status: 400 });
    const departure = await prisma.curatedDeparture.update({ where: { id: body.id }, data: { active: Boolean(body.active) } });
    return NextResponse.json({ departure });
  } catch {
    return NextResponse.json({ error: "Unable to update departure." }, { status: 400 });
  }
}
