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
        delete store[k];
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

function getUserRevokedBeforeKey(userId) {
  return `user_revoked_before_ms:${String(userId)}`;
}

async function strictGet(key) {
  if (isProduction) {
    if (!isLiveRedisConnected()) {
      throw new RedisUnavailableError(
        "Redis service unavailable in production."
      );
    }
    try {
      return await client.get(key);
    } catch {
      throw new RedisUnavailableError("Redis read failed in production.");
    }
  }

  if (isLiveRedisConnected()) {
    try {
      return await client.get(key);
    } catch {
      // Development fallback
    }
  }
  return mockClient.get(key);
}

async function strictSet(key, value, ttlSeconds) {
  const safeTtl = Math.floor(Number(ttlSeconds) || 0);
  if (isProduction) {
    if (!isLiveRedisConnected()) {
      throw new RedisUnavailableError(
        "Redis service unavailable in production."
      );
    }
    try {
      return safeTtl > 0
        ? await client.set(key, value, "EX", safeTtl)
        : await client.set(key, value);
    } catch {
      throw new RedisUnavailableError("Redis write failed in production.");
    }
  }

  if (isLiveRedisConnected()) {
    try {
      return safeTtl > 0
        ? await client.set(key, value, "EX", safeTtl)
        : await client.set(key, value);
    } catch {
      // Development fallback
    }
  }
  return safeTtl > 0
    ? mockClient.set(key, value, "EX", safeTtl)
    : mockClient.set(key, value);
}

async function strictDel(...keys) {
  if (isProduction) {
    if (!isLiveRedisConnected()) {
      throw new RedisUnavailableError(
        "Redis service unavailable in production."
      );
    }
    try {
      return await client.del(...keys);
    } catch {
      throw new RedisUnavailableError("Redis delete failed in production.");
    }
  }

  if (isLiveRedisConnected()) {
    try {
      return await client.del(...keys);
    } catch {
      // Development fallback
    }
  }
  return mockClient.del(...keys);
}

async function strictIncrWithExpiry(key, ttlSeconds) {
  const safeTtl = Math.max(1, Math.floor(Number(ttlSeconds) || 1));
  if (isProduction) {
    if (!isLiveRedisConnected()) {
      throw new RedisUnavailableError(
        "Redis service unavailable in production."
      );
    }
    try {
      const results = await client.multi().incr(key).ttl(key).exec();
      if (!results || results.some(([err]) => err)) {
        throw new Error("Redis incrWithExpiry failed");
      }
      const count = Number(results[0][1]);
      const currentTtl = Number(results[1][1]);
      if (count === 1 || currentTtl < 0) {
        await client.expire(key, safeTtl);
      }
      return count;
    } catch (err) {
      if (err instanceof RedisUnavailableError) throw err;
      throw new RedisUnavailableError("Redis counter increment failed in production.");
    }
  }

  if (isLiveRedisConnected()) {
    try {
      const results = await client.multi().incr(key).ttl(key).exec();
      if (!results || results.some(([err]) => err)) {
        throw new Error("Redis incrWithExpiry failed");
      }
      const count = Number(results[0][1]);
      const currentTtl = Number(results[1][1]);
      if (count === 1 || currentTtl < 0) {
        await client.expire(key, safeTtl);
      }
      return count;
    } catch {
      // Development fallback
    }
  }
  return mockClient.incrWithExpiry(key, safeTtl);
}

function parseJwtExpiryToSeconds(raw = process.env.JWT_EXPIRES_IN || "7d") {
  const DEFAULT_SECONDS = 7 * 24 * 60 * 60;
  if (typeof raw === "number" && Number.isFinite(raw) && raw > 0) {
    return Math.ceil(raw);
  }
  const str = String(raw || "").trim();
  if (!str) return DEFAULT_SECONDS;
  if (/^\d+(\.\d+)?$/.test(str)) {
    const secs = Number(str);
    return Number.isFinite(secs) && secs > 0 ? Math.ceil(secs) : DEFAULT_SECONDS;
  }
  const match = str.match(
    /^(\d+(?:\.\d+)?)\s*(ms|milliseconds?|s|secs?|seconds?|m|mins?|minutes?|h|hrs?|hours?|d|days?|w|wks?|weeks?|y|yrs?|years?)$/i
  );
  if (!match) {
    return 30 * 24 * 60 * 60;
  }
  const val = Number(match[1]);
  const unit = match[2].toLowerCase();
  let multiplier = 1;
  if (unit === "ms" || unit.startsWith("millisecond")) multiplier = 0.001;
  else if (unit === "s" || unit.startsWith("sec")) multiplier = 1;
  else if (unit === "m" || unit.startsWith("min")) multiplier = 60;
  else if (unit === "h" || unit.startsWith("hr") || unit.startsWith("hour")) multiplier = 3600;
  else if (unit === "d" || unit.startsWith("day")) multiplier = 86400;
  else if (unit === "w" || unit.startsWith("wk") || unit.startsWith("week")) multiplier = 604800;
  else if (unit === "y" || unit.startsWith("yr") || unit.startsWith("year")) multiplier = 31557600;
  const computed = Math.ceil(val * multiplier);
  return Number.isFinite(computed) && computed > 0 ? computed : DEFAULT_SECONDS;
}

