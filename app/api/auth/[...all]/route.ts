import { auth } from "@/lib/auth";
import { toNextJsHandler } from "better-auth/next-js";

const handler = toNextJsHandler(auth);

async function runHandler(
  request: Request,
  method: "GET" | "POST",
) {
  try {
    return await handler[method](request);
  } catch (error) {
    console.error("Better Auth request failed", {
      method,
      pathname: new URL(request.url).pathname,
      error: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
    });

    return new Response(
      JSON.stringify({ error: "AUTH_INTERNAL_ERROR" }),
      {
        status: 500,
        headers: { "content-type": "application/json" },
      },
    );
  }
}

export const GET = (request: Request) => runHandler(request, "GET");
export const POST = (request: Request) => runHandler(request, "POST");
