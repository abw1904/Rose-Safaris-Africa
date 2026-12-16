import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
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
  const normalized = value.toUpperCase();
  return Object.values(TravelStyle).includes(normalized as TravelStyle) ? (normalized as TravelStyle) : undefined;
}

function stringArray(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value.filter((v): v is string => typeof v === "string").map((v) => v.trim()).filter(Boolean).slice(0, 20);
}

export async function POST(request: Request) {
  const limit = await enforceRateLimit(`journey:${requestIp(request)}`, 10, 60);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many requests. Please try again shortly." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfter) } },
    );
  }

  try {
    const body = await request.json();
    const session = await auth.api.getSession({ headers: await headers() });

    const submittedName = typeof body.name === "string" ? body.name.trim().slice(0, 120) : "";
    const submittedEmail = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const rawPhone = typeof body.phone === "string" ? body.phone.trim() : "";
    const phone = rawPhone.replace(/[\\s().-]/g, "");
    const email = session?.user?.email?.trim().toLowerCase() || submittedEmail;
    const name = session?.user?.name?.trim().slice(0, 120) || submittedName;

    const guests = Number.isInteger(body.guests) ? Number(body.guests) : Number.parseInt(String(body.guests ?? ""), 10);
    const normalizedGuests = Number.isInteger(guests) && guests > 0 && guests <= 100 ? guests : undefined;
    const startDate = parseDate(body.startDate ?? body.arrival);
    const endDate = parseDate(body.endDate ?? body.departure);
    const travelStyle = parseEnum(body.travelStyle ?? body.style);
    const journeyType = body.journeyType === "CURATED_PACKAGE" ? "CURATED_PACKAGE" : "CUSTOM";
    const packageCode = journeyType === "CURATED_PACKAGE" && typeof body.packageCode === "string" ? body.packageCode : undefined;
    let packageName: string | undefined;
    let packagePriceMinor: number | undefined;
    let packagePriceShown: boolean | undefined;
    let packagePriceDisplay: string | undefined;

    if (!name || !/^\S+@\S+\.\S+$/.test(email)) {
      return NextResponse.json({ error: "A valid name and email are required." }, { status: 400 });
    }

    if (!/^\\+[1-9]\\d{7,14}$/.test(phone)) {
      return NextResponse.json({ error: "Enter a valid phone number with its international country code, for example +254 7XX XXX XXX." }, { status: 400 });
    }

    if (session?.user?.email && submittedEmail && submittedEmail !== session.user.email.trim().toLowerCase()) {
      return NextResponse.json({ error: "Your journey request must use the email address on your account." }, { status: 403 });
    }

    if ((body.startDate ?? body.arrival) && !startDate || (body.endDate ?? body.departure) && !endDate) {
      return NextResponse.json({ error: "Travel dates must be valid." }, { status: 400 });
    }

    if (startDate && endDate && endDate < startDate) {
      return NextResponse.json({ error: "Travel end date cannot be before the start date." }, { status: 400 });
    }

    if (body.guests !== undefined && normalizedGuests === undefined) {
      return NextResponse.json({ error: "Guest count must be a whole number between 1 and 100." }, { status: 400 });
    }

    if ((body.travelStyle ?? body.style) !== undefined && !travelStyle) {
      return NextResponse.json({ error: "Invalid travel style." }, { status: 400 });
    }

    if (journeyType === "CURATED_PACKAGE") {
      if (!packageCode || !startDate || !endDate) {
        return NextResponse.json({ error: "Choose an available curated journey and departure date." }, { status: 400 });
      }
      const curatedJourney = await prisma.curatedJourney.findFirst({ where: { packageCode, active: true } });
      if (!curatedJourney) {
        return NextResponse.json({ error: "This curated journey is no longer available. Please refresh the page and try again." }, { status: 400 });
      }
      const departure = await prisma.curatedDeparture.findFirst({ where: { packageCode, active: true, startDate, endDate } });
      if (!departure) {
        return NextResponse.json({ error: "That departure is no longer available. Please refresh the page and choose another date." }, { status: 400 });
      }
      packageName = curatedJourney.title;
      packagePriceMinor = curatedJourney.priceMinor;
      packagePriceShown = curatedJourney.priceDisplay !== "QUOTE";
      packagePriceDisplay = curatedJourney.priceDisplay;
    }

    let customer = session?.user?.id
      ? await prisma.customer.findUnique({ where: { userId: session.user.id } })
      : null;

    if (customer && customer.userId !== session?.user?.id) {
      return NextResponse.json(
        { error: "Your customer profile is associated with another account." },
        { status: 409 },
      );
    }

    if (!customer && session?.user?.id) {
      customer = await prisma.customer.findFirst({
        where: {
          email,
          userId: null,
        },
      });

      if (customer) {
        customer = await prisma.customer.update({
          where: { id: customer.id },
          data: { name, phone, userId: session.user.id },
        });
      }
    }

    if (!customer && !session?.user?.id) {
      const existing = await prisma.customer.findUnique({ where: { email } });

      if (existing?.userId) {
        return NextResponse.json(
          { error: "This email is already associated with a customer account. Please sign in before submitting a journey request." },
          { status: 409 },
        );
      }

      customer = existing;
    }

    if (customer) {
      customer = await prisma.customer.update({
        where: { id: customer.id },
        data: { name, phone },
      });
    } else {
      customer = await prisma.customer.create({
        data: {
          name,
          email,
          phone,
          ...(session?.user?.id ? { userId: session.user.id } : {}),
        },
      });
    }

    const enquiry = await prisma.journeyEnquiry.create({
      data: {
        customerId: customer.id,
        phone,
        startDate,
        endDate,
        guests: normalizedGuests,
        travelStyle,
        interests: stringArray(body.interests),
        destinations: stringArray(body.destinations),
        notes: typeof body.notes === "string" ? body.notes.trim().slice(0, 5000) : undefined,
        journeyType,
        packageCode,
        packageName,
        packagePriceMinor,
        packagePriceShown,
        packagePriceDisplay,
      },
    });

    const siteUrl = (process.env.BETTER_AUTH_URL || process.env.URL || "https://rosesafarisafrica.com").replace(/\/+$/, "");
    const portalUrl = new URL("/account", siteUrl).toString();
    const adminUrl = new URL("/admin/enquiries", siteUrl).toString();
    const travelDates = startDate
      ? endDate
        ? startDate.toISOString().slice(0, 10) + " → " + endDate.toISOString().slice(0, 10)
        : startDate.toISOString().slice(0, 10)
      : "Not specified";

    await Promise.all([
      queueNotification({
        type: "ENQUIRY_RECEIVED",
        recipientEmail: email,
        recipientName: name,
        subject: "We received your Rose Safaris Africa enquiry",
        payload: {
          enquiryId: enquiry.id,
          portalUrl,
        },
        dedupeKey: `ENQUIRY_RECEIVED:${enquiry.id}`,
      }),
      queueNotification({
        type: "ENQUIRY_ADMIN_RECEIVED",
        recipientEmail: process.env.ENQUIRY_NOTIFICATION_EMAIL || "Bookings@rosesafarisafrica.com",
        recipientName: "Rose Safaris Africa team",
        subject: "New journey enquiry from " + name,
        payload: {
          enquiryId: enquiry.id,
          customerName: name,
          customerEmail: email,
          customerPhone: phone,
          destinations: stringArray(body.destinations).join(", ") || "Not specified",
          travelDates,
          guests: normalizedGuests ?? "Not specified",
          travelStyle: travelStyle ?? "Not specified",
          interests: stringArray(body.interests).join(", ") || "Not specified",
          notes: typeof body.notes === "string" ? body.notes.trim().slice(0, 5000) || "No additional brief provided." : "No additional brief provided.",
          journeyType,
          packageCode,
          packageName,
          packagePriceMinor,
          packagePriceDisplay,
          adminUrl,
        },
        dedupeKey: `ENQUIRY_ADMIN_RECEIVED:${enquiry.id}`,
      }),
    ]).catch((error) => {
      console.error("Journey enquiry notification queue error", error);
    });

    return NextResponse.json({
      success: true,
      message: "Your journey request has been received.",
      enquiryId: enquiry.id,
    });
  } catch (error) {
    console.error("Journey enquiry error", error);
    return NextResponse.json({ error: "We could not save your journey request. Please try again." }, { status: 500 });
  }
}
