import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { enforceRateLimit, requestIp } from "@/lib/rate-limit";
import { BOOKING_CURRENCY, convertBookingMinorToPaystackMinor, getPaystackPaymentCurrency } from "@/lib/currency";

export const runtime = "nodejs";

function makeReference() {
  return `RSA-PAY-${Date.now()}-${randomUUID().replace(/-/g, "").slice(0, 12).toUpperCase()}`;
}

export async function POST(request: Request) {
  const limit = await enforceRateLimit(`checkout:${requestIp(request)}`, 10, 60);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many payment attempts. Please try again shortly." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfter) } },
    );
  }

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

    const customer = await prisma.customer.findFirst({
      where: {
        OR: [
          { userId: session.user.id },
          { userId: null, email: session.user.email },
        ],
      },
      orderBy: { userId: "desc" },
    });
    if (!customer) return NextResponse.json({ error: "Customer profile not found." }, { status: 404 });

    const booking = await prisma.booking.findFirst({
      where: { id: bookingId, customerId: customer.id },
    });
    if (!booking) return NextResponse.json({ error: "Booking not found." }, { status: 404 });
    if (booking.status === "CANCELLED") return NextResponse.json({ error: "Cancelled bookings cannot be paid online." }, { status: 409 });
    if (booking.currency.toUpperCase() !== BOOKING_CURRENCY) {
      return NextResponse.json({ error: `This booking uses ${booking.currency}. Online booking payments are configured for ${BOOKING_CURRENCY}. Please contact Rose Safaris Africa before paying.` }, { status: 409 });
    }
    if (booking.balanceMinor <= 0) return NextResponse.json({ error: "This booking is already fully paid." }, { status: 409 });

    const reference = makeReference();
    let amountMinor = 0;
    let paystackAmountMinor = 0;
    let paystackCurrency: "KES" | "USD" = "KES";
    let fxRateBps = 10000;

    try {
      await prisma.$transaction(async (tx) => {
        const lockedBooking = await tx.booking.update({
          where: { id: booking.id },
          data: { updatedAt: new Date() },
        });

        if (lockedBooking.status === "CANCELLED" || lockedBooking.balanceMinor <= 0) {
          throw new Error("BOOKING_NOT_PAYABLE");
        }

        const paidAggregate = await tx.payment.aggregate({
          where: { bookingId: booking.id, status: "PAID" },
          _sum: { amountMinor: true },
        });
        const paidMinor = paidAggregate._sum.amountMinor ?? 0;
        const expectedAmount = paidMinor === 0 ? lockedBooking.depositMinor : lockedBooking.balanceMinor;

        amountMinor = Number.isInteger(requestedAmount) && requestedAmount > 0
          ? requestedAmount
          : expectedAmount;

        if (amountMinor !== expectedAmount || amountMinor > lockedBooking.balanceMinor) {
          throw new Error("PAYMENT_AMOUNT_MISMATCH");
        }

        paystackCurrency = getPaystackPaymentCurrency();
        const convertedPayment = convertBookingMinorToPaystackMinor(amountMinor, paystackCurrency);
        paystackAmountMinor = convertedPayment.amountMinor;
        fxRateBps = convertedPayment.fxRateBps;

        const pending = await tx.payment.findFirst({
          where: { bookingId: booking.id, provider: "PAYSTACK", status: "PENDING" },
          orderBy: { createdAt: "desc" },
        });

        if (pending) {
          const staleAfterMs = 15 * 60 * 1000;
          const isStale = Date.now() - pending.createdAt.getTime() >= staleAfterMs;

          if (isStale) {
            // A Paystack checkout can leave our local record PENDING when the
            // gateway/webhook response is lost. Release the checkout lock after
            // a safe window so the customer can start a new attempt. If the
            // original payment actually succeeded, its eventual charge.success
            // webhook can still reconcile this record because webhook settlement
            // is keyed by the transaction reference rather than requiring PENDING.
            await tx.payment.update({
              where: { id: pending.id },
              data: { status: "FAILED" },
            });
          } else {
            throw new Error("PAYMENT_IN_PROGRESS");
          }
        }

        await tx.payment.create({
          data: {
            bookingId: booking.id,
            amountMinor,
            currency: BOOKING_CURRENCY,
            providerAmountMinor: paystackAmountMinor,
            providerCurrency: paystackCurrency,
            fxRateBps,
            method: "CARD",
            provider: "PAYSTACK",
            status: "PENDING",
            transactionId: reference,
          },
        });
      }, { isolationLevel: "Serializable" });
    } catch (error) {
      const message = error instanceof Error ? error.message : "";

      if (message === "PAYMENT_IN_PROGRESS") {
        return NextResponse.json(
          { error: "A payment is already in progress for this booking. We will automatically reconcile its status shortly." },
          { status: 409 },
        );
      }

      if (message === "BOOKING_NOT_PAYABLE") {
        return NextResponse.json({ error: "This booking is no longer available for payment." }, { status: 409 });
      }

      if (message === "PAYMENT_AMOUNT_MISMATCH") {
        return NextResponse.json(
          { error: "Please pay the current amount due for this booking. The deposit or remaining balance must be paid in full." },
          { status: 400 },
        );
      }

      if (message === "PAYSTACK_PAYMENT_CURRENCY must be KES or USD." || message === "PAYSTACK_USD_KES_RATE must be a positive number.") {
        console.error("Paystack payment currency configuration error", { message });
        return NextResponse.json(
          { error: "Online payment configuration is incomplete. Please contact Rose Safaris Africa." },
          { status: 503 },
        );
      }

      throw error;
    }

    const callbackUrl = process.env.PAYSTACK_CALLBACK_URL || undefined;
    const payload = {
      amount: String(paystackAmountMinor),
      email: session.user.email,
      currency: paystackCurrency,
      reference,
      ...(callbackUrl ? { callback_url: callbackUrl } : {}),
      metadata: JSON.stringify({
        bookingId: booking.id,
        bookingReference: booking.reference,
        custom_fields: [
          { display_name: "Booking reference", variable_name: "booking_reference", value: booking.reference },
        ],
      }),
    };

    let response: Response | null = null;
    let rawResponse = "";
    let gatewayError: unknown = null;

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15000);
      try {
        response = await fetch("https://api.paystack.co/transaction/initialize", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${secret}`,
            "Content-Type": "application/json",
            Accept: "application/json",
            "User-Agent": "Rose-Safaris-Africa/1.0 (+https://rosesafarisafrica.com)",
          },
          body: JSON.stringify(payload),
          signal: controller.signal,
          cache: "no-store",
        });
        rawResponse = await response.text();
      } finally {
        clearTimeout(timeout);
      }
    } catch (error) {
      gatewayError = error;
    }

    if (gatewayError) {
      const timedOut = gatewayError instanceof Error && gatewayError.name === "AbortError";

      // A lost response does not prove that Paystack failed. Verify the unique
      // reference before changing our pending payment, preventing duplicate
      // payment attempts when the initialize request actually reached Paystack.
      let verifyResponse: Response | null = null;
      let verifyRaw = "";
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 10000);
        try {
          verifyResponse = await fetch(
            `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
            {
              method: "GET",
              headers: {
                Authorization: `Bearer ${secret}`,
                Accept: "application/json",
                "User-Agent": "Rose-Safaris-Africa/1.0 (+https://rosesafarisafrica.com)",
              },
              signal: controller.signal,
              cache: "no-store",
            },
          );
          verifyRaw = await verifyResponse.text();
        } finally {
          clearTimeout(timeout);
        }
      } catch (verifyError) {
        console.error("Paystack initialize and verification requests failed", {
          initializeType: timedOut ? "timeout" : "network",
          initializeError: gatewayError instanceof Error ? gatewayError.message : String(gatewayError),
          verifyError: verifyError instanceof Error ? verifyError.message : String(verifyError),
          reference,
          amountMinor,
          currency: BOOKING_CURRENCY,
        });
        return NextResponse.json(
          {
            error: timedOut
              ? "Paystack is taking too long to respond. Please try again shortly."
              : "The payment service could not be reached from the payment server. Please try again shortly.",
            reference,
          },
          { status: 502 },
        );
      }

      let verifyData: any = null;
      try {
        verifyData = verifyRaw ? JSON.parse(verifyRaw) : null;
      } catch {
        verifyData = null;
      }

      if (verifyResponse.ok && verifyData?.status && verifyData?.data) {
        const transactionStatus = String(verifyData.data.status || "").toLowerCase();
        console.error("Paystack initialize response was lost; verification found transaction", {
          transactionStatus,
          reference,
          amountMinor,
          currency: BOOKING_CURRENCY,
        });
        return NextResponse.json(
          {
            error: transactionStatus === "success"
              ? "Payment was received by Paystack. Please wait a moment while we reconcile it before trying again."
              : "A Paystack payment session already exists for this booking. Please check your payment status before trying again.",
            reference,
          },
          { status: 409 },
        );
      }

      // If Paystack confirms that this reference does not exist, it is safe
      // to release the local pending payment so the customer can retry.
      if (verifyResponse.status === 404 || String(verifyData?.message || "").toLowerCase().includes("reference not found")) {
        await prisma.payment.updateMany({
          where: { transactionId: reference, status: "PENDING" },
          data: { status: "FAILED" },
        });
      }

      console.error("Paystack initialize request failed", {
        type: timedOut ? "timeout" : "network",
        error: gatewayError instanceof Error ? gatewayError.message : String(gatewayError),
        verifyHttpStatus: verifyResponse.status,
        verifyResponsePreview: verifyRaw.slice(0, 500),
        reference,
        amountMinor,
        currency: BOOKING_CURRENCY,
      });
      return NextResponse.json(
        {
          error: timedOut
            ? "Paystack is taking too long to respond. Please try again shortly."
            : "The payment service could not be reached from the payment server. Please try again shortly.",
          reference,
        },
        { status: 502 },
      );
    }

    let data: any = null;
    try {
      data = rawResponse ? JSON.parse(rawResponse) : null;
    } catch {
      data = null;
    }

    if (!response || !response.ok || !data?.status || !data?.data?.authorization_url) {
      const failed = await prisma.payment.updateMany({
        where: { transactionId: reference, status: "PENDING" },
        data: { status: "FAILED" },
      });
      console.error("Paystack initialization failed", {
        httpStatus: response?.status ?? null,
        response: data,
        responsePreview: rawResponse.slice(0, 1000),
        reference,
        amountMinor,
        currency: BOOKING_CURRENCY,
      });
      if (failed.count === 0) {
        return NextResponse.json(
          { error: "Payment status changed while the gateway response was being processed. Please check your payment status before retrying.", reference },
          { status: 409 },
        );
      }
      return NextResponse.json({ error: "Unable to start payment." }, { status: 502 });
    }

    return NextResponse.json({ authorizationUrl: data.data.authorization_url, reference });
  } catch (error) {
    console.error("Checkout initialization error", error);
    return NextResponse.json({ error: "Unable to start payment." }, { status: 500 });
  }
}
