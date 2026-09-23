import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { headers } from "next/headers";

async function getCustomer() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return { session: null, customer: null };
  let customer = await prisma.customer.findUnique({ where: { userId: session.user.id } });
  if (!customer) {
    customer = await prisma.customer.findUnique({ where: { email: session.user.email } });
    if (customer && !customer.userId) {
      customer = await prisma.customer.update({ where: { id: customer.id }, data: { userId: session.user.id, name: session.user.name } });
    }
  }
  return { session, customer };
}

export async function GET() {
  try {
    const { session, customer } = await getCustomer();
    if (!session) return NextResponse.json({ error: "Please sign in to view your journey." }, { status: 401 });
    if (!customer) return NextResponse.json({ enquiries: [], quotes: [], booking: null });

    const [enquiries, quotes, booking] = await Promise.all([
      prisma.journeyEnquiry.findMany({
        where: { customerId: customer.id },
        orderBy: { createdAt: "desc" },
        include: { quotes: { orderBy: { createdAt: "desc" }, select: { id: true, currency: true, totalMinor: true, depositMinor: true, balanceMinor: true, depositPercent: true, status: true, expiresAt: true, notes: true, createdAt: true } } },
      }),
      prisma.quote.findMany({
        where: { enquiry: { customerId: customer.id } },
        orderBy: { createdAt: "desc" },
        include: { enquiry: { select: { id: true, startDate: true, endDate: true, guests: true, destinations: true, travelStyle: true } }, booking: { select: { id: true, reference: true, status: true } } },
      }),
      prisma.booking.findFirst({
        where: { customerId: customer.id },
        orderBy: { createdAt: "desc" },
        select: {
          id: true, reference: true, currency: true, totalMinor: true, depositMinor: true, balanceMinor: true, status: true, travelStart: true, travelEnd: true,
          customer: { select: { name: true, email: true } },
          payments: { where: { status: { in: ["PAID", "PARTIALLY_REFUNDED"] } }, select: { amountMinor: true, currency: true, status: true, receivedAt: true }, orderBy: { createdAt: "desc" } },
          itinerary: { select: { title: true, notes: true, days: { orderBy: { dayNumber: "asc" }, select: { dayNumber: true, date: true, title: true, description: true, location: true } } } },
        },
      }),
    ]);

    return NextResponse.json({ enquiries, quotes, booking });
  } catch (error) {
    console.error("Customer journey lookup error", error);
    return NextResponse.json({ error: "Unable to load your journey." }, { status: 500 });
  }
}

export async function POST() {
  return GET();
}
