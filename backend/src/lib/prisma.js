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

function scrubSensitiveUrls(text) {
  return String(text || "")
    .replace(/postgres(?:ql)?:\/\/[^\s"'`]+/gi, "[REDACTED_DB_URL]")
    .replace(/rediss?:\/\/[^\s"'`]+/gi, "[REDACTED_REDIS_URL]");
}

function inspectDatabaseUrlConfig(connStr = process.env.DATABASE_URL) {
  const raw = typeof connStr === "string" ? connStr : "";
  const trimmed = raw.trim();
  const present = trimmed.length > 0;
  const hasSurroundingQuotes =
    /^['"]/.test(trimmed) || /['"]$/.test(trimmed);
  const hasWhitespaceOrNewline = /\s/.test(trimmed);
  const hasCliPrefix =
    /^psql\b/i.test(trimmed) || /^DATABASE_URL=/i.test(trimmed);

  const result = {
    present,
    valid: false,
    scheme: "(invalid)",
    hostnamePresent: false,
    pooledEndpoint: false,
    portValid: false,
    databasePresent: false,
    credentialsPresent: false,
    sslMode: "",
    hasSurroundingQuotes,
    hasWhitespaceOrNewline,
    hasCliPrefix,
  };

  if (!present || hasSurroundingQuotes || hasWhitespaceOrNewline || hasCliPrefix) {
    return result;
  }

  try {
    const parsedUrl = new URL(trimmed);
    const scheme = (parsedUrl.protocol || "").toLowerCase();
    const host = (parsedUrl.hostname || "").toLowerCase();
    const portNum = parsedUrl.port ? Number(parsedUrl.port) : 5432;
    const dbName = parsedUrl.pathname.replace(/^\/+/, "");
    const sslMode = (parsedUrl.searchParams.get("sslmode") || "").toLowerCase();

    result.scheme = scheme || "(none)";
    result.hostnamePresent = host.length > 0;
    result.pooledEndpoint = host.includes("-pooler.");
    result.portValid = Number.isInteger(portNum) && portNum >= 1 && portNum <= 65535;
    result.databasePresent = dbName.length > 0;
    result.credentialsPresent = Boolean(parsedUrl.username && parsedUrl.password);
    result.sslMode = sslMode;
    result.valid =
      (scheme === "postgresql:" || scheme === "postgres:") &&
      result.hostnamePresent &&
      result.portValid &&
      result.databasePresent;
  } catch {
    // Keep valid: false without exposing raw string
  }

  return result;
}

function classifyDatabaseError(error, urlConfig = inspectDatabaseUrlConfig()) {
  const queue = error && typeof error === "object" ? [error] : [];
  const seen = new Set();
  const chain = [];
  while (queue.length > 0 && chain.length < 16) {
    const cursor = queue.shift();
    if (!cursor || typeof cursor !== "object" || seen.has(cursor)) continue;
    seen.add(cursor);
    chain.push(cursor);
    const nextNodes = [
      cursor.cause,
      cursor.driverError,
      cursor.originalError,
      cursor.meta && cursor.meta.driverAdapterError && cursor.meta.driverAdapterError.cause,
      ...(Array.isArray(cursor.errors) ? cursor.errors : []),
    ];
    for (const next of nextNodes) {
      if (next && typeof next === "object" && !seen.has(next)) {
        queue.push(next);
      }
    }
  }

  const names = [];
  const codes = [];
  const messages = [];
  for (const node of chain) {
    if (node.name) names.push(String(node.name));
    if (node.code) codes.push(String(node.code));
    if (node.message) messages.push(scrubSensitiveUrls(node.message).split(/\r?\n/)[0]);
  }

  const joinedCodes = codes.join(" ").toUpperCase();
  const joinedMsgs = messages.join(" | ").toLowerCase();

  let failureClass = "DATABASE_CONNECTION_ERROR";
  if (!urlConfig.present || !urlConfig.valid) {
    failureClass = "MALFORMED_CONFIG";
  } else if (
    joinedCodes.includes("28P01") ||
    joinedCodes.includes("28000") ||
    joinedMsgs.includes("password authentication failed") ||
    joinedMsgs.includes("authentication failed") ||
    joinedMsgs.includes("sasl")
  ) {
    failureClass = "AUTHENTICATION_FAILED";
  } else if (
    joinedCodes.includes("ENOTFOUND") ||
    joinedCodes.includes("EAI_AGAIN") ||
    joinedCodes.includes("EAI_NONAME") ||
    joinedMsgs.includes("getaddrinfo")
  ) {
    failureClass = "DNS_FAILURE";
  } else if (
    joinedCodes.includes("ERR_TLS") ||
    joinedCodes.includes("UNABLE_TO_VERIFY") ||
    joinedCodes.includes("SELF_SIGNED") ||
    joinedCodes.includes("DEPTH_ZERO") ||
    joinedMsgs.includes("certificate") ||
    joinedMsgs.includes("ssl") ||
    joinedMsgs.includes("tls")
  ) {
    failureClass = "TLS_FAILURE";
  } else if (
    joinedCodes.includes("ETIMEDOUT") ||
    joinedCodes.includes("ECONNABORTED") ||
    joinedMsgs.includes("timeout") ||
    joinedMsgs.includes("connection terminated unexpectedly")
  ) {
    failureClass = "CONNECTION_TIMEOUT";
  } else if (joinedCodes.includes("ECONNREFUSED") || joinedMsgs.includes("econnrefused")) {
    failureClass = "CONNECTION_REFUSED";
  } else if (
    joinedCodes.includes("3D000") ||
    joinedCodes.includes("42P01") ||
    joinedCodes.includes("P1003") ||
    joinedCodes.includes("P2021")
  ) {
    failureClass = "DATABASE_OR_SCHEMA_ERROR";
  } else if (joinedCodes.includes("ERR_INVALID_URL") || joinedMsgs.includes("invalid url")) {
    failureClass = "MALFORMED_CONFIG";
  }

  return {
    failureClass,
    errorName: names[0] || "Error",
    errorCode: codes[0] || null,
    nestedCodes: Array.from(new Set(codes)),
    safeMessage: messages[0] || "Database connectivity check failed.",
  };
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
  const urlConfig = inspectDatabaseUrlConfig(connectionString);
  if (!urlConfig.valid) {
    return {
      healthy: false,
      diagnostics: {
        failureClass: "MALFORMED_CONFIG",
        errorName: "ConfigurationError",
        errorCode: "INVALID_DATABASE_URL",
        nestedCodes: ["INVALID_DATABASE_URL"],
        safeMessage: "DATABASE_URL failed format validation.",
      },
    };
  }
  try {
    // Probe raw pg.Pool first so auth (28P01), DNS (ENOTFOUND), TLS, and timeout codes are never masked by Prisma P2010
    await pool.query("SELECT 1");
    await prisma.$queryRaw`SELECT 1`;
    return { healthy: true };
  } catch (err) {
    return {
      healthy: false,
      diagnostics: classifyDatabaseError(err, urlConfig),
    };
  }
};

prisma.closeDatabaseConnections = async function closeDatabaseConnections() {
  await Promise.allSettled([prisma.$disconnect(), pool.end()]);
};

prisma.inspectDatabaseUrlConfig = inspectDatabaseUrlConfig;
prisma.classifyDatabaseError = classifyDatabaseError;

prisma.getDatabaseDiagnosticsSummary = function getDatabaseDiagnosticsSummary() {
  const urlConfig = inspectDatabaseUrlConfig(connectionString);
  return {
    formatValid: urlConfig.valid,
    scheme: urlConfig.scheme,
    pooledEndpoint: urlConfig.pooledEndpoint,
    sslEnabled: Boolean(poolConfig.ssl),
    sslMode: urlConfig.sslMode || (poolConfig.ssl ? "enabled" : "disabled"),
    hasSurroundingQuotes: urlConfig.hasSurroundingQuotes,
    hasWhitespaceOrNewline: urlConfig.hasWhitespaceOrNewline,
    hasCliPrefix: urlConfig.hasCliPrefix,
  };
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