function getDefaultUserRevocationTtlSeconds() {
  const maxJwtSeconds = parseJwtExpiryToSeconds(process.env.JWT_EXPIRES_IN || "7d");
  return Math.min(2147483647, Math.max(8 * 24 * 60 * 60, maxJwtSeconds + 3600));
}

const LUA_ISSUE_OTP = `
if redis.call("GET", KEYS[1]) then
  return 0
end
redis.call("SET", KEYS[2], ARGV[1], "EX", tonumber(ARGV[2]))
return 1
`;

const LUA_REVOKE_OTP = `
if ARGV[1] ~= "" then
  local cur = redis.call("GET", KEYS[1])
  if not cur or cur ~= ARGV[1] then
    return 0
  end
end
return redis.call("DEL", KEYS[1])
`;

const LUA_VERIFY_OTP = `
if redis.call("GET", KEYS[1]) then
  return { "LOCKED", 0 }
end
local stored = redis.call("GET", KEYS[2])
local maxAttempts = tonumber(ARGV[2])
local lockoutSec = tonumber(ARGV[3])
if not stored or stored ~= ARGV[1] then
  local attempts = redis.call("INCR", KEYS[3])
  if attempts == 1 or redis.call("TTL", KEYS[3]) < 0 then
    redis.call("EXPIRE", KEYS[3], lockoutSec)
  end
  if attempts >= maxAttempts then
    redis.call("SET", KEYS[1], "1", "EX", lockoutSec)
    redis.call("DEL", KEYS[2], KEYS[3])
    return { "LOCKED_NOW", attempts }
  end
  if not stored then
    return { "MISSING", attempts }
  end
  return { "INVALID", attempts }
end
local deleted = redis.call("DEL", KEYS[2])
redis.call("DEL", KEYS[3])
if deleted == 1 then
  return { "OK", 0 }
end
return { "MISSING", 0 }
`;

function readMockEntrySync(key) {
  const entry = store[key];
  if (!entry) return null;
  if (entry.expires && entry.expires < Date.now()) {
    delete store[key];
    return null;
  }
  return entry.value;
}

function writeMockEntrySync(key, value, ttlSeconds) {
  store[key] = {
    value,
    expires: ttlSeconds > 0 ? Date.now() + Number(ttlSeconds) * 1000 : null,
  };
}

function incrMockEntrySync(key, ttlSeconds) {
  const now = Date.now();
  const existing = store[key];
  if (!existing || (existing.expires && existing.expires < now)) {
    writeMockEntrySync(key, "1", ttlSeconds);
    return 1;
  }
  const next = (parseInt(existing.value, 10) || 0) + 1;
  existing.value = String(next);
  if (!existing.expires) {
    existing.expires = now + Number(ttlSeconds) * 1000;
  }
  return next;
}

