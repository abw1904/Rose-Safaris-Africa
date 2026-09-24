import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/require-admin";

export async function GET() {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;
  try {
    const enquiries = await prisma.journeyEnquiry.findMany({
      include: {
        customer: true,
        quotes: {
          include: { booking: { select: { id: true, reference: true } } },
          orderBy: { createdAt: "desc" },
        },
      },
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json({ enquiries });
  } catch (error) {
    console.error("Enquiry list error", error);
    return NextResponse.json({ error: "Unable to load enquiries." }, { status: 500 });
  }
}
