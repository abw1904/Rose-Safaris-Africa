import { spawnSync } from "node:child_process";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error("DATABASE_URL is required for Prisma migrations.");
  process.exit(1);
}

if (!process.env.DIRECT_URL) {
  try {
    const directUrl = new URL(databaseUrl);
    directUrl.hostname = directUrl.hostname.replace(/-pooler(?=\.)/, "");
    process.env.DIRECT_URL = directUrl.toString();
  } catch {
    console.error("DIRECT_URL is not set and DATABASE_URL is not a valid URL.");
    process.exit(1);
  }
}

const result = spawnSync(
  process.platform === "win32" ? "npx.cmd" : "npx",
  ["prisma", "migrate", "deploy"],
  { stdio: "inherit", env: process.env },
);

if (result.error) {
  console.error("Failed to start Prisma migrate deploy:", result.error.message);
  process.exit(1);
}

process.exit(result.status ?? 1);
