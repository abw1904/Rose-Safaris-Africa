import { prisma } from "@/lib/prisma";

export async function enforceRateLimit(key: string, limit: number, windowSeconds: number) {
  const now = new Date();
  const expiresAt = new Date(now.getTime() + windowSeconds * 1000);

  const current = await prisma.rateLimit.findUnique({ where: { key } });
  if (!current || current.expiresAt <= now) {
    await prisma.rateLimit.upsert({
      where: { key },
      update: { count: 1, windowStartedAt: now, expiresAt },
      create: { key, count: 1, windowStartedAt: now, expiresAt },
    });
    return { allowed: true, retryAfter: 0 };
  }

  if (current.count >= limit) {
    return { allowed: false, retryAfter: Math.max(1, Math.ceil((current.expiresAt.getTime() - now.getTime()) / 1000)) };
  }

  await prisma.rateLimit.update({
    where: { key },
    data: { count: { increment: 1 } },
  });
  return { allowed: true, retryAfter: 0 };
}

export function requestIp(request: Request) {
  const forwarded = request.headers.get("x-forwarded-for");
  return forwarded?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "unknown";
}
