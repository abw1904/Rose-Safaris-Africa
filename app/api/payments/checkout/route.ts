import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

function makeReference() {
  return `RSA-PAY-${Date.now()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
}

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user?.email) {
    return NextResponse.json({ error: "You must be signed in to make a payment." }, { status: 401 });
  }

  const secret = process.env.PAYSTACK_SECRET_KEY;
  if (!secret) {
    return NextResponse.json({ error: "Online payments are not configured yet." }, { status: 503 });
  }

  try {
    const body = await request.json();
    const bookingId = typeof body.bookingId === "string" ? body.bookingId : "";
    const requestedAmount = Number(body.amountMinor);

    if (!bookingId) return NextResponse.json({ error: "Booking is required." }, { status: 400 });

    const customer = await prisma.customer.findUnique({ where: { email: session.user.email } });
    if (!customer) return NextResponse.json({ error: "Customer profile not found." }, { status: 404 });

    const booking = await prisma.booking.findFirst({
      where: { id: bookingId, customerId: customer.id },
    });
    if (!booking) return NextResponse.json({ error: "Booking not found." }, { status: 404 });
    if (booking.status === "CANCELLED") return NextResponse.json({ error: "Cancelled bookings cannot be paid online." }, { status: 409 });
    if (booking.balanceMinor <= 0) return NextResponse.json({ error: "This booking is already fully paid." }, { status: 409 });

    const amountMinor = Number.isInteger(requestedAmount) && requestedAmount > 0
      ? requestedAmount
      : booking.balanceMinor;

    if (amountMinor > booking.balanceMinor) {
      return NextResponse.json({ error: "Payment cannot exceed the outstanding balance." }, { status: 400 });
    }

    const reference = makeReference();

    const pending = await prisma.payment.findFirst({
      where: {
        bookingId: booking.id,
        provider: "PAYSTACK",
        status: "PENDING",
      },
    });
    if (pending) {
      return NextResponse.json(
        { error: "A payment is already in progress for this booking. Complete it or wait for it to expire before starting another." },
        { status: 409 },
      );
    }

    try {
      await prisma.payment.create({
        data: {
          bookingId: booking.id,
          amountMinor,
          currency: booking.currency,
          method: "CARD",
          provider: "PAYSTACK",
          status: "PENDING",
          transactionId: reference,
        },
      });
    } catch (error) {
      const code = typeof error === "object" && error !== null && "code" in error
        ? (error as { code?: string }).code
        : undefined;
      if (code === "P2002") {
        return NextResponse.json(
          { error: "A payment is already being started for this booking. Please wait and try again." },
          { status: 409 },
        );
      }
      throw error;
    }

    try {
      const callbackUrl = process.env.PAYSTACK_CALLBACK_URL || undefined;
      const response = await fetch("https://api.paystack.co/transaction/initialize", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${secret}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          amount: amountMinor,
          email: session.user.email,
          currency: booking.currency,
          reference,
          callback_url: callbackUrl,
          metadata: JSON.stringify({
            bookingId: booking.id,
            bookingReference: booking.reference,
            custom_fields: [
              { display_name: "Booking reference", variable_name: "booking_reference", value: booking.reference },
            ],
          }),
        }),
      });

      const data = await response.json();
      if (!response.ok || !data?.status || !data?.data?.authorization_url) {
        await prisma.payment.update({ where: { transactionId: reference }, data: { status: "FAILED" } });
        console.error("Paystack initialization failed", data);
        return NextResponse.json({ error: "Unable to start payment." }, { status: 502 });
      }

      return NextResponse.json({ authorizationUrl: data.data.authorization_url, reference });
    } catch (error) {
      await prisma.payment.update({ where: { transactionId: reference }, data: { status: "FAILED" } }).catch(() => undefined);
      throw error;
    }

  } catch (error) {
    console.error("Checkout initialization error", error);
    return NextResponse.json({ error: "Unable to start payment." }, { status: 500 });
  }
}
