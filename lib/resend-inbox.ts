export type ReceivedEmailAttachment = {
  id: string;
  filename: string;
  content_type: string;
  size?: number;
  content_disposition?: string;
  content_id?: string;
  download_url?: string;
};

export type ReceivedEmailSummary = {
  id: string;
  to: string[];
  from: string;
  created_at: string;
  subject: string;
  message_id?: string | null;
  attachments?: ReceivedEmailAttachment[];
};

export type ReceivedEmail = ReceivedEmailSummary & {
  html?: string | null;
  text?: string | null;
  cc?: string[] | null;
  bcc?: string[] | null;
  reply_to?: string[] | null;
  headers?: Record<string, string | string[]>;
};

export type SentEmail = {
  id: string;
  to: string[];
  from: string;
  created_at: string;
  subject: string;
  message_id?: string | null;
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

function validateId(value: string, errorCode: string) {
  if (!value || !/^[A-Za-z0-9_-]+$/.test(value)) {
    throw new Error(errorCode);
  }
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
  validateId(id, "INVALID_EMAIL_ID");

  return resendRequest<ReceivedEmail>(
    `/emails/receiving/${encodeURIComponent(id)}`,
  );
}

export async function getSentEmail(id: string) {
  validateId(id, "INVALID_EMAIL_ID");

  return resendRequest<SentEmail>(
    `/emails/${encodeURIComponent(id)}`,
  );
}

export async function listReceivedAttachments(emailId: string) {
  validateId(emailId, "INVALID_EMAIL_ID");

  return resendRequest<{
    object: "list";
    data: ReceivedEmailAttachment[];
  }>(`/emails/receiving/${encodeURIComponent(emailId)}/attachments`);
}
