import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import type { CuratedPriceDisplay } from "@prisma/client";
import { requireAdmin } from "@/lib/require-admin";

function cleanList(value: unknown) {
  if (Array.isArray(value)) return value.filter((item): item is string => typeof item === "string").map((item) => item.trim()).filter(Boolean).slice(0, 30);
  if (typeof value === "string") return value.split("\n").map((item) => item.trim()).filter(Boolean).slice(0, 30);
  return [];
}
function parse(body: Record<string, unknown>) {
  const title = typeof body.title === "string" ? body.title.trim().slice(0, 120) : "";
  const category = typeof body.category === "string" ? body.category.trim().slice(0, 80) : "";
  const summary = typeof body.summary === "string" ? body.summary.trim().slice(0, 500) : "";
  const route = typeof body.route === "string" ? body.route.trim().slice(0, 300) : "";
  const priceDisplay: CuratedPriceDisplay = body.priceDisplay === "FROM" || body.priceDisplay === "QUOTE" || body.priceDisplay === "FIXED" ? body.priceDisplay : "FIXED";
  const price = Number(body.price);
  const priceMinor = Number.isFinite(price) && price >= 0 && price <= 1000000 ? Math.round(price * 100) : 0;
  const inclusions = cleanList(body.inclusions);
  const exclusions = cleanList(body.exclusions);
  if (!title || !category || !summary || !route || (priceDisplay !== "QUOTE" && priceMinor <= 0)) return { error: "Complete the title, category, summary and route; enter a valid per-person price unless this is quotation-only." as const };
  return { data: { title, category, summary, route, priceMinor, priceDisplay, inclusions, exclusions } };
}

export async function GET() {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;
  const journeys = await prisma.curatedJourney.findMany({ orderBy: { createdAt: "asc" } });
  return NextResponse.json({ journeys });
}

export async function POST(request: Request) {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;
  try {
    const body = await request.json();
    const parsed = parse(body);
    if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
    const count = await prisma.curatedJourney.count();
    if (count >= 2) return NextResponse.json({ error: "A maximum of two curated journeys can be configured. Delete one before adding another." }, { status: 409 });
    const journey = await prisma.curatedJourney.create({
      data: { ...parsed.data, packageCode: "CURATED_" + randomUUID().replace(/-/g, "") },
    });
    return NextResponse.json({ journey }, { status: 201 });
  } catch (error) {
    console.error("Curated journey creation error", error);
    return NextResponse.json({ error: "Unable to create the curated journey." }, { status: 400 });
  }
}

export async function PATCH(request: Request) {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;
  try {
    const body = await request.json();
    if (typeof body.allActive === "boolean" && Object.keys(body).length === 1) {
      const result = await prisma.curatedJourney.updateMany({ data: { active: body.allActive } });
      return NextResponse.json({ updated: result.count, active: body.allActive });
    }
    if (typeof body.packageCode !== "string") return NextResponse.json({ error: "Journey identifier is required." }, { status: 400 });
    if (typeof body.active === "boolean" && Object.keys(body).length === 2) {
      const journey = await prisma.curatedJourney.update({ where: { packageCode: body.packageCode }, data: { active: body.active } });
      return NextResponse.json({ journey });
    }
    const parsed = parse(body);
    if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
    const journey = await prisma.curatedJourney.update({ where: { packageCode: body.packageCode }, data: parsed.data });
    return NextResponse.json({ journey });
  } catch (error) {
    console.error("Curated journey update error", error);
    return NextResponse.json({ error: "Unable to update the curated journey." }, { status: 400 });
  }
}

export async function DELETE(request: Request) {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;
  try {
    const body = await request.json();
    if (typeof body.packageCode !== "string") return NextResponse.json({ error: "Journey identifier is required." }, { status: 400 });
    await prisma.$transaction([
      prisma.curatedDeparture.deleteMany({ where: { packageCode: body.packageCode } }),
      prisma.curatedJourney.delete({ where: { packageCode: body.packageCode } }),
    ]);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Curated journey deletion error", error);
    return NextResponse.json({ error: "Unable to delete the curated journey." }, { status: 400 });
  }
}
