export type ReceivedEmailSummary = {
  id: string;
  to: string[];
  from: string;
  created_at: string;
  subject: string;
  message_id?: string | null;
  attachments?: Array<{
    id: string;
    filename: string;
    content_type: string;
    size?: number;
  }>;
};

export type ReceivedEmail = ReceivedEmailSummary & {
  html?: string | null;
  text?: string | null;
  cc?: string[] | null;
  bcc?: string[] | null;
  reply_to?: string[] | null;
  headers?: Record<string, string | string[]>;
};

function apiKey() {
  const value = process.env.RESEND_API_KEY;
  if (!value) throw new Error("RESEND_API_KEY_NOT_CONFIGURED");
  return value;
}

async function resendRequest<T>(path: string): Promise<T> {
  const response = await fetch(`https://api.resend.com${path}`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${apiKey()}`,
      Accept: "application/json",
    },
    cache: "no-store",
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      typeof data?.message === "string" ? data.message : "RESEND_API_REQUEST_FAILED",
    );
  }

  return data as T;
}

export async function listReceivedEmails(limit = 50) {
  const safeLimit = Math.min(Math.max(limit, 1), 100);
  return resendRequest<{
    object: "list";
    has_more: boolean;
    data: ReceivedEmailSummary[];
  }>(`/emails/receiving?limit=${safeLimit}`);
}

export async function getReceivedEmail(id: string) {
  if (!id || !/^[A-Za-z0-9_-]+$/.test(id)) {
    throw new Error("INVALID_EMAIL_ID");
  }

  return resendRequest<ReceivedEmail>(
    `/emails/receiving/${encodeURIComponent(id)}`,
  );
}
