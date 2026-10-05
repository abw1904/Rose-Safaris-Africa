import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/require-admin";
import { queueNotification } from "@/lib/notifications";
import { writeAuditLog } from "@/lib/audit";

function parseDate(value: unknown) {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "string") return "INVALID";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "INVALID" : date;
}

function normalizeDays(value: unknown) {
  if (!Array.isArray(value)) return null;
  const seen = new Set<number>();
  const days: Array<{ dayNumber: number; date: Date | null; title: string | null; description: string | null; location: string | null }> = [];

  for (const item of value) {
    if (!item || typeof item !== "object") return null;
    const record = item as Record<string, unknown>;
    const dayNumber = Number(record.dayNumber);
    if (!Number.isInteger(dayNumber) || dayNumber < 1 || dayNumber > 366 || seen.has(dayNumber)) return null;
    seen.add(dayNumber);

    const date = parseDate(record.date);
    if (date === "INVALID") return null;

    const text = (key: string, max: number) => {
      const raw = record[key];
      if (raw === null || raw === undefined) return null;
      return typeof raw === "string" ? raw.trim().slice(0, max) || null : null;
    };

    days.push({ dayNumber, date, title: text("title", 200), description: text("description", 5000), location: text("location", 300) });
  }

  return days.sort((a, b) => a.dayNumber - b.dayNumber);
}

export async function GET(request: Request) {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;

  const bookingId = new URL(request.url).searchParams.get("bookingId")?.trim();
  if (!bookingId) return NextResponse.json({ error: "Booking ID is required." }, { status: 400 });

  try {
    const itinerary = await prisma.itinerary.findUnique({
      where: { bookingId },
      include: { days: { orderBy: { dayNumber: "asc" } } },
    });
    return NextResponse.json({ itinerary });
  } catch (error) {
    console.error("Itinerary load error", error);
    return NextResponse.json({ error: "Unable to load itinerary." }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;

  try {
    const body = await request.json();
    const bookingId = typeof body.bookingId === "string" ? body.bookingId.trim() : "";
    const title = typeof body.title === "string" ? body.title.trim().slice(0, 200) || null : null;
    const notes = typeof body.notes === "string" ? body.notes.trim().slice(0, 5000) || null : null;
    const days = normalizeDays(body.days);

    if (!bookingId || days === null) {
      return NextResponse.json({ error: "Booking ID and a valid itinerary day list are required." }, { status: 400 });
    }

    const booking = await prisma.booking.findUnique({ where: { id: bookingId }, include: { customer: true } });
    if (!booking) return NextResponse.json({ error: "Booking not found." }, { status: 404 });

    const itinerary = await prisma.$transaction(async (tx) => {
      const saved = await tx.itinerary.upsert({
        where: { bookingId },
        create: { bookingId, title, notes },
        update: { title, notes },
      });

      await tx.itineraryDay.deleteMany({ where: { itineraryId: saved.id } });

      if (days.length) {
        await tx.itineraryDay.createMany({
          data: days.map((day) => ({
            itineraryId: saved.id,
            dayNumber: day.dayNumber,
            date: day.date,
            title: day.title,
            description: day.description,
            location: day.location,
          })),
        });
      }

      return tx.itinerary.findUnique({ where: { id: saved.id }, include: { days: { orderBy: { dayNumber: "asc" } } } });
    });

    const baseUrl = process.env.BETTER_AUTH_URL || process.env.URL || "";
    await queueNotification({
      type: "ITINERARY_UPDATED",
      recipientEmail: booking.customer.email,
      recipientName: booking.customer.name,
      subject: `Your Rose Safaris Africa itinerary has been updated — ${booking.reference}`,
      payload: { bookingReference: booking.reference, portalUrl: `${baseUrl}/account`, title: itinerary?.title ?? null, notes: itinerary?.notes ?? null, days: (itinerary?.days ?? []).map((day) => ({ dayNumber: day.dayNumber, date: day.date ? day.date.toISOString().slice(0, 10) : null, title: day.title, description: day.description, location: day.location })) },
    }).catch((error) =>
      console.error("Itinerary notification queue error", error),
    );

    await writeAuditLog({
      actorUserId: auth.session?.user.id,
      action: "ITINERARY_UPDATED",
      entityType: "Itinerary",
      entityId: itinerary?.id ?? booking.id,
      metadata: { bookingId: booking.id, reference: booking.reference, dayCount: days.length },
    }).catch((error) =>
      console.error("Itinerary audit error", error),
    );

    return NextResponse.json({ itinerary });
  } catch (error) {
    console.error("Itinerary update error", error);
    return NextResponse.json({ error: "Unable to save itinerary." }, { status: 500 });
  }
}
