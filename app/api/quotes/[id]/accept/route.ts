import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/require-admin";

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const quote = await prisma.quote.update({ where: { id }, data: { status: "ACCEPTED" } });
    return NextResponse.json({ quote });
  } catch (error) {
    console.error("Quote acceptance error", error);
    return NextResponse.json({ error: "Unable to accept quote." }, { status: 500 });
  }
}
