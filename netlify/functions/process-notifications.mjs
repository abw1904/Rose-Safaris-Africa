export default async () => {
  const siteUrl = process.env.URL || process.env.BETTER_AUTH_URL;
  const cronSecret = process.env.CRON_SECRET;

  if (!siteUrl || !cronSecret) {
    console.error("Notification worker is missing URL or CRON_SECRET.");
    return;
  }

  const response = await fetch(new URL("/api/internal/process-notifications", siteUrl), {
    method: "GET",
    headers: {
      Authorization: `Bearer ${cronSecret}`,
    },
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Notification worker failed: ${response.status} ${body}`);
  }

  console.log("Notification worker completed:", await response.json());
}

export const config = {
  schedule: "*/5 * * * *",
};
