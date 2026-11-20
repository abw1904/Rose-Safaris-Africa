import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/require-admin";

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
    const packageExists = await prisma.curatedJourney.findFirst({ where: { packageCode, active: true }, select: { packageCode: true } });
    if (!packageExists) return NextResponse.json({ error: "Select an active curated journey." }, { status: 400 });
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
    const data: { active?: boolean; startDate?: Date; endDate?: Date } = {};
    if (typeof body.active === "boolean") data.active = body.active;
    if (body.startDate !== undefined || body.endDate !== undefined) {
      const current = await prisma.curatedDeparture.findUnique({ where: { id: body.id } });
      if (!current) return NextResponse.json({ error: "Departure not found." }, { status: 404 });
      const startDate = body.startDate !== undefined ? new Date(body.startDate) : current.startDate;
      const endDate = body.endDate !== undefined ? new Date(body.endDate) : current.endDate;
      if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime()) || endDate <= startDate) {
        return NextResponse.json({ error: "Enter valid departure dates." }, { status: 400 });
      }
      data.startDate = startDate;
      data.endDate = endDate;
    }
    if (Object.keys(data).length === 0) return NextResponse.json({ error: "No changes supplied." }, { status: 400 });
    try {
      const departure = await prisma.curatedDeparture.update({ where: { id: body.id }, data });
      return NextResponse.json({ departure });
    } catch {
      return NextResponse.json({ error: "Unable to update departure. That date may already exist." }, { status: 400 });
    }
  } catch {
    return NextResponse.json({ error: "Unable to update departure." }, { status: 400 });
  }
}


export async function DELETE(request: Request) {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;
  try {
    const body = await request.json();
    if (typeof body.id !== "string") return NextResponse.json({ error: "Departure id is required." }, { status: 400 });
    await prisma.curatedDeparture.delete({ where: { id: body.id } });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Unable to delete departure." }, { status: 400 });
  }
}
