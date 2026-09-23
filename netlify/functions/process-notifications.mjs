export default async () => {
  const baseUrl = process.env.URL || process.env.DEPLOY_PRIME_URL;
  const secret = process.env.CRON_SECRET;

  if (!baseUrl || !secret) {
    console.error("Scheduled notification worker is not configured.");
    return;
  }

  try {
    const response = await fetch(`${baseUrl}/api/internal/process-notifications`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${secret}`,
        "content-type": "application/json",
      },
    });

    const body = await response.text();

    if (!response.ok) {
      console.error("Notification worker failed", response.status, body);
      return;
    }

    console.log("Notification worker completed", body);
  } catch (error) {
    console.error("Notification worker request failed", error);
  }
};

export const config = {
  schedule: "*/5 * * * *",
};
