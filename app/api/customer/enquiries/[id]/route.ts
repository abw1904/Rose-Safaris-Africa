import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { enforceRateLimit, requestIp } from "@/lib/rate-limit";
import { queueNotification } from "@/lib/notifications";

const MAX_DETAILS = 5000;

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const limit = await enforceRateLimit(`enquiry-details:${requestIp(request)}`, 10, 60);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many requests. Please try again shortly." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfter) } },
    );
  }

  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session) return NextResponse.json({ error: "Please sign in to update your enquiry." }, { status: 401 });
    if (session.user.role === "admin") return NextResponse.json({ error: "Use the admin enquiry controls for this action." }, { status: 403 });

    const { id } = await params;
    const body = await request.json().catch(() => null);
    const details = typeof body?.details === "string" ? body.details.trim() : "";

    if (!details || details.length > MAX_DETAILS) {
      return NextResponse.json(
        { error: `Please provide between 1 and ${MAX_DETAILS.toLocaleString()} characters.` },
        { status: 400 },
      );
    }

    const customer = await prisma.customer.findUnique({
      where: { userId: session.user.id },
      select: { id: true, name: true, email: true },
    });
    if (!customer) return NextResponse.json({ error: "Customer profile not found." }, { status: 404 });

    const enquiry = await prisma.journeyEnquiry.findFirst({
      where: { id, customerId: customer.id },
      select: { id: true, notes: true },
    });
    if (!enquiry) return NextResponse.json({ error: "Journey enquiry not found." }, { status: 404 });

    const timestamp = new Intl.DateTimeFormat("en-GB", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Africa/Nairobi",
    }).format(new Date());

    const addition = `Customer update · ${timestamp}\n${details}`;
    const notes = [enquiry.notes?.trim(), addition].filter(Boolean).join("\n\n").slice(0, 10000);

    const updated = await prisma.journeyEnquiry.update({
      where: { id: enquiry.id },
      data: { notes },
      select: { id: true, notes: true, status: true, updatedAt: true },
    });

    await queueNotification({
      type: "ENQUIRY_DETAILS_ADDED",
      recipientEmail: "bookings@rosesafarisafrica.com",
      recipientName: "Rose Safaris Africa bookings",
      subject: `Customer added details to journey enquiry ${enquiry.id}`,
      payload: {
        enquiryId: enquiry.id,
        customerName: customer.name,
        customerEmail: customer.email,
        details,
        portalUrl: new URL("/admin/enquiries", (process.env.BETTER_AUTH_URL || process.env.URL || "https://rosesafarisafrica.com").replace(/\/+$/, "")).toString(),
      },
      dedupeKey: `ENQUIRY_DETAILS_ADDED:${enquiry.id}:${updated.updatedAt.toISOString()}`,
    }).catch((error) => {
      console.error("Enquiry details notification queue error", error);
    });

    await prisma.auditLog.create({
      data: {
        actorUserId: session.user.id,
        action: "ENQUIRY_DETAILS_ADDED",
        entityType: "JOURNEY_ENQUIRY",
        entityId: enquiry.id,
        metadata: { characters: details.length },
      },
    });

    return NextResponse.json({ success: true, enquiry: updated });
  } catch (error) {
    console.error("Customer enquiry update error", error);
    return NextResponse.json({ error: "Unable to update your journey enquiry." }, { status: 500 });
  }
}

function enquiryStatusAfterUpdate(currentNotes: string | null) {
  // Keep an existing sales state intact; customer updates should not reopen converted/closed work.
  return undefined;
}
