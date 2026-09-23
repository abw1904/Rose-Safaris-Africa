import { spawn } from "node:child_process";

const RETRYABLE_ERROR = /\bP100[127]\b|advisory lock|timed out|connection reset|connection closed/i;

const NPX = process.platform === "win32" ? "npx.cmd" : "npx";

function positiveInt(value, fallback) {
  const parsed = Number.parseInt(value ?? "", 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

const warmupAttempts = positiveInt(process.env.DB_MIGRATE_WARMUP_ATTEMPTS, 6);
const migrateAttempts = positiveInt(process.env.DB_MIGRATE_MAX_ATTEMPTS, 4);
const connectTimeout = positiveInt(process.env.DB_MIGRATE_CONNECT_TIMEOUT, 30);

if (process.env.DB_MIGRATE_SKIP === "true") {
  console.log("DB_MIGRATE_SKIP=true — skipping Prisma migrations for this build.");
  process.exit(0);
}

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error("DATABASE_URL is required for Prisma migrations.");
  process.exit(1);
}

// Migrations must run against the direct (non-pooled) endpoint: connection
// poolers do not keep the session that holds Prisma's migration advisory lock.
function toDirectUrl(rawUrl) {
  const url = new URL(rawUrl);
  url.hostname = url.hostname.replace(/-pooler(?=\.)/, "");
  // Serverless Postgres (Neon) suspends when idle; the first connect includes a
  // cold start, so allow well over the default connect timeout.
  if (!url.searchParams.has("connect_timeout")) {
    url.searchParams.set("connect_timeout", String(connectTimeout));
  }
  return url.toString();
}

const configuredDirectUrl = process.env.DIRECT_URL?.trim();

try {
  process.env.DIRECT_URL = toDirectUrl(configuredDirectUrl || databaseUrl);
} catch {
  console.error("Could not derive a direct database URL: the configured URL is not valid.");
  process.exit(1);
}

function describeTarget() {
  try {
    const url = new URL(process.env.DIRECT_URL);
    return `${url.hostname}${url.pathname}`;
  } catch {
    return "the configured database";
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Quiet commands only print their output when they fail, so routine probes do
// not clutter the build log.
function run(args, { input, quiet = false } = {}) {
  return new Promise((resolve) => {
    const child = spawn(NPX, args, {
      env: process.env,
      stdio: [input === undefined ? "ignore" : "pipe", "pipe", "pipe"],
    });

    let output = "";
    for (const stream of [child.stdout, child.stderr]) {
      stream.setEncoding("utf8");
      stream.on("data", (chunk) => {
        output += chunk;
        if (!quiet) {
          process.stdout.write(chunk);
        }
      });
    }

    if (input !== undefined) {
      child.stdin.end(input);
    }

    child.on("error", (error) => resolve({ status: 1, output: error.message }));
    child.on("close", (status) => {
      if (quiet && status !== 0) {
        process.stdout.write(output);
      }
      resolve({ status: status ?? 1, output });
    });
  });
}

// Wake the database before `migrate deploy` runs: the schema engine only waits
// 10s for its advisory lock, which a cold serverless instance can exceed.
async function waitForDatabase() {
  for (let attempt = 1; attempt <= warmupAttempts; attempt += 1) {
    const result = await run(
      ["prisma", "db", "execute", "--url", process.env.DIRECT_URL, "--stdin"],
      { input: "SELECT 1;\n", quiet: true },
    );

    if (result.status === 0) {
      console.log(`Database ${describeTarget()} is awake and accepting connections.`);
      return true;
    }

    if (attempt < warmupAttempts) {
      const delay = Math.min(2000 * attempt, 10000);
      console.log(
        `Database not ready (attempt ${attempt}/${warmupAttempts}); retrying in ${delay / 1000}s.`,
      );
      await sleep(delay);
    }
  }

  console.warn("Database did not respond to the warm-up query; attempting migrations anyway.");
  return false;
}

// Prisma's schema engine serialises migrations with this session-level advisory
// lock. If a migration once ran through a connection pooler, the pooled backend
// can stay alive holding the lock long after the client disconnected, which
// blocks every later migration. Terminate such a holder, but only when it has
// been idle long enough that it cannot be a migration still in progress.
const DEFAULT_MIGRATION_LOCK_KEY = 72707369;

function lockKeyFrom(output) {
  const match = /pg_advisory_lock\((\d+)\)/.exec(output);
  const parsed = match ? Number(match[1]) : Number.NaN;
  return Number.isSafeInteger(parsed) ? parsed : DEFAULT_MIGRATION_LOCK_KEY;
}

async function clearStaleMigrationLock(lockKey) {
  const sql = `
DO $$
DECLARE holder record;
BEGIN
  FOR holder IN
    SELECT a.pid
    FROM pg_locks l
    JOIN pg_stat_activity a ON a.pid = l.pid
    WHERE l.locktype = 'advisory'
      AND l.classid = 0
      AND l.objid = ${lockKey}
      AND l.granted
      AND a.state = 'idle'
      AND a.state_change < now() - interval '2 minutes'
  LOOP
    RAISE NOTICE 'Terminating stale migration lock holder (pid %)', holder.pid;
    PERFORM pg_terminate_backend(holder.pid);
  END LOOP;
END $$;
`;

  console.log(`Checking for a stale migration lock (${lockKey}) left by an earlier run.`);
  const result = await run(
    ["prisma", "db", "execute", "--url", process.env.DIRECT_URL, "--stdin"],
    { input: sql, quiet: true },
  );

  if (result.status !== 0) {
    console.warn("Could not inspect or clear the migration lock; continuing.");
  }
}

async function deployMigrations() {
  for (let attempt = 1; attempt <= migrateAttempts; attempt += 1) {
    const result = await run(["prisma", "migrate", "deploy"]);
    if (result.status === 0) {
      return 0;
    }

    const retryable = RETRYABLE_ERROR.test(result.output);
    if (!retryable || attempt === migrateAttempts) {
      if (retryable) {
        console.error(
          `Migrations still failing after ${migrateAttempts} attempt${migrateAttempts === 1 ? "" : "s"} because the database was unreachable or the migration lock could not be acquired.`,
        );
      }
      return result.status;
    }

    if (/advisory lock/i.test(result.output)) {
      await clearStaleMigrationLock(lockKeyFrom(result.output));
    }

    const delay = Math.min(5000 * attempt, 20000);
    console.log(
      `Transient database error on migration attempt ${attempt}/${migrateAttempts}; retrying in ${delay / 1000}s.`,
    );
    await sleep(delay);
  }

  return 1;
}

await waitForDatabase();
process.exit(await deployMigrations());
