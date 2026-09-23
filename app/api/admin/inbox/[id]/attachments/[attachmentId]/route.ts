import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/require-admin";
import { listReceivedAttachments } from "@/lib/resend-inbox";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string; attachmentId: string }> },
) {
  const { response } = await requireAdmin();
  if (response) return response;

  try {
    const { id, attachmentId } = await params;
    if (!/^[A-Za-z0-9_-]+$/.test(attachmentId)) {
      return NextResponse.json({ error: "Invalid attachment." }, { status: 400 });
    }

    const result = await listReceivedAttachments(id);
    const attachment = result.data.find((item) => item.id === attachmentId);

    if (!attachment?.download_url) {
      return NextResponse.json({ error: "Attachment is unavailable." }, { status: 404 });
    }

    return NextResponse.redirect(attachment.download_url);
  } catch (error) {
    console.error("Admin inbox attachment error", error);
    return NextResponse.json({ error: "Unable to load that attachment." }, { status: 502 });
  }
}
