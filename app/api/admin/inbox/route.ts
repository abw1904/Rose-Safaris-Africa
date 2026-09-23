import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/require-admin";
import { listReceivedEmails } from "@/lib/resend-inbox";

export async function GET() {
  const { response } = await requireAdmin();
  if (response) return response;

  try {
    const result = await listReceivedEmails(50);
    return NextResponse.json(result);
  } catch (error) {
    console.error("Admin inbox list error", error);
    return NextResponse.json(
      { error: "Unable to load the Rose Safaris inbox." },
      { status: 502 },
    );
  }
}
