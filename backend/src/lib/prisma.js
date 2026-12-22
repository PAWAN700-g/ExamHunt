require("dotenv").config();

const { Pool } = require("pg");
const { PrismaClient } = require("@prisma/client");
const { PrismaPg } = require("@prisma/adapter-pg");

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL is not set in .env");
}

function parseBoundedInt(raw, fallback, min, max) {
  if (raw === undefined || String(raw).trim() === "") return fallback;
  const parsed = parseInt(String(raw).trim(), 10);
  if (Number.isNaN(parsed)) return fallback;
  return Math.max(min, Math.min(max, parsed));
}

function buildPoolConfig(connStr) {
  const isProduction = process.env.NODE_ENV === "production";
  const max = parseBoundedInt(process.env.DB_POOL_MAX, isProduction ? 15 : 10, 1, 50);
  const idleTimeoutMillis = parseBoundedInt(
    process.env.DB_POOL_IDLE_MS ?? process.env.DB_IDLE_TIMEOUT_MS,
    30000,
    1000,
    300000
  );
  const connectionTimeoutMillis = parseBoundedInt(
    process.env.DB_CONNECT_TIMEOUT_MS,
    10000,
    1000,
    60000
  );

  let isLocalHost = false;
  let sslMode = "";
  try {
    const parsedUrl = new URL(connStr);
    const host = (parsedUrl.hostname || "").toLowerCase();
    isLocalHost = host === "localhost" || host === "127.0.0.1" || host === "::1";
    sslMode = (parsedUrl.searchParams.get("sslmode") || "").toLowerCase();
  } catch {
    // Keep defaults cleanly without printing connection string
  }

  let ssl = undefined;
  const explicitSsl = (process.env.DB_SSL || "").trim().toLowerCase();
  if (explicitSsl === "false" || sslMode === "disable") {
    ssl = undefined;
  } else if (
    explicitSsl === "true" ||
    sslMode === "require" ||
    sslMode === "verify-full" ||
    (isProduction && !isLocalHost)
  ) {
    ssl = {
      rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== "false",
    };
  }

  return {
    connectionString: connStr,
    max,
    idleTimeoutMillis,
    connectionTimeoutMillis,
    allowExitOnIdle: !isProduction,
    ...(ssl ? { ssl } : {}),
  };
}

const poolConfig = buildPoolConfig(connectionString);

const pool =
  globalThis.__examhuntPgPool ||
  new Pool(poolConfig);

if (!globalThis.__examhuntPgPool) {
  pool.on("error", () => {
    console.error("❌ Unexpected PostgreSQL idle pool error.");
  });
  globalThis.__examhuntPgPool = pool;
}

const prisma =
  globalThis.__examhuntPrisma ||
  new PrismaClient({
    adapter: new PrismaPg(pool),
  });

if (!globalThis.__examhuntPrisma) {
  globalThis.__examhuntPrisma = prisma;
}

prisma.checkDatabaseHealth = async function checkDatabaseHealth() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return { healthy: true };
  } catch {
    return { healthy: false };
  }
};

prisma.closeDatabaseConnections = async function closeDatabaseConnections() {
  await Promise.allSettled([prisma.$disconnect(), pool.end()]);
};

prisma.getPoolConfigSummary = function getPoolConfigSummary() {
  return {
    max: poolConfig.max,
    idleTimeoutMillis: poolConfig.idleTimeoutMillis,
    connectionTimeoutMillis: poolConfig.connectionTimeoutMillis,
    sslEnabled: Boolean(poolConfig.ssl),
  };
};

module.exports = prisma;
