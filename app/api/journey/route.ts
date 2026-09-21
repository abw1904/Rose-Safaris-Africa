import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { TravelStyle } from "@prisma/client";
import { enforceRateLimit, requestIp } from "@/lib/rate-limit";
import { queueNotification } from "@/lib/notifications";

function parseDate(value: unknown) {
  if (typeof value !== "string" || !value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

function parseEnum(value: unknown): TravelStyle | undefined {
  if (typeof value !== "string") return undefined;
  return Object.values(TravelStyle).includes(value as TravelStyle) ? (value as TravelStyle) : undefined;
}

function stringArray(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value.filter((v): v is string => typeof v === "string").map(v => v.trim()).filter(Boolean).slice(0, 20);
}

export async function POST(request: Request) {
  const limit = await enforceRateLimit(`journey:${requestIp(request)}`, 10, 60);
  if (!limit.allowed) return NextResponse.json({ error: "Too many requests. Please try again shortly." }, { status: 429, headers: { "Retry-After": String(limit.retryAfter) } });
  try {
    const body = await request.json();
    const name = typeof body.name === "string" ? body.name.trim().slice(0, 120) : "";
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const guests = typeof body.guests === "number" && Number.isInteger(body.guests) && body.guests > 0 && body.guests <= 100 ? body.guests : undefined;
    const startDate = parseDate(body.startDate);
    const endDate = parseDate(body.endDate);

    if (!name || !/^\S+@\S+\.\S+$/.test(email)) {
      return NextResponse.json({ error: "A valid name and email are required." }, { status: 400 });
    }
    if (body.startDate && !startDate || body.endDate && !endDate) {
      return NextResponse.json({ error: "Travel dates must be valid." }, { status: 400 });
    }
    if (startDate && endDate && endDate < startDate) {
      return NextResponse.json({ error: "Travel end date cannot be before the start date." }, { status: 400 });
    }
    if (body.guests !== undefined && guests === undefined) {
      return NextResponse.json({ error: "Guest count must be a whole number between 1 and 100." }, { status: 400 });
    }
    if (body.travelStyle !== undefined && !parseEnum(body.travelStyle)) {
      return NextResponse.json({ error: "Invalid travel style." }, { status: 400 });
    }

    const customer = await prisma.customer.upsert({
      where: { email },
      update: { name },
      create: { name, email },
    });

    const enquiry = await prisma.journeyEnquiry.create({
      data: {
        customerId: customer.id,
        startDate,
        endDate,
        guests,
        travelStyle: parseEnum(body.travelStyle),
        interests: stringArray(body.interests),
        destinations: stringArray(body.destinations),
        notes: typeof body.notes === "string" ? body.notes.trim().slice(0, 5000) : undefined,
      },
    });

    await queueNotification({ type: "ENQUIRY_RECEIVED", recipientEmail: email, recipientName: name, subject: "We received your Rose Safaris Africa enquiry", payload: { enquiryId: enquiry.id } });
    return NextResponse.json({ success: true, message: "Your journey request has been received.", enquiryId: enquiry.id });
  } catch (error) {
    console.error("Journey enquiry error", error);
    return NextResponse.json({ error: "We could not save your journey request. Please try again." }, { status: 500 });
  }
}
