import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/require-admin";
import { scanFinanceExceptions } from "@/lib/finance-exceptions";

export async function GET() {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;

  try {
    await scanFinanceExceptions();
    const exceptions = await prisma.financeException.findMany({
      where: { status: { in: ["OPEN", "ACKNOWLEDGED"] } },
      orderBy: [{ severity: "asc" }, { lastDetectedAt: "desc" }],
    });
    return NextResponse.json({ exceptions });
  } catch (error) {
    console.error("Finance exception scan error", error);
    return NextResponse.json({ error: "Unable to scan finance exceptions." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;

  try {
    const body = await request.json();
    const id = typeof body?.id === "string" ? body.id : "";
    const action = typeof body?.action === "string" ? body.action : "";
    const resolutionNote = typeof body?.resolutionNote === "string" ? body.resolutionNote.trim() : "";

    if (!id || !["ACKNOWLEDGE", "RESOLVE"].includes(action)) {
      return NextResponse.json({ error: "Exception ID and a valid action are required." }, { status: 400 });
    }
    if (action === "RESOLVE" && resolutionNote.length < 10) {
      return NextResponse.json({ error: "A resolution note of at least 10 characters is required." }, { status: 400 });
    }

    const current = await prisma.financeException.findUnique({ where: { id } });
    if (!current) return NextResponse.json({ error: "Finance exception not found." }, { status: 404 });
    if (current.status === "RESOLVED") return NextResponse.json({ exception: current });

    const now = new Date();
    const exception = await prisma.$transaction(async (tx) => {
      const updated = await tx.financeException.update({
        where: { id },
        data: action === "ACKNOWLEDGE"
          ? { status: "ACKNOWLEDGED", acknowledgedAt: now, acknowledgedByUserId: auth.session?.user.id }
          : {
              status: "RESOLVED",
              resolvedAt: now,
              resolvedByUserId: auth.session?.user.id,
              resolutionNote,
            },
      });

      await tx.auditLog.create({
        data: {
          actorUserId: auth.session?.user.id,
          action: action === "ACKNOWLEDGE" ? "FINANCE_EXCEPTION_ACKNOWLEDGED" : "FINANCE_EXCEPTION_RESOLVED",
          entityType: "FinanceException",
          entityId: id,
          metadata: {
            code: current.code,
            entityType: current.entityType,
            entityId: current.entityId,
            resolutionNote: action === "RESOLVE" ? resolutionNote : undefined,
          },
        },
      });

      return updated;
    }, { isolationLevel: "Serializable" });

    return NextResponse.json({ exception });
  } catch (error) {
    console.error("Finance exception action error", error);
    return NextResponse.json({ error: "Unable to update finance exception." }, { status: 500 });
  }
}
