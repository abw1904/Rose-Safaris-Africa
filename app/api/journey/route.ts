import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { TravelStyle } from "@prisma/client";

function parseDate(value: unknown) {
  if (typeof value !== "string" || !value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

function parseEnum(value: unknown): TravelStyle | undefined {
  if (typeof value !== "string") return undefined;
  return Object.values(TravelStyle).includes(value as TravelStyle)
    ? (value as TravelStyle)
    : undefined;
}

function stringArray(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value
    .filter((v): v is string => typeof v === "string")
    .map((v) => v.trim())
    .filter(Boolean)
    .slice(0, 20);
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const name = typeof body.name === "string" ? body.name.trim().slice(0, 120) : "";
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const guests = typeof body.guests === "number" && Number.isInteger(body.guests) && body.guests > 0 && body.guests <= 100
      ? body.guests
      : undefined;

    if (!name || !email || !email.includes("@")) {
      return NextResponse.json({ error: "A valid name and email are required." }, { status: 400 });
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
        guests,
        travelStyle: parseEnum(body.travelStyle),
        interests: stringArray(body.interests),
        destinations: stringArray(body.destinations),
        notes: typeof body.notes === "string" ? body.notes.trim().slice(0, 5000) : undefined,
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
