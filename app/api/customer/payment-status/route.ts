import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user?.email) {
    return NextResponse.json({ error: "You must be signed in." }, { status: 401 });
  }

  const reference = new URL(request.url).searchParams.get("reference")?.trim();
  if (!reference) {
    return NextResponse.json({ error: "Payment reference is required." }, { status: 400 });
  }

  try {
    const payment = await prisma.payment.findFirst({
      where: {
        transactionId: reference,
        booking: { customer: { email: session.user.email } },
      },
      select: {
        amountMinor: true,
        currency: true,
        status: true,
        receivedAt: true,
        booking: {
          select: {
            reference: true,
            balanceMinor: true,
            status: true,
          },
        },
      },
    });

    if (!payment) {
      return NextResponse.json({ error: "Payment not found." }, { status: 404 });
    }

    return NextResponse.json({
      payment: {
        amountMinor: payment.amountMinor,
        currency: payment.currency,
        status: payment.status,
        receivedAt: payment.receivedAt,
      },
      booking: payment.booking,
    });
  } catch (error) {
    console.error("Customer payment status error", error);
    return NextResponse.json({ error: "Unable to load payment status." }, { status: 500 });
  }
}
