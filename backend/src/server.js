const express = require("express");
require("dotenv").config();

// Fail fast if critical secrets or DB URL are missing
if (!process.env.DATABASE_URL) {
  console.error("❌ Fatal: DATABASE_URL is not configured.");
  process.exit(1);
}
if (!process.env.JWT_SECRET) {
  console.error("❌ Fatal: JWT_SECRET is not configured.");
  process.exit(1);
}

const {
  resolveTrustProxySetting,
  parseAndValidateCorsOrigins,
  createCorsMiddleware,
  createHelmetMiddleware,
} = require("./config/security");
const {
  generalApiLimiter,
  getRateLimiterMode,
  shutdownRateLimiters,
} = require("./middleware/rateLimiter");
const redisClient = require("./config/redis");
const { getEmailDiagnostics, isEmailServiceConfigured } = require("./lib/emailService");

const isProduction = process.env.NODE_ENV === "production";
let trustProxySetting;
let allowedOrigins;
try {
  trustProxySetting = resolveTrustProxySetting(process.env);
  allowedOrigins = parseAndValidateCorsOrigins(process.env);
} catch (configError) {
  console.error(`❌ Fatal security configuration error: ${configError.message}`);
  process.exit(1);
}

const app = express();
const parsedPort = parseInt(process.env.PORT || "5000", 10);
const PORT = Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort <= 65535 ? parsedPort : 5000;

// Configure proxy trust explicitly for Render/Railway (never permissive 'true')
app.set("trust proxy", trustProxySetting);

// Configure HTTP security headers via Helmet (CSP, HSTS in prod, X-Frame-Options, etc.)
app.use(createHelmetMiddleware({ isProduction }));

// Strict CORS allowlist (HTTPS-only explicit origins in production; localhost/LAN in dev)
app.use(createCorsMiddleware({ allowedOrigins, isProduction }));

app.use(express.json({ limit: "1mb" }));

// General API rate limit (excludes strict endpoint-limited auth/contact POST routes & OPTIONS)
app.use("/api", generalApiLimiter);

// Mount API routes
const authRoutes = require("./routes/authRoutes");
const examRoutes = require("./routes/examRoutes");
const testRoutes = require("./routes/testRoutes");
const profileRoutes = require("./routes/profileRoutes");
const contactRoutes = require("./routes/contactRoutes");
const adminRoutes = require("./routes/adminRoutes");
const studentRoutes = require("./routes/studentRoutes");
const prisma = require("./lib/prisma");
const { ensureExamCatalog } = require("./config/examCatalogSeed");

function noStorePrivateHeaders(req, res, next) {
  res.setHeader(
    "Cache-Control",
    "private, no-store, no-cache, must-revalidate"
  );
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Vary", "Authorization");
  next();
}

function varyByAuthorizationHeader(req, res, next) {
  res.setHeader("Vary", "Authorization");
  if (req.headers.authorization) {
    res.setHeader(
      "Cache-Control",
      "private, no-store, no-cache, must-revalidate"
    );
    res.setHeader("Pragma", "no-cache");
  }
  next();
}

app.use("/api/auth", noStorePrivateHeaders, authRoutes);
app.use("/api/exams", varyByAuthorizationHeader, examRoutes);
app.use("/api/test", noStorePrivateHeaders, testRoutes);
app.use("/api/profile", noStorePrivateHeaders, profileRoutes);
app.use("/api/contact", noStorePrivateHeaders, contactRoutes);
app.use("/api/admin", noStorePrivateHeaders, adminRoutes);
app.use("/api/student", noStorePrivateHeaders, studentRoutes);

// Health check route (verifies PostgreSQL connectivity without exposing connection details)
app.get("/health", async (req, res) => {
  const dbHealth = await prisma.checkDatabaseHealth();
  const statusCode = dbHealth.healthy ? 200 : 503;
  return res.status(statusCode).json({
    service: "ExamHunt API",
    status: dbHealth.healthy ? "Server is running smoothly!" : "Database connectivity degraded.",
    environment: process.env.NODE_ENV || "development",
    databaseStatus: dbHealth.healthy ? "connected" : "unavailable",
    redisStatus: redisClient.getRedisStatus(),
    rateLimitStore: getRateLimiterMode(),
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: "API route not found." });
});

