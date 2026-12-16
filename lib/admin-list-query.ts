import { Prisma } from "@prisma/client";

export type AdminRange = "7d" | "30d" | "90d" | "ytd" | "1y" | "all";
export type AdminSort = "newest" | "oldest" | "amount_desc" | "amount_asc" | "status" | "name";

export function adminListParams(url: URL) {
  const ranges = ["7d", "30d", "90d", "ytd", "1y", "all"];
  const sorts = ["newest", "oldest", "amount_desc", "amount_asc", "status", "name"];
  const range = ranges.includes(url.searchParams.get("range") || "") ? url.searchParams.get("range") as AdminRange : "7d";
  const sort = sorts.includes(url.searchParams.get("sort") || "") ? url.searchParams.get("sort") as AdminSort : "newest";
  const pageValue = Number(url.searchParams.get("page") || 1);
  const pageSizeValue = Number(url.searchParams.get("pageSize") || 25);
  const page = Number.isInteger(pageValue) ? Math.max(pageValue, 1) : 1;
  const pageSize = Number.isInteger(pageSizeValue) ? Math.min(Math.max(pageSizeValue, 10), 50) : 25;
  const now = new Date();
  let from: Date | undefined;
  if (range === "7d") from = new Date(now.getTime() - 7 * 86400000);
  if (range === "30d") from = new Date(now.getTime() - 30 * 86400000);
  if (range === "90d") from = new Date(now.getTime() - 90 * 86400000);
  if (range === "1y") from = new Date(now.getTime() - 365 * 86400000);
  if (range === "ytd") from = new Date(Date.UTC(now.getUTCFullYear(), 0, 1));
  return { range, sort, page, pageSize, skip: (page - 1) * pageSize, from, to: now };
}

export function dateWhere(from?: Date, to?: Date) {
  return from ? { gte: from, lte: to ?? new Date() } : undefined;
}
