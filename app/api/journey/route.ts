import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

function parseDate(value: unknown) {
  if (typeof value !== "string" || !value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

export async function POST(request: Request) {
  try {
    const body = await request.json();

    const name = typeof body.name === "string" ? body.name.trim() : "";
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";

    if (!name || !email) {
      return NextResponse.json({ error: "Name and email are required." }, { status: 400 });
    }

    const customer = await prisma.customer.upsert({
      where: { email },
      update: { name },
      create: { name, email },
    });

    const enquiry = await prisma.journeyEnquiry.create({
      data: {
        customerId: customer.id,
        startDate: parseDate(body.startDate),
        endDate: parseDate(body.endDate),
        guests: typeof body.guests === "number" ? body.guests : undefined,
        travelStyle: typeof body.travelStyle === "string" ? body.travelStyle : undefined,
        interests: Array.isArray(body.interests) ? body.interests.filter((v: unknown) => typeof v === "string") : [],
        destinations: Array.isArray(body.destinations) ? body.destinations.filter((v: unknown) => typeof v === "string") : [],
        notes: typeof body.notes === "string" ? body.notes.trim() : undefined,
      },
    });

    return NextResponse.json({
      success: true,
      message: "Your journey request has been received.",
      enquiryId: enquiry.id,
    });
  } catch (error) {
    console.error("Journey enquiry error", error);
    return NextResponse.json(
      { error: "We could not save your journey request. Please try again." },
      { status: 500 }
    );
  }
}
