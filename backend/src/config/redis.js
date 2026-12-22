const crypto = require("crypto");
const Redis = require("ioredis");
require("dotenv").config();

const isProduction = process.env.NODE_ENV === "production";
const rawRedisUrl = process.env.REDIS_URL ? process.env.REDIS_URL.trim() : "";
const hasExplicitRedisUrl = rawRedisUrl.length > 0;
const redisUrl = hasExplicitRedisUrl ? rawRedisUrl : "redis://127.0.0.1:6379";
const forceRedisTls =
  String(process.env.REDIS_TLS || "").trim().toLowerCase() === "true";

function scrubRedisSensitive(text) {
  return String(text || "")
    .replace(/rediss?:\/\/[^\s"'`]+/gi, "[REDACTED_REDIS_URL]")
    .replace(/postgres(?:ql)?:\/\/[^\s"'`]+/gi, "[REDACTED_DB_URL]");
}

function inspectRedisUrlConfig(urlString = rawRedisUrl, env = process.env) {
  const raw = typeof urlString === "string" ? urlString : "";
  const trimmed = raw.trim();
  const present = trimmed.length > 0;
  const hasSurroundingQuotes =
    /^['"]/.test(trimmed) || /['"]$/.test(trimmed);
  const hasWhitespaceOrNewline = /\s/.test(trimmed);
  const hasCliPrefix =
    /^redis-cli\b/i.test(trimmed) || /^REDIS_URL=/i.test(trimmed);
  const explicitTls =
    String(env.REDIS_TLS || "").trim().toLowerCase() === "true";

  const info = {
    configured: present,
    valid: false,
    urlParseSuccess: false,
    scheme: "(invalid)",
    hostnamePresent: false,
    portValid: false,
    credentialsPresent: false,
    tlsEnabled: false,
    hasSurroundingQuotes,
    hasWhitespaceOrNewline,
    hasCliPrefix,
  };

  if (!present || hasSurroundingQuotes || hasWhitespaceOrNewline || hasCliPrefix) {
    info.tlsEnabled = explicitTls;
    return info;
  }

  try {
    const parsed = new URL(trimmed);
    const scheme = (parsed.protocol || "").toLowerCase();
    const host = (parsed.hostname || "").trim();
    const portNum = parsed.port ? Number(parsed.port) : 6379;
    info.urlParseSuccess = true;
    info.scheme = scheme || "(none)";
    info.hostnamePresent = host.length > 0;
    info.portValid = Number.isInteger(portNum) && portNum >= 1 && portNum <= 65535;
    info.credentialsPresent = Boolean(parsed.password && parsed.password.length > 0);
    info.tlsEnabled = scheme === "rediss:" || explicitTls;
    info.valid =
      (scheme === "rediss:" || scheme === "redis:") &&
      info.hostnamePresent &&
      info.portValid;
  } catch {
    info.tlsEnabled = explicitTls;
  }

  return info;
}

function classifyRedisError(err) {
  const firstInner =
    err && Array.isArray(err.errors) && err.errors.length > 0 ? err.errors[0] : null;
  const errorName = err?.name ? String(err.name) : "Error";
  const errorCode = err?.code
    ? String(err.code)
    : firstInner?.code
    ? String(firstInner.code)
    : null;
  const combinedRaw = [err?.message, firstInner?.message]
    .filter(Boolean)
    .map((m) => scrubRedisSensitive(m).split(/\r?\n/)[0])
    .join(" | ");
  const rawMsg = combinedRaw || "Redis connection error";
  const lower = `${errorCode || ""} ${rawMsg}`.toLowerCase();

  let failureClass = "REDIS_CONNECTION_ERROR";
  if (
    lower.includes("err_invalid_url") ||
    lower.includes("invalid url") ||
    lower.includes("invalid protocol")
  ) {
    failureClass = "MALFORMED_CONFIG";
  } else if (lower.includes("wrongpass") || lower.includes("noauth") || lower.includes("auth")) {
    failureClass = "AUTHENTICATION_FAILED";
  } else if (lower.includes("enotfound") || lower.includes("eai_again") || lower.includes("getaddrinfo")) {
    failureClass = "DNS_FAILURE";
  } else if (
    lower.includes("err_tls") ||
    lower.includes("certificate") ||
    lower.includes("self-signed") ||
    lower.includes("ssl") ||
    lower.includes("tls")
  ) {
    failureClass = "TLS_FAILURE";
  } else if (lower.includes("etimedout") || lower.includes("timeout")) {
    failureClass = "CONNECTION_TIMEOUT";
  } else if (lower.includes("econnrefused")) {
    failureClass = "CONNECTION_REFUSED";
  }

  return {
    failureClass,
    errorName,
    errorCode,
    safeMessage: rawMsg,
  };
}

function buildRedisClientOptions(urlString = redisUrl, env = process.env) {
  const trimmed = String(urlString || "").trim();
  const explicitTls =
    String(env.REDIS_TLS || "").trim().toLowerCase() === "true";
  const isTls = trimmed.startsWith("rediss://") || explicitTls;

  let servername;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname;
    if (host && !/^[\d.:]+$/.test(host)) {
      servername = host;
    }
  } catch {
    // Do not expose malformed URL details
  }

  return {
    isTls,
    options: {
      connectTimeout: 10000,
      commandTimeout: 5000,
      keepAlive: 30000,
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      ...(isTls
        ? {
            tls: {
              rejectUnauthorized: true,
              ...(servername ? { servername } : {}),
            },
          }
        : {}),
      retryStrategy(times) {
        if (!isProduction && !hasExplicitRedisUrl && times > 2) {
          // Local dev without Redis: stop retrying cleanly and stay on in-memory fallback
          return null;
        }
        // Production or explicit external Redis: bounded backoff so transient outages recover safely
        return Math.min(times * 500, 10000);
      },
    },
  };
}

const isTlsRedis = redisUrl.startsWith("rediss://") || forceRedisTls;

class RedisUnavailableError extends Error {
  constructor(message = "Redis service is unavailable.") {
    super(message);
    this.name = "RedisUnavailableError";
    this.status = 503;
  }
}

let client = null;
let isConnected = false;
let hasLoggedUnavailable = false;
let lastRedisError = null;
const store = {};

function pruneExpiredMockKeys() {
  const now = Date.now();
  for (const key of Object.keys(store)) {
    const entry = store[key];
    if (entry && entry.expires && entry.expires < now) {
      delete store[key];
    }
  }
}

const mockCleanupTimer = setInterval(pruneExpiredMockKeys, 60 * 1000);
if (typeof mockCleanupTimer.unref === "function") {
  mockCleanupTimer.unref();
}

const mockClient = {
  async set(key, value, mode, duration) {
    store[key] = {
      value,
      expires: mode === "EX" ? Date.now() + Number(duration) * 1000 : null,
    };
    return "OK";
  },
  async get(key) {
    const entry = store[key];
    if (!entry) return null;
    if (entry.expires && entry.expires < Date.now()) {
      delete store[key];
      return null;
    }
    return entry.value;
  },
  async hset(key, field, value) {
    if (!store[key]) store[key] = { value: {}, expires: null };
    store[key].value[field] = value;
    return 1;
  },
  async hgetall(key) {
    const entry = store[key];
    if (!entry) return {};
    if (entry.expires && entry.expires < Date.now()) {
      delete store[key];
      return {};
    }
    return entry.value;
  },
  async del(...keys) {
    let deleted = 0;
    keys.forEach((k) => {
      if (Object.prototype.hasOwnProperty.call(store, k)) {
        delete store[keyOr(k)];
        deleted++;
      }
    });
    return deleted;
  },
  async incrWithExpiry(key, ttlSeconds) {
    const existing = store[key];
    const now = Date.now();
    if (!existing || (existing.expires && existing.expires < now)) {
      const next = 1;
      store[key] = {
        value: String(next),
        expires: now + ttlSeconds * 1000,
      };
      return next;
    }
    const next = (parseInt(existing.value, 10) || 0) + 1;
    existing.value = String(next);
    if (!existing.expires) {
      existing.expires = now + ttlSeconds * 1000;
    }
    return next;
  },
  on() {},
  once() {},
};

function keyOr(k) {
  return k;
}

function initSharedRedisClient() {
  if (client) return client;

  if (isProduction && !hasExplicitRedisUrl) {
    lastRedisError = {
      failureClass: "MISSING_CONFIG",
      errorName: "ConfigurationError",
      errorCode: "MISSING_REDIS_URL",
      safeMessage: "REDIS_URL is not configured in production.",
    };
    console.warn(
      "⚠️ REDIS_URL is not configured in production; JWT revocation check will fail closed until Redis is configured."
    );
    return null;
  }

  if (hasExplicitRedisUrl) {
    const urlCheck = inspectRedisUrlConfig(rawRedisUrl, process.env);
    if (!urlCheck.valid) {
      lastRedisError = {
        failureClass: "MALFORMED_CONFIG",
        errorName: "ConfigurationError",
        errorCode: "INVALID_REDIS_URL",
        safeMessage: `REDIS_URL format invalid (scheme=${urlCheck.scheme}, hasQuotes=${urlCheck.hasSurroundingQuotes}, hasWhitespace=${urlCheck.hasWhitespaceOrNewline}, hasCliPrefix=${urlCheck.hasCliPrefix}).`,
      };
      console.warn(
        isProduction
          ? `⚠️ Invalid REDIS_URL in production (${lastRedisError.errorCode}): ${lastRedisError.safeMessage} JWT revocation enforcement will fail closed.`
          : `⚠️ Invalid REDIS_URL (${lastRedisError.errorCode}): ${lastRedisError.safeMessage} Using in-memory mock Redis database instead.`
      );
      return null;
    }
  }

  try {
    const { options } = buildRedisClientOptions(redisUrl, process.env);
    client = new Redis(redisUrl, options);

    client.on("ready", () => {
      isConnected = true;
      hasLoggedUnavailable = false;
      lastRedisError = null;
      console.log("⚡ Redis connection ready.");
    });

    client.on("close", () => {
      isConnected = false;
    });

    client.on("end", () => {
      isConnected = false;
    });

    client.on("error", (err) => {
      isConnected = false;
      lastRedisError = classifyRedisError(err);
      if (!hasLoggedUnavailable) {
        hasLoggedUnavailable = true;
        console.warn(
          isProduction
            ? `⚠️ Redis unavailable in production (${lastRedisError.failureClass}/${lastRedisError.errorCode || lastRedisError.errorName}): JWT revocation enforcement will fail closed.`
            : `⚠️ Local Redis server is not running (${lastRedisError.failureClass}). Using in-memory mock Redis database instead.`
        );
      }
    });
  } catch (err) {
    isConnected = false;
    lastRedisError = classifyRedisError(err);
    console.warn(
      isProduction
        ? `⚠️ Failed to initialize Redis client in production (${lastRedisError.failureClass}/${lastRedisError.errorCode || lastRedisError.errorName}); JWT revocation enforcement will fail closed.`
        : `⚠️ Failed to initialize Redis client (${lastRedisError.failureClass}). Using in-memory mock Redis database instead.`
    );
  }

  return client;
}

initSharedRedisClient();

function isLiveRedisConnected() {
  return isConnected && Boolean(client) && client.status === "ready";
}

function getRedisStatus() {
  if (isLiveRedisConnected()) {
    return "redis-connected";
  }
  return isProduction ? "redis-unavailable" : "in-memory-fallback";
}

function getRevokedTokenKey(token) {
  const tokenDigest = crypto.createHash("sha256").update(String(token), "utf8").digest("hex");
  return `revoked_token:${tokenDigest}`;
}

async function revokeToken(token, ttlSeconds) {
  const safeTtl = Math.floor(Number(ttlSeconds) || 0);
  if (!token || safeTtl <= 0) {
    return false;
  }

  const key = getRevokedTokenKey(token);

  if (isProduction) {
    if (!isLiveRedisConnected()) {
      throw new RedisUnavailableError("Session revocation requires Redis in production.");
    }
    try {
      await client.set(key, "1", "EX", safeTtl);
      return true;
    } catch {
      throw new RedisUnavailableError("Session revocation failed due to Redis unavailability.");
    }
  }

  if (isLiveRedisConnected()) {
    try {
      await client.set(key, "1", "EX", safeTtl);
      return true;
    } catch {
      // Development fallback
    }
  }
  await mockClient.set(key, "1", "EX", safeTtl);
  return true;
}

async function isTokenRevoked(token) {
  if (!token) return true;
  const key = getRevokedTokenKey(token);

  if (isProduction) {
    if (!isLiveRedisConnected()) {
      throw new RedisUnavailableError(
        "Authentication service unavailable: cannot verify token revocation status."
      );
    }
    try {
      const val = await client.get(key);
      return Boolean(val);
    } catch {
      throw new RedisUnavailableError(
        "Authentication service unavailable: token revocation check failed."
      );
    }
  }

  if (isLiveRedisConnected()) {
    try {
      const val = await client.get(key);
      return Boolean(val);
    } catch {
      // Development fallback
    }
  }
  const mockVal = await mockClient.get(key);
  return Boolean(mockVal);
}

const proxiedClient = {
  set(...args) {
    return isLiveRedisConnected() ? client.set(...args) : mockClient.set(...args);
  },
  get(...args) {
    return isLiveRedisConnected() ? client.get(...args) : mockClient.get(...args);
  },
  hset(...args) {
    return isLiveRedisConnected() ? client.hset(...args) : mockClient.hset(...args);
  },
  hgetall(...args) {
    return isLiveRedisConnected() ? client.hgetall(...args) : mockClient.hgetall(...args);
  },
  del(...args) {
    return isLiveRedisConnected() ? client.del(...args) : mockClient.del(...args);
  },
  on(event, handler) {
    if (client) client.on(event, handler);
  },
  once(event, handler) {
    if (client) client.once(event, handler);
  },
  isLiveRedisConnected,
  getRedisStatus,
  buildRedisClientOptions,
  inspectRedisUrlConfig,
  classifyRedisError,
  getRedisDiagnosticsSummary() {
    const urlCheck = inspectRedisUrlConfig(
      hasExplicitRedisUrl ? rawRedisUrl : "",
      process.env
    );
    return {
      configured: hasExplicitRedisUrl,
      formatValid: hasExplicitRedisUrl ? urlCheck.valid : false,
      scheme: hasExplicitRedisUrl ? urlCheck.scheme : "(not-configured)",
      tlsEnabled: hasExplicitRedisUrl ? urlCheck.tlsEnabled : forceRedisTls,
      hasSurroundingQuotes: urlCheck.hasSurroundingQuotes,
      hasWhitespaceOrNewline: urlCheck.hasWhitespaceOrNewline,
      hasCliPrefix: urlCheck.hasCliPrefix,
      status: getRedisStatus(),
      lastError: lastRedisError,
    };
  },
  getRevokedTokenKey,
  revokeToken,
  isTokenRevoked,
  RedisUnavailableError,
  getInternalClientStatus() {
    return {
      hasClientInstance: Boolean(client),
      clientStatus: client?.status || "uninitialized",
      isConnected: isLiveRedisConnected(),
      mode: getRedisStatus(),
    };
  },
  async incrementRateLimit(key, windowMs) {
    if (!isLiveRedisConnected()) {
      throw new RedisUnavailableError("Redis is not connected");
    }
    const results = await client.multi().incr(key).pttl(key).exec();
    if (!results || results.some(([err]) => err)) {
      const firstErr = results?.find(([err]) => err)?.[0];
      throw firstErr || new Error("Redis rate limit increment failed");
    }
    const totalHits = Number(results[0][1]);
    let ttlMs = Number(results[1][1]);
    if (totalHits === 1 || ttlMs < 0) {
      await client.pexpire(key, windowMs);
      ttlMs = windowMs;
    }
    return {
      totalHits,
      resetTime: new Date(Date.now() + Math.max(0, ttlMs)),
    };
  },
  async getRateLimit(key) {
    if (!isLiveRedisConnected()) {
      throw new RedisUnavailableError("Redis is not connected");
    }
    const results = await client.multi().get(key).pttl(key).exec();
    if (!results || results.some(([err]) => err)) {
      const firstErr = results?.find(([err]) => err)?.[0];
      throw firstErr || new Error("Redis rate limit get failed");
    }
    const rawVal = results[0][1];
    if (rawVal === null) return undefined;
    const ttlMs = Number(results[1][1]);
    return {
      totalHits: Number(rawVal) || 0,
      resetTime: ttlMs > 0 ? new Date(Date.now() + ttlMs) : undefined,
    };
  },
  async decrementRateLimit(key) {
    if (!isLiveRedisConnected()) return;
    await client.decr(key);
  },
  async resetRateLimit(key) {
    if (!isLiveRedisConnected()) return;
    await client.del(key);
  },
  async incrWithExpiry(key, ttlSeconds) {
    if (!isLiveRedisConnected()) {
      return mockClient.incrWithExpiry(key, ttlSeconds);
    }
    const results = await client.multi().incr(key).ttl(key).exec();
    if (!results || results.some(([err]) => err)) {
      const firstErr = results?.find(([err]) => err)?.[0];
      throw firstErr || new Error("Redis incrWithExpiry failed");
    }
    const count = Number(results[0][1]);
    const currentTtl = Number(results[1][1]);
    if (count === 1 || currentTtl < 0) {
      await client.expire(key, ttlSeconds);
    }
    return count;
  },
  async shutdownRedis() {
    clearInterval(mockCleanupTimer);
    isConnected = false;
    if (client) {
      try {
        await client.quit();
      } catch {
        client.disconnect();
      }
    }
  },
};

module.exports = proxiedClient;
