import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { settlePayment } from "@/lib/payment-settlement";
import { assessBookingPaymentIntegrity } from "@/lib/booking-payment-integrity";
import { queueNotification } from "@/lib/notifications";
import { enforceRateLimit, requestIp } from "@/lib/rate-limit";
import { serializableTransaction } from "@/lib/serializable-transaction";
import { CANCELLATION_POLICY_PATH, CURRENT_CANCELLATION_POLICY_VERSION, CURRENT_TERMS_VERSION, TERMS_PATH } from "@/lib/policies";

export async function GET(request: Request) {
  const requestedReference = new URL(request.url).searchParams.get("reference")?.trim().slice(0, 200);
  console.info("Customer Paystack verification requested", { reference: requestedReference ?? "missing" });
  const limit = await enforceRateLimit(`payment-status:${requestIp(request)}`, 30, 60);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many payment status requests. Please try again shortly." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfter) } },
    );
  }

  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user?.email) {
    return NextResponse.json({ error: "You must be signed in." }, { status: 401 });
  }

  const reference = new URL(request.url).searchParams.get("reference")?.trim().slice(0, 200);
  if (!reference) {
    return NextResponse.json({ error: "Payment reference is required." }, { status: 400 });
  }

  console.info("Customer Paystack verification started", { reference });

  try {
    let customer = await prisma.customer.findUnique({
      where: { userId: session.user.id },
      select: { id: true },
    });

    if (!customer) {
      customer = await prisma.customer.findFirst({
        where: {
          email: session.user.email.trim().toLowerCase(),
          userId: null,
        },
        select: { id: true },
      });
    }

    if (!customer) return NextResponse.json({ error: "Payment not found." }, { status: 404 });

    const payment = await prisma.payment.findFirst({
      where: {
        transactionId: reference,
        booking: { customerId: customer.id },
      },
      include: { booking: true },
    });

    if (!payment) return NextResponse.json({ error: "Payment not found." }, { status: 404 });

    if (["PENDING", "FAILED"].includes(payment.status) && payment.provider === "PAYSTACK") {
      const secret = process.env.PAYSTACK_SECRET_KEY;
      if (!secret) {
        console.error("Paystack verification unavailable: PAYSTACK_SECRET_KEY is not configured");
        return NextResponse.json({ error: "Payment verification is temporarily unavailable." }, { status: 503 });
      }
      const verifyResponse = await fetch("https://api.paystack.co/transaction/verify/" + encodeURIComponent(reference), {
          headers: { Authorization: `Bearer ${secret}` },
          cache: "no-store",
        });
        const verifyData = await verifyResponse.json();
        console.info("Customer Paystack verification response", { reference, httpStatus: verifyResponse.status, gatewayStatus: verifyData?.data?.status ?? "unknown" });

        if (verifyResponse.ok && verifyData?.status && verifyData?.data?.reference === reference) {
          const gateway = verifyData.data;
          const successful = gateway.status === "success";
          const expectedProviderAmount = payment.providerAmountMinor ?? payment.amountMinor;
          const expectedProviderCurrency = (payment.providerCurrency ?? payment.currency).toUpperCase();
          const gatewayAmountMinor = Number(gateway.amount);
          const gatewayCurrency = String(gateway.currency).toUpperCase();
          const amountMatches = gatewayAmountMinor === expectedProviderAmount;
          const currencyMatches = gatewayCurrency === expectedProviderCurrency;

          console.info("Customer Paystack verification validation", {
            reference,
            successful,
            gatewayAmountMinor,
            expectedProviderAmount,
            gatewayCurrency,
            expectedProviderCurrency,
            amountMatches,
            currencyMatches,
            ledgerAmountMinor: payment.amountMinor,
            ledgerCurrency: payment.currency,
            bookingId: payment.bookingId,
          });

          if (successful && amountMatches && currencyMatches) {
            console.info("Customer Paystack settlement starting", {
              reference,
              paymentId: payment.id,
              bookingId: payment.bookingId,
            });
            const settlement = await serializableTransaction(async (tx) => {
              const current = await tx.payment.findUnique({ where: { id: payment.id } });
              console.info("Customer Paystack settlement payment state", {
                reference,
                paymentId: payment.id,
                status: current?.status ?? "missing",
              });
              if (!current || !["PENDING", "FAILED"].includes(current.status)) return null;

              const booking = await tx.booking.findUnique({ where: { id: current.bookingId } });
              if (!booking) throw new Error("BOOKING_NOT_FOUND");
              if (current.currency.toUpperCase() !== booking.currency.toUpperCase()) {
                throw new Error("BOOKING_PAYMENT_CURRENCY_MISMATCH");
              }

              const paidPayments = await tx.payment.findMany({
                where: { bookingId: booking.id, status: "PAID", id: { not: current.id } },
                select: { amountMinor: true, currency: true },
              });
              console.info("Customer Paystack settlement booking state", {
                reference,
                bookingId: booking.id,
                bookingReference: booking.reference,
                totalMinor: booking.totalMinor,
                balanceMinor: booking.balanceMinor,
                currency: booking.currency,
                paidPaymentCount: paidPayments.length,
                paidPaymentAmounts: paidPayments.map((item) => item.amountMinor),
              });

              const integrity = assessBookingPaymentIntegrity({
                totalMinor: booking.totalMinor,
                depositMinor: booking.depositMinor,
                balanceMinor: booking.balanceMinor,
                bookingCurrency: booking.currency,
                paidPayments,
              });
              console.info("Customer Paystack settlement integrity result", {
                reference,
                ok: integrity.ok,
                result: integrity,
              });
              if (!integrity.ok) throw new Error(integrity.error);

              const result = settlePayment({
                bookingTotalMinor: booking.totalMinor,
                bookingDepositMinor: booking.depositMinor,
                bookingBalanceMinor: booking.balanceMinor,
                alreadyPaidMinor: integrity.paidMinor,
                incomingAmountMinor: current.amountMinor,
              });

              console.info("Customer Paystack settlement calculated", {
                reference,
                incomingAmountMinor: current.amountMinor,
                alreadyPaidMinor: integrity.paidMinor,
                nextPaidMinor: result.nextPaidMinor,
                remainingMinor: result.remainingMinor,
                fullyPaid: result.fullyPaid,
              });

              await tx.payment.update({
                where: { id: current.id },
                data: { status: "PAID", receivedAt: gateway.paid_at ? new Date(gateway.paid_at) : new Date() },
              });
              console.info("Customer Paystack payment marked paid", { reference, paymentId: current.id });

              await tx.booking.update({
                where: { id: current.bookingId },
                data: {
                  balanceMinor: result.remainingMinor,
                  status: result.fullyPaid ? "CONFIRMED" : booking.status,
                },
              });

              console.info("Customer Paystack booking updated", {
                reference,
                bookingId: current.bookingId,
                remainingMinor: result.remainingMinor,
                fullyPaid: result.fullyPaid,
              });

              return result;
            });

            console.info("Customer Paystack settlement completed", {
              reference,
              settlement,
            });

            if (settlement) {
              const baseUrl = process.env.BETTER_AUTH_URL || process.env.URL || "";
              const policyPayload = {
                termsUrl: `${baseUrl}${TERMS_PATH}`,
                cancellationUrl: `${baseUrl}${CANCELLATION_POLICY_PATH}`,
                policyVersion: `Terms ${CURRENT_TERMS_VERSION}; Cancellation ${CURRENT_CANCELLATION_POLICY_VERSION}`,
              };

              await queueNotification({
                type: "PAYMENT_RECEIVED",
                recipientEmail: session.user.email,
                recipientName: session.user.name,
                subject: "Payment received by Rose Safaris Africa",
                payload: {
                  bookingReference: payment.booking.reference,
                  remainingFormatted: `${payment.currency} ${(settlement.remainingMinor / 100).toFixed(2)}`,
                  portalUrl: `${baseUrl}/account`,
                  ...policyPayload,
                },
                dedupeKey: `PAYMENT_RECEIVED:${payment.id}`,
              }).catch((error) => console.error("Payment received notification queue error", error));

              if (settlement.fullyPaid) {
                await queueNotification({
                  type: "BOOKING_CONFIRMED",
                  recipientEmail: session.user.email,
                  recipientName: session.user.name,
                  subject: "Your Rose Safaris Africa booking is confirmed",
                  payload: {
                    bookingReference: payment.booking.reference,
                    portalUrl: `${baseUrl}/account`,
                    ...policyPayload,
                  },
                  dedupeKey: `BOOKING_CONFIRMED:${payment.booking.id}`,
                }).catch((error) => console.error("Booking confirmation notification queue error", error));
              }
            }
          } else {
            console.warn("Customer Paystack verification did not settle transaction", {
              reference,
              gatewayStatus: gateway.status,
              successful,
              amountMatches,
              currencyMatches,
              gatewayAmountMinor,
              expectedProviderAmount,
              gatewayCurrency,
              expectedProviderCurrency,
            });
          }
        } else if (["failed", "abandoned", "reversed"].includes(String(verifyData?.data?.status))) {
            const failed = await prisma.payment.updateMany({
              where: { id: payment.id, status: "PENDING" },
              data: { status: "FAILED" },
            });

            if (failed.count > 0 && payment.status !== "FAILED") {
              await queueNotification({ type: "PAYMENT_FAILED", recipientEmail: session.user.email, recipientName: session.user.name, subject: "Rose Safaris Africa payment update", payload: { bookingReference: payment.booking.reference }, dedupeKey: `PAYMENT_FAILED:${payment.id}` }).catch((error) => console.error("Payment failure notification queue error", error));
            }
          }
    }

    const current = await prisma.payment.findUnique({
      where: { id: payment.id },
      include: { booking: { select: { reference: true, balanceMinor: true, status: true } } },
    });

    return NextResponse.json({
      payment: {
        amountMinor: current?.amountMinor ?? payment.amountMinor,
        currency: current?.currency ?? payment.currency,
        status: current?.status ?? payment.status,
        receivedAt: current?.receivedAt ?? payment.receivedAt,
      },
      booking: current?.booking ?? {
        reference: payment.booking.reference,
        balanceMinor: payment.booking.balanceMinor,
        status: payment.booking.status,
      },
    });
  } catch (error) {
    console.error("Customer Paystack reconciliation error", {
      reference,
      error: error instanceof Error ? { name: error.name, message: error.message, stack: error.stack } : String(error),
    });
    const message = error instanceof Error ? error.message : "";
    if (
      message === "BOOKING_NOT_FOUND" ||
      message === "OVERPAYMENT" ||
      message === "BOOKING_PAYMENT_CURRENCY_MISMATCH" ||
      message === "BOOKING_PAID_EXCEEDS_TOTAL" ||
      message === "BOOKING_BALANCE_MISMATCH" ||
      message === "INVALID_BOOKING_TOTAL" ||
      message === "INVALID_BOOKING_DEPOSIT" ||
      message === "INVALID_BOOKING_BALANCE"
    ) {
      return NextResponse.json({ error: "Payment could not be reconciled safely." }, { status: 409 });
    }
    console.error("Customer payment status error", error);
    return NextResponse.json({ error: "Unable to load payment status." }, { status: 500 });
  }
}
