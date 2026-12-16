import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { headers } from "next/headers";

async function getCustomer() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return { session: null, customer: null };
  let customer = await prisma.customer.findUnique({ where: { userId: session.user.id } });
  if (!customer) {
    customer = await prisma.customer.findFirst({
      where: {
        email: session.user.email.trim().toLowerCase(),
        userId: null,
      },
    });
    if (customer) {
      customer = await prisma.customer.update({
        where: { id: customer.id },
        data: { userId: session.user.id, name: session.user.name },
      });
    }
  }
  return { session, customer };
}

const bookingSelect: Prisma.BookingSelect = {
  id: true,
  reference: true,
  currency: true,
  totalMinor: true,
  depositMinor: true,
  balanceMinor: true,
  status: true,
  cancellationRequests: { where: { status: { in: ["REQUESTED", "UNDER_REVIEW", "APPROVED", "DECLINED", "REFUNDED"] } }, orderBy: { requestedAt: "desc" }, take: 3, select: { id: true, status: true, reason: true, policyVersion: true, requestedAt: true, reviewedAt: true, approvedRefundMinor: true, assessedChargeMinor: true } },
  travelStart: true,
  travelEnd: true,
  customer: { select: { name: true, email: true } },
  payments: {
    where: { status: { in: ["PENDING", "PAID", "PARTIALLY_REFUNDED"] } },
    select: { amountMinor: true, currency: true, status: true, receivedAt: true, transactionId: true, provider: true },
    orderBy: { createdAt: "desc" },
  },
  refunds: {
    where: { status: "PROCESSED" },
    select: { id: true, amountMinor: true, currency: true, provider: true, reference: true, processedAt: true },
    orderBy: { processedAt: "desc" },
  },
  itinerary: {
    select: {
      title: true,
      notes: true,
      days: {
        orderBy: { dayNumber: "asc" },
        select: { dayNumber: true, date: true, title: true, description: true, location: true },
      },
    },
  },
};

export async function GET() {
  try {
    const { session, customer } = await getCustomer();
    if (!session) return NextResponse.json({ error: "Please sign in to view your journey." }, { status: 401, headers: { "Cache-Control": "private, no-store, max-age=0" } });
    if (!customer) return NextResponse.json({ enquiries: [], quotes: [], bookings: [], booking: null }, { headers: { "Cache-Control": "private, no-store, max-age=0" } });

    const [enquiries, quotes, bookings] = await Promise.all([
      prisma.journeyEnquiry.findMany({
        where: { customerId: customer.id },
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          startDate: true,
          endDate: true,
          guests: true,
          travelStyle: true,
          interests: true,
          destinations: true,
          notes: true,
          journeyType: true,
          packageCode: true,
          packageName: true,
          packagePriceMinor: true,
          status: true,
          createdAt: true,
          quotes: {
            orderBy: { createdAt: "desc" },
            select: {
              id: true,
              currency: true,
              totalMinor: true,
              depositMinor: true,
              balanceMinor: true,
              depositPercent: true,
              status: true,
              expiresAt: true,
              notes: true,
              createdAt: true,
            },
          },
        },
      }),
      prisma.quote.findMany({
        where: { enquiry: { customerId: customer.id } },
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          currency: true,
          totalMinor: true,
          depositMinor: true,
          balanceMinor: true,
          depositPercent: true,
          status: true,
          expiresAt: true,
          notes: true,
          createdAt: true,
          enquiry: {
            select: {
              id: true,
              startDate: true,
              endDate: true,
              guests: true,
              destinations: true,
              travelStyle: true,
            },
          },
          booking: { select: { id: true, reference: true, status: true } },
        },
      }),
      prisma.booking.findMany({
        where: { customerId: customer.id },
        orderBy: { createdAt: "desc" },
        select: bookingSelect,
      }),
    ]);

    return NextResponse.json({
      enquiries,
      quotes,
      bookings,
      booking: bookings[0] ?? null,
    }, { headers: { "Cache-Control": "private, no-store, max-age=0", Vary: "Cookie" } });
  } catch (error) {
    console.error("Customer journey lookup error", error);
    return NextResponse.json({ error: "Unable to load your journey." }, { status: 500, headers: { "Cache-Control": "private, no-store, max-age=0" } });
  }
}

export async function POST() {
  return GET();
}
