const helmet = require("helmet");
const cors = require("cors");

const DEV_LAN_ORIGIN_REGEX =
  /^https?:\/\/(localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+)(:\d+)?$/;

function resolveTrustProxySetting(env = process.env) {
  const isProduction = env.NODE_ENV === "production";
  const raw = env.TRUST_PROXY_HOPS;

  if (raw === undefined || String(raw).trim() === "") {
    // Render & Railway sit behind 1 reverse proxy hop; local dev has none.
    return isProduction ? 1 : false;
  }

  const trimmed = String(raw).trim().toLowerCase();
  if (trimmed === "false" || trimmed === "0") {
    return false;
  }
  if (trimmed === "true") {
    throw new Error(
      "TRUST_PROXY_HOPS cannot be 'true'. Set an explicit numeric proxy hop count (e.g. 1 for Render/Railway)."
    );
  }

  const hops = Number(trimmed);
  if (!Number.isInteger(hops) || hops < 1 || hops > 5) {
    throw new Error(
      "TRUST_PROXY_HOPS must be 0/false or an integer between 1 and 5."
    );
  }
  return hops;
}

function parseAndValidateCorsOrigins(env = process.env) {
  const isProduction = env.NODE_ENV === "production";
  const rawCombined = [env.CORS_ORIGIN, env.FRONTEND_URL]
    .filter((v) => v !== undefined && String(v).trim() !== "")
    .join(",");

  if (!rawCombined) {
    // In production, never silently fall back to localhost.
    return isProduction ? [] : ["http://localhost:3000"];
  }

  const entries = rawCombined
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);

  const normalized = [];
  for (const entry of entries) {
    if (entry.includes("*")) {
      throw new Error(
        "CORS_ORIGIN cannot contain wildcard '*' when credentialed cross-origin requests are enabled."
      );
    }

    let parsed;
    try {
      parsed = new URL(entry);
    } catch {
      throw new Error(`Invalid CORS_ORIGIN entry: "${entry}". Expected a full origin URL.`);
    }

    if (isProduction && parsed.protocol !== "https:") {
      throw new Error(
        `Insecure CORS_ORIGIN "${entry}" rejected in production. Production origins must use HTTPS.`
      );
    }

    if (!isProduction && parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      throw new Error(`Unsupported CORS_ORIGIN protocol in "${entry}".`);
    }

    normalized.push(parsed.origin);
  }

  return Array.from(new Set(normalized));
}

function createCorsMiddleware({ allowedOrigins, isProduction }) {
  return cors({
    origin: (origin, callback) => {
      // Allow same-origin / server-to-server / native app requests with no Origin header
      if (!origin) return callback(null, true);

      if (allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      if (!isProduction && DEV_LAN_ORIGIN_REGEX.test(origin)) {
        return callback(null, true);
      }

      const err = new Error("Origin not allowed by CORS policy");
      err.status = 403;
      return callback(err);
    },
    credentials: true,
    methods: ["GET", "HEAD", "PUT", "PATCH", "POST", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
    optionsSuccessStatus: 204,
    maxAge: 86400,
  });
}

function createHelmetMiddleware({ isProduction }) {
  return helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'none'"],
        baseUri: ["'none'"],
        formAction: ["'none'"],
        frameAncestors: ["'none'"],
        objectSrc: ["'none'"],
        scriptSrc: ["'none'"],
      },
    },
    frameguard: { action: "deny" },
    referrerPolicy: { policy: "strict-origin-when-cross-origin" },
    crossOriginResourcePolicy: { policy: "cross-origin" },
    crossOriginEmbedderPolicy: false,
    hsts: isProduction
      ? {
          maxAge: 15552000,
          includeSubDomains: true,
        }
      : false,
  });
}

module.exports = {
  resolveTrustProxySetting,
  parseAndValidateCorsOrigins,
  createCorsMiddleware,
  createHelmetMiddleware,
};
