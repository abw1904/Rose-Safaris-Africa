import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/require-admin";
import { writeAuditLog } from "@/lib/audit";
import { BOOKING_CURRENCY } from "@/lib/currency";

export async function GET() {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;

  try {
    const quotes = await prisma.quote.findMany({
      include: { enquiry: { include: { customer: true } }, booking: true },
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json({ quotes });
  } catch (error) {
    console.error("Quote list error", error);
    return NextResponse.json({ error: "Unable to load quotes." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;

  try {
    const body = await request.json();
    const enquiryId = typeof body.enquiryId === "string" ? body.enquiryId : "";
    const totalMinor = Number(body.totalMinor);
    const supplierCostMinor = Number(body.supplierCostMinor ?? 0);
    const depositPercent = Number(body.depositPercent ?? 50);
    const currency = typeof body.currency === "string" ? body.currency.toUpperCase() : BOOKING_CURRENCY;

    if (currency !== BOOKING_CURRENCY) {
      return NextResponse.json({ error: `Quotes must be created in ${BOOKING_CURRENCY}.` }, { status: 400 });
    }
    if (!enquiryId || !Number.isInteger(totalMinor) || totalMinor <= 0) {
      return NextResponse.json({ error: "Enquiry and a positive total are required." }, { status: 400 });
    }
    if (!Number.isInteger(supplierCostMinor) || supplierCostMinor < 0 || !Number.isInteger(depositPercent) || depositPercent < 0 || depositPercent > 100) {
      return NextResponse.json({ error: "Supplier cost and deposit percentage are invalid." }, { status: 400 });
    }

    const expiresAt = body.expiresAt ? new Date(body.expiresAt) : undefined;
    if (expiresAt && Number.isNaN(expiresAt.getTime())) {
      return NextResponse.json({ error: "Quote expiry must be a valid date." }, { status: 400 });
    }

    const depositMinor = Math.round(totalMinor * depositPercent / 100);
    const balanceMinor = totalMinor - depositMinor;
    const grossMarginMinor = totalMinor - supplierCostMinor;

    let quote;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        quote = await prisma.$transaction(async (tx) => {
          const enquiry = await tx.journeyEnquiry.findUnique({ where: { id: enquiryId } });
          if (!enquiry) throw new Error("ENQUIRY_NOT_FOUND");

          const existing = await tx.quote.findFirst({
            where: { enquiryId },
            orderBy: { createdAt: "desc" },
          });

          if (existing) {
            if (existing.status === "ACCEPTED") throw new Error("QUOTE_ACCEPTED");
            if (existing.status === "DRAFT" || existing.status === "SENT") throw new Error("QUOTE_EXISTS");

            const reopened = await tx.quote.update({
              where: { id: existing.id },
              data: {
                currency,
                totalMinor,
                depositMinor,
                balanceMinor,
                depositPercent,
                supplierCostMinor,
                grossMarginMinor,
                status: "DRAFT",
                expiresAt,
                acceptedAt: null,
                acceptedByUserId: null,
                acceptedTermsVersion: null,
                acceptedCancellationPolicyVersion: null,
                acceptanceSource: null,
                notes: typeof body.notes === "string" ? body.notes.trim().slice(0, 5000) : null,
              },
            });
            await tx.journeyEnquiry.update({ where: { id: enquiryId }, data: { status: "QUOTED" } });
            return reopened;
          }

          const created = await tx.quote.create({
            data: {
              enquiryId,
              currency,
              totalMinor,
              depositMinor,
              balanceMinor,
              depositPercent,
              supplierCostMinor,
              grossMarginMinor,
              status: "DRAFT",
              expiresAt,
              notes: typeof body.notes === "string" ? body.notes.trim().slice(0, 5000) : undefined,
            },
          });
          await tx.journeyEnquiry.update({ where: { id: enquiryId }, data: { status: "QUOTED" } });
          return created;
        }, {
          isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
          maxWait: 5000,
          timeout: 10000,
        });
        break;
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034" && attempt < 2) continue;
        throw error;
      }
    }

    if (!quote) return NextResponse.json({ error: "Unable to create quote." }, { status: 500 });

    const auditAction = quote.status === "DRAFT" ? "QUOTE_CREATED" : "QUOTE_REOPENED";
    await writeAuditLog({
      actorUserId: auth.session?.user.id,
      action: auditAction,
      entityType: "Quote",
      entityId: quote.id,
      metadata: { enquiryId, totalMinor, currency },
    });

    return NextResponse.json({ quote }, { status: 200 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "ENQUIRY_NOT_FOUND") return NextResponse.json({ error: "Enquiry not found." }, { status: 404 });
    if (message === "QUOTE_EXISTS" || message === "QUOTE_ACCEPTED") {
      const enquiryId = (() => {
        try { return new URL(request.url).searchParams.get("enquiryId"); } catch { return null; }
      })();
      const existing = enquiryId ? await prisma.quote.findFirst({ where: { enquiryId }, orderBy: { createdAt: "desc" } }) : null;
      return NextResponse.json({
        error: message === "QUOTE_ACCEPTED"
          ? "This enquiry already has an accepted quote and cannot receive another quote."
          : "This enquiry already has a quote. Edit the existing quote instead of creating another.",
        code: message,
        quote: existing,
      }, { status: 409 });
    }
    console.error("Quote creation error", error);
    return NextResponse.json({ error: "Unable to create quote." }, { status: 500 });
  }
}
