import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/require-admin";

export async function GET() {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;
  try {
    const suppliers = await prisma.supplier.findMany({
      include: { _count: { select: { vehicles: true, drivers: true, accommodations: true, activities: true } } },
      orderBy: { name: "asc" },
    });
    return NextResponse.json({ suppliers });
  } catch (error) {
    console.error("Supplier list error", error);
    return NextResponse.json({ error: "Unable to load suppliers." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;
  try {
    const body = await request.json();
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name) return NextResponse.json({ error: "Supplier name is required." }, { status: 400 });

    const supplier = await prisma.supplier.create({
      data: {
        name,
        contactName: typeof body.contactName === "string" ? body.contactName.trim() : undefined,
        email: typeof body.email === "string" ? body.email.trim().toLowerCase() : undefined,
        phone: typeof body.phone === "string" ? body.phone.trim() : undefined,
        notes: typeof body.notes === "string" ? body.notes.trim() : undefined,
      },
    });
    return NextResponse.json({ supplier }, { status: 201 });
  } catch (error) {
    console.error("Supplier creation error", error);
    return NextResponse.json({ error: "Unable to create supplier." }, { status: 500 });
  }
}
