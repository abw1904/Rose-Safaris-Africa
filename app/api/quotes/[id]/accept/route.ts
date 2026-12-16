import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/require-admin";
import { writeAuditLog } from "@/lib/audit";
import { queueNotification } from "@/lib/notifications";

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;

  try {
    const { id } = await context.params;
    const result = await prisma.$transaction(async (tx) => {
      const quote = await tx.quote.findUnique({ where: { id } });
      if (!quote) throw new Error("QUOTE_NOT_FOUND");
      if (quote.status === "EXPIRED" || quote.status === "DECLINED") throw new Error("QUOTE_NOT_ACCEPTABLE");
      if (quote.expiresAt && quote.expiresAt.getTime() <= Date.now()) {
        await tx.quote.update({ where: { id }, data: { status: "EXPIRED" } });
        throw new Error("QUOTE_EXPIRED");
      }
      const accepted = await tx.quote.updateMany({
        where: { id, status: { in: ["DRAFT", "SENT"] } },
        data: { status: "ACCEPTED" },
      });
      if (accepted.count !== 1) {
        const current = await tx.quote.findUnique({ where: { id } });
        if (current?.status === "ACCEPTED") return current;
        throw new Error("QUOTE_STATE_CHANGED");
      }
      return tx.quote.findUniqueOrThrow({ where: { id } });
    });
    const enquiry = await prisma.journeyEnquiry.findUnique({ where: { id: result.enquiryId }, include: { customer: true } }).catch(() => null);
    if (enquiry) await queueNotification({ type: "QUOTE_ACCEPTED", recipientEmail: enquiry.customer.email, recipientName: enquiry.customer.name, subject: "Your Rose Safaris Africa quote was accepted", payload: { quoteId: result.id }, dedupeKey: `QUOTE_ACCEPTED:${result.id}` }).catch((error) => console.error("Quote acceptance notification queue error", error));
    await writeAuditLog({ actorUserId: auth.session?.user.id, action: "QUOTE_ACCEPTED", entityType: "Quote", entityId: result.id });
    return NextResponse.json({ quote: result });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const status = message === "QUOTE_NOT_FOUND" ? 404 : message === "QUOTE_EXPIRED" || message === "QUOTE_NOT_ACCEPTABLE" || message === "QUOTE_STATE_CHANGED" ? 409 : 500;
    return NextResponse.json({ error: message === "QUOTE_NOT_FOUND" ? "Quote not found." : message === "QUOTE_EXPIRED" ? "This quote has expired." : message === "QUOTE_NOT_ACCEPTABLE" ? "This quote cannot be accepted." : "Unable to accept quote." }, { status });
  }
}