// Centralized error handler
app.use((err, req, res, next) => {
  console.error("Unhandled API Error:", err.message);
  const status = err.status || (err.message?.includes("CORS") ? 403 : 500);
  res.status(status).json({
    error:
      process.env.NODE_ENV === "production" && status === 500
        ? "Internal server error."
        : err.message || "Internal server error.",
  });
});

function sanitizeStartupError(err) {
  const code = err?.code ? ` (${err.code})` : "";
  const raw = String(err?.message || "Unknown startup error")
    .replace(/postgres(?:ql)?:\/\/[^\s]+/gi, "[REDACTED_DB_URL]")
    .replace(/rediss?:\/\/[^\s]+/gi, "[REDACTED_REDIS_URL]");
  return `${raw.split(/\r?\n/)[0]}${code}`;
}

let server = null;
let isShuttingDown = false;

async function cleanupResources() {
  shutdownRateLimiters();
  await Promise.allSettled([
    redisClient.shutdownRedis(),
    prisma.closeDatabaseConnections(),
  ]);
}

async function gracefulShutdown(signal) {
  if (isShuttingDown) return;
  isShuttingDown = true;
  console.log(`Received ${signal}; shutting down ExamHunt API gracefully...`);

  const forceTimer = setTimeout(() => {
    console.error("Forced exit after shutdown timeout.");
    process.exit(1);
  }, 10000);
  if (typeof forceTimer.unref === "function") forceTimer.unref();

  if (!server) {
    await cleanupResources();
    process.exit(0);
    return;
  }

  server.close(async () => {
    await cleanupResources();
    process.exit(0);
  });
  if (typeof server.closeIdleConnections === "function") {
    server.closeIdleConnections();
  }
}

process.on("SIGINT", () => gracefulShutdown("SIGINT"));
process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));

async function startServer() {
  try {
    const startupConfigSummary = {
      nodeVersion: process.version,
      environment: process.env.NODE_ENV || "development",
      envVarsPresent: {
        DATABASE_URL: Boolean(process.env.DATABASE_URL),
        DIRECT_URL: Boolean(process.env.DIRECT_URL || process.env.DATABASE_URL_UNPOOLED),
        JWT_SECRET: Boolean(process.env.JWT_SECRET),
        REDIS_URL: Boolean(process.env.REDIS_URL),
        REDIS_TLS: Boolean(process.env.REDIS_TLS),
        FRONTEND_URL: Boolean(process.env.FRONTEND_URL),
        CORS_ORIGIN: Boolean(process.env.CORS_ORIGIN),
        EMAIL_CONFIGURED: isEmailServiceConfigured(),
      },
      emailConfig: getEmailDiagnostics(),
      databaseConfig: prisma.getDatabaseDiagnosticsSummary(),
      redisConfig: redisClient.getRedisDiagnosticsSummary(),
    };
    console.log("ExamHunt startup configuration diagnostics:", JSON.stringify(startupConfigSummary));

    const dbHealth = await prisma.checkDatabaseHealth();
    if (!dbHealth.healthy) {
      const diag = dbHealth.diagnostics || {};
      console.error(
        `❌ Fatal: PostgreSQL connectivity check failed during startup (class=${diag.failureClass || "UNKNOWN"}, name=${diag.errorName || "Error"}, code=${diag.errorCode || "none"}, detail=${diag.safeMessage || "unavailable"}).`
      );
      await cleanupResources();
      process.exit(1);
      return;
    }

    await ensureExamCatalog(prisma);

    if (isShuttingDown) {
      await cleanupResources();
      return;
    }

    server = app.listen(PORT, "0.0.0.0", () => {
      console.log(
        `ExamHunt API running on port ${PORT} (trustProxy=${trustProxySetting}, rateLimitStore=${getRateLimiterMode()})`
      );
    });

    server.on("error", async (err) => {
      if (err.code === "EADDRINUSE") {
        console.error(`❌ Error: Port ${PORT} is already in use by another process.`);
      } else {
        console.error("❌ Server Error:", sanitizeStartupError(err));
      }
      await cleanupResources();
      process.exit(1);
    });
  } catch (err) {
    console.error(`❌ Fatal startup error: ${sanitizeStartupError(err)}`);
    await cleanupResources();
    process.exit(1);
  }
}

startServer();
