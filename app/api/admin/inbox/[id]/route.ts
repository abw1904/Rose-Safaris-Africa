import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/require-admin";
import { getReceivedEmail } from "@/lib/resend-inbox";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { response } = await requireAdmin();
  if (response) return response;

  try {
    const { id } = await params;
    const email = await getReceivedEmail(id);
    return NextResponse.json(email);
  } catch (error) {
    console.error("Admin inbox detail error", error);
    return NextResponse.json(
      { error: "Unable to load that email." },
      { status: 502 },
    );
  }
}