function timingSafeStringMatch(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

async function issueOtpChallengeAtomic(lockoutKey, otpKey, hashedOtp, ttlSeconds) {
  const safeTtl = Math.max(1, Math.floor(Number(ttlSeconds) || 300));
  if (isProduction) {
    if (!isLiveRedisConnected()) {
      throw new RedisUnavailableError("Redis service unavailable in production.");
    }
    try {
      const res = await client.eval(
        LUA_ISSUE_OTP,
        2,
        lockoutKey,
        otpKey,
        hashedOtp,
        String(safeTtl)
      );
      return Number(res) === 1;
    } catch (err) {
      if (err instanceof RedisUnavailableError) throw err;
      throw new RedisUnavailableError("Atomic OTP issue failed in production.");
    }
  }

  if (isLiveRedisConnected()) {
    try {
      const res = await client.eval(
        LUA_ISSUE_OTP,
        2,
        lockoutKey,
        otpKey,
        hashedOtp,
        String(safeTtl)
      );
      return Number(res) === 1;
    } catch {
      // Development fallback
    }
  }

  if (readMockEntrySync(lockoutKey)) {
    return false;
  }
  writeMockEntrySync(otpKey, hashedOtp, safeTtl);
  return true;
}

async function revokeOtpChallengeAtomic(otpKey, expectedHash = "") {
  const safeExpected = typeof expectedHash === "string" ? expectedHash : "";
  if (isProduction) {
    if (!isLiveRedisConnected()) {
      throw new RedisUnavailableError("Redis service unavailable in production.");
    }
    try {
      const res = await client.eval(LUA_REVOKE_OTP, 1, otpKey, safeExpected);
      return Number(res) === 1;
    } catch (err) {
      if (err instanceof RedisUnavailableError) throw err;
      throw new RedisUnavailableError("Atomic OTP revoke failed in production.");
    }
  }

  if (isLiveRedisConnected()) {
    try {
      const res = await client.eval(LUA_REVOKE_OTP, 1, otpKey, safeExpected);
      return Number(res) === 1;
    } catch {
      // Development fallback
    }
  }

  const cur = readMockEntrySync(otpKey);
  if (safeExpected && (!cur || !timingSafeStringMatch(cur, safeExpected))) {
    return false;
  }
  if (cur === null) return false;
  delete store[otpKey];
  return true;
}

async function verifyOtpChallengeAtomic(
  lockoutKey,
  otpKey,
  attemptsKey,
  submittedHash,
  maxAttempts,
  lockoutSeconds
) {
  const safeMax = Math.max(1, Math.floor(Number(maxAttempts) || 5));
  const safeLockout = Math.max(1, Math.floor(Number(lockoutSeconds) || 900));

  if (isProduction) {
    if (!isLiveRedisConnected()) {
      throw new RedisUnavailableError("Redis service unavailable in production.");
    }
    try {
      const res = await client.eval(
        LUA_VERIFY_OTP,
        3,
        lockoutKey,
        otpKey,
        attemptsKey,
        submittedHash,
        String(safeMax),
        String(safeLockout)
      );
      return {
        code: String(res?.[0] || "MISSING"),
        attempts: Number(res?.[1] || 0),
      };
    } catch (err) {
      if (err instanceof RedisUnavailableError) throw err;
      throw new RedisUnavailableError("Atomic OTP verification failed in production.");
    }
  }

  if (isLiveRedisConnected()) {
    try {
      const res = await client.eval(
        LUA_VERIFY_OTP,
        3,
        lockoutKey,
        otpKey,
        attemptsKey,
        submittedHash,
        String(safeMax),
        String(safeLockout)
      );
      return {
        code: String(res?.[0] || "MISSING"),
        attempts: Number(res?.[1] || 0),
      };
    } catch {
      // Development fallback
    }
  }

  // Synchronous single-turn evaluation with zero awaits guarantees atomicity in mockClient
  if (readMockEntrySync(lockoutKey)) {
    return { code: "LOCKED", attempts: 0 };
  }
  const stored = readMockEntrySync(otpKey);
  if (!stored || !timingSafeStringMatch(stored, submittedHash)) {
    const attempts = incrMockEntrySync(attemptsKey, safeLockout);
    if (attempts >= safeMax) {
      writeMockEntrySync(lockoutKey, "1", safeLockout);
      delete store[otpKey];
      delete store[attemptsKey];
      return { code: "LOCKED_NOW", attempts };
    }
    return { code: stored ? "INVALID" : "MISSING", attempts };
  }

  const existed = Object.prototype.hasOwnProperty.call(store, otpKey);
  delete store[otpKey];
  delete store[attemptsKey];
  return existed ? { code: "OK", attempts: 0 } : { code: "MISSING", attempts: 0 };
}

async function revokeAllUserTokensBefore(
  userId,
  cutoffMs = Date.now(),
  ttlSeconds = getDefaultUserRevocationTtlSeconds()
) {
  if (!userId) return false;
  const key = getUserRevokedBeforeKey(userId);
  await strictSet(key, String(cutoffMs), ttlSeconds);
  return true;
}

async function isUserTokenInvalidated(userId, tokenIssuedMs, tokenIatSeconds) {
  if (!userId) return true;
  const key = getUserRevokedBeforeKey(userId);
  const rawCutoff = await strictGet(key);
  if (!rawCutoff) return false;

  const cutoffMs = Number(rawCutoff);
  if (!Number.isFinite(cutoffMs)) return false;

  const issuedMs =
    typeof tokenIssuedMs === "number" && Number.isFinite(tokenIssuedMs)
      ? tokenIssuedMs
      : typeof tokenIatSeconds === "number" && Number.isFinite(tokenIatSeconds)
      ? tokenIatSeconds * 1000
      : 0;

  return issuedMs <= cutoffMs;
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
  getUserRevokedBeforeKey,
  parseJwtExpiryToSeconds,
  getDefaultUserRevocationTtlSeconds,
  revokeAllUserTokensBefore,
  isUserTokenInvalidated,
  issueOtpChallengeAtomic,
  revokeOtpChallengeAtomic,
  verifyOtpChallengeAtomic,
  strictGet,
  strictSet,
  strictDel,
  strictIncrWithExpiry,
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
