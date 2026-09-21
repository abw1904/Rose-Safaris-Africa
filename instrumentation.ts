import type { Instrumentation } from "next";

export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  const message = error instanceof Error ? error.message : String(error);
  const digest = typeof error === "object" && error !== null && "digest" in error
    ? String((error as { digest?: unknown }).digest ?? "")
    : undefined;

  console.error("[request-error]", {
    message,
    digest,
    path: request.path,
    method: request.method,
    routePath: context.routePath,
    routeType: context.routeType,
  });

  const endpoint = process.env.ERROR_MONITOR_WEBHOOK_URL;
  if (!endpoint) return;

  try {
    await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        service: "rose-safaris-africa",
        message,
        digest,
        path: request.path,
        method: request.method,
        routePath: context.routePath,
        routeType: context.routeType,
        timestamp: new Date().toISOString(),
      }),
    });
  } catch (monitoringError) {
    console.error("Error monitor delivery failed", monitoringError);
  }
};
