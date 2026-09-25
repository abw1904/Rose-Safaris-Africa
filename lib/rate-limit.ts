import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export async function enforceRateLimit(key: string, limit: number, windowSeconds: number) {
  for (let attempt = 0; attempt < 6; attempt += 1) {
    try {
      return await prisma.$transaction(async (tx) => {
        const now = new Date();
        const expiresAt = new Date(now.getTime() + windowSeconds * 1000);
        const current = await tx.rateLimit.findUnique({ where: { key } });

        if (!current || current.expiresAt <= now) {
          await tx.rateLimit.upsert({
            where: { key },
            update: { count: 1, windowStartedAt: now, expiresAt },
            create: { key, count: 1, windowStartedAt: now, expiresAt },
          });
          return { allowed: true, retryAfter: 0 };
        }

        if (current.count >= limit) {
          return {
            allowed: false,
            retryAfter: Math.max(
              1,
              Math.ceil((current.expiresAt.getTime() - now.getTime()) / 1000),
            ),
          };
        }

        await tx.rateLimit.update({
          where: { key },
          data: { count: { increment: 1 } },
        });
        return { allowed: true, retryAfter: 0 };
      }, { isolationLevel: "Serializable" });
    } catch (error) {
      if (
        !(error instanceof Prisma.PrismaClientKnownRequestError) ||
        error.code !== "P2034" ||
        attempt === 5
      ) {
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, 25 * 2 ** attempt));
    }
  }

  throw new Error("RATE_LIMIT_TRANSACTION_FAILED");
}

export function requestIp(request: Request) {
  // Netlify supplies the client address in this header at the edge. Prefer it
  // over forwarding headers that an upstream client can potentially influence.
  const netlifyIp = request.headers.get("x-nf-client-connection-ip")?.trim();
  if (netlifyIp) return netlifyIp;

  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;

  const forwarded = request.headers.get("x-forwarded-for");
  return forwarded?.split(",")[0]?.trim() || "unknown";
}
