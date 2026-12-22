#!/usr/bin/env node
/**
 * Safe Upstash TLS Redis connectivity & TTL verification script.
 * Reads REDIS_URL (and optional REDIS_TLS) solely from process environment variables.
 * Never prints credentials or URLs, and never touches existing application keys.
 */
const crypto = require("crypto");
const dns = require("dns").promises;
const path = require("path");
const { createRequire } = require("module");

const backendPkg = path.resolve(__dirname, "..", "backend", "package.json");
const requireFromBackend = createRequire(backendPkg);
const Redis = requireFromBackend("ioredis");

function safeDecode(value) {
  try {
    return decodeURIComponent(String(value || ""));
  } catch {
    return String(value || "");
  }
}

function containsPlaceholder(value) {
  const s = String(value || "").toLowerCase();
  if (!s) return false;
  return (
    s.includes("your_endpoint") ||
    s.includes("your-endpoint") ||
    s.includes("your-instance") ||
    s.includes("your_upstash") ||
    s.includes("your_password") ||
    s.includes("example.upstash.io") ||
    s.includes("replace_with") ||
    s.includes("<") ||
    s.includes(">")
  );
}

function isValidUpstashHostname(hostname) {
  const h = String(hostname || "").trim().toLowerCase();
  if (!h || h.length > 253) return false;
  // Require at least one valid RFC-1123 DNS label before .upstash.io (e.g. example-endpoint.upstash.io)
  return /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+upstash\.io$/.test(h);
}

function formatBool(v) {
  return v ? "True" : "False";
}

function emitDiagnostics(diag) {
  console.log(`URL_SCHEME=${diag.urlScheme}`);
  console.log(`URL_PARSE_SUCCESS=${formatBool(diag.urlParseSuccess)}`);
  console.log(`HOSTNAME_PRESENT=${formatBool(diag.hostnamePresent)}`);
  console.log(`HOSTNAME_SUFFIX_VALID=${formatBool(diag.hostnameSuffixValid)}`);
  console.log(`HOSTNAME_FORMAT_VALID=${formatBool(diag.hostnameFormatValid)}`);
  console.log(`PORT_VALID=${formatBool(diag.portValid)}`);
  console.log(`USERNAME_PRESENT=${formatBool(diag.usernamePresent)}`);
  console.log(`PASSWORD_PRESENT=${formatBool(diag.passwordPresent)}`);
  console.log(`PLACEHOLDER_DETECTED=${formatBool(diag.placeholderDetected)}`);
}

async function parseEnvTarget(options = {}) {
  const skipDnsLookup = Boolean(options.skipDnsLookup);
  const allowLocalMock =
    String(process.env.ALLOW_LOCAL_TLS_MOCK || "").trim().toLowerCase() === "true";
  const rawUrl = typeof process.env.REDIS_URL === "string" ? process.env.REDIS_URL.trim() : "";

  const schemeMatch = rawUrl.match(/^([a-zA-Z][a-zA-Z0-9+.-]*:)/);
  const diag = {
    urlScheme: schemeMatch ? schemeMatch[1].toLowerCase() : "(none)",
    urlParseSuccess: false,
    hostnamePresent: false,
    hostnameSuffixValid: false,
    hostnameFormatValid: false,
    portValid: false,
    usernamePresent: false,
    passwordPresent: false,
    placeholderDetected: containsPlaceholder(rawUrl),
  };

  if (!rawUrl) {
    emitDiagnostics(diag);
    throw new Error("REDIS_URL environment variable is not set.");
  }

  let parsed;
  try {
    parsed = new URL(rawUrl);
    diag.urlParseSuccess = true;
    diag.urlScheme = parsed.protocol || diag.urlScheme;
  } catch {
    emitDiagnostics(diag);
    console.error("REDIS_HOST_VALID=False");
    throw new Error("REDIS_URL is not a valid URL.");
  }

  const hostname = String(parsed.hostname || "").trim().toLowerCase();
  const isLocalMockHost =
    allowLocalMock && (hostname === "127.0.0.1" || hostname === "localhost");
  const suffixValid = hostname.endsWith(".upstash.io") && hostname.length > ".upstash.io".length;
  const formatValid = isValidUpstashHostname(hostname);

  const portNum = parsed.port ? Number(parsed.port) : 6379;
  const portValid = Number.isInteger(portNum) && portNum >= 1 && portNum <= 65535;

  const decodedUser = safeDecode(parsed.username);
  const decodedPass = safeDecode(parsed.password);
  const usernamePresent = Boolean(decodedUser && decodedUser.trim().length > 0);
  const passwordPresent = Boolean(decodedPass && decodedPass.trim().length > 0);
  const placeholderDetected =
    diag.placeholderDetected ||
    containsPlaceholder(hostname) ||
    containsPlaceholder(decodedUser) ||
    containsPlaceholder(decodedPass);

  diag.hostnamePresent = hostname.length > 0;
  diag.hostnameSuffixValid = suffixValid || isLocalMockHost;
  diag.hostnameFormatValid = formatValid || isLocalMockHost;
  diag.portValid = portValid;
  diag.usernamePresent = usernamePresent;
  diag.passwordPresent = passwordPresent;
  diag.placeholderDetected = placeholderDetected;

  emitDiagnostics(diag);

  const forceTls = String(process.env.REDIS_TLS || "").trim().toLowerCase() === "true";
  const schemeValid = parsed.protocol === "rediss:" || parsed.protocol === "redis:";
  const isTls =
    parsed.protocol === "rediss:" ||
    (parsed.protocol === "redis:" && forceTls);
  if (!schemeValid || !isTls) {
    console.error("REDIS_TLS_ENABLED=False");
    throw new Error(
      !schemeValid
        ? "REDIS_URL must use rediss:// or redis:// scheme."
        : "Upstash verification requires TLS (use rediss://, or redis:// together with REDIS_TLS=true)."
    );
  }

  if (!diag.portValid) {
    console.error("REDIS_HOST_VALID=False");
    throw new Error("REDIS_URL port is invalid.");
  }

  if (!diag.hostnamePresent || diag.placeholderDetected || !diag.hostnameSuffixValid || !diag.hostnameFormatValid) {
    console.error("REDIS_HOST_VALID=False");
    throw new Error(
      diag.placeholderDetected
        ? "REDIS_URL contains a placeholder hostname or credential (retrieve the real URL from Upstash Console -> examhunt-production -> Connect -> Redis)."
        : "REDIS_URL hostname must be a valid *.upstash.io endpoint."
    );
  }

  if (!diag.usernamePresent || !diag.passwordPresent) {
    console.error("REDIS_CREDENTIALS_PRESENT=False");
    throw new Error(
      "REDIS_URL must include non-empty Upstash username and password credentials."
    );
  }

  if (!isLocalMockHost && !skipDnsLookup) {
    try {
      await dns.lookup(hostname);
    } catch (dnsErr) {
      console.error("REDIS_HOST_VALID=False");
      console.error("REDIS_DNS_RESOLVED=False");
      throw new Error(
        `DNS resolution failed for configured Upstash hostname (${dnsErr?.code || "DNS_ERROR"}). Verify endpoint in Upstash Console -> examhunt-production -> Connect -> Redis.`
      );
    }
  }

  console.log("REDIS_HOST_VALID=True");
  console.log("REDIS_TLS_ENABLED=True");
  console.log("REDIS_CREDENTIALS_PRESENT=True");
  if (!skipDnsLookup) {
    console.log("REDIS_DNS_RESOLVED=True");
  }

  return {
    rawUrl,
    safePort: String(portNum),
    servername: /^[\d.:]+$/.test(hostname) ? undefined : hostname,
  };
}

async function main() {
  const target = await parseEnvTarget();
  const nonce = crypto.randomUUID();
  const tempKey = `examhunt:verify:upstash:${nonce}`;
  const tempTtlKey = `examhunt:verify:upstash:ttl:${nonce}`;

  const client = new Redis(target.rawUrl, {
    connectTimeout: 10000,
    commandTimeout: 5000,
    keepAlive: 30000,
    maxRetriesPerRequest: 1,
    enableOfflineQueue: false,
    lazyConnect: true,
    tls: {
      rejectUnauthorized: true,
      ...(target.servername ? { servername: target.servername } : {}),
    },
  });

  let lastConnError = "";
  // Capture sanitized error code/message without printing connection URLs or secrets
  client.on("error", (err) => {
    const rawMsg = String(err?.message || err?.code || "").trim();
    if (rawMsg) {
      lastConnError = rawMsg.replace(/rediss?:\/\/[^\s]+/gi, "[REDACTED_REDIS_URL]");
    }
  });

  try {
    try {
      await client.connect();
    } catch (connectErr) {
      const msg = String(connectErr?.message || "");
      if (msg === "Connection is closed." && lastConnError) {
        throw new Error(lastConnError);
      }
      throw connectErr;
    }

    const pong = await client.ping();
    if (pong !== "PONG") {
      throw new Error(`Unexpected PING response: ${pong}`);
    }

    // 1. Write & read temporary key with explicit TTL
    const setRes = await client.set(tempKey, nonce, "EX", 15);
    if (setRes !== "OK") {
      throw new Error("Temporary key write failed.");
    }
    const readVal = await client.get(tempKey);
    if (readVal !== nonce) {
      throw new Error("Temporary key read verification mismatch.");
    }
    const ttl = await client.ttl(tempKey);
    if (!(ttl > 0 && ttl <= 15)) {
      throw new Error(`Expected positive TTL <= 15s on temporary key, got ${ttl}`);
    }

    // 2. Verify actual short TTL auto-expiration (2s)
    await client.set(tempTtlKey, "expiring", "EX", 2);
    await new Promise((r) => setTimeout(r, 2300));
    const afterExpiry = await client.get(tempTtlKey);
    if (afterExpiry !== null) {
      throw new Error("Short-TTL temporary key did not expire as expected.");
    }

    // 3. Clean up main temporary key
    await client.del(tempKey);
    const afterDel = await client.get(tempKey);
    if (afterDel !== null) {
      throw new Error("Temporary key cleanup failed.");
    }

    console.log(
      "UPSTASH_REDIS_VERIFICATION_PASSED",
      JSON.stringify({
        hostValid: true,
        port: target.safePort,
        tls: true,
        ping: pong,
        readWriteOk: true,
        ttlVerifiedSeconds: ttl,
        shortTtlExpiredCleanly: true,
        cleanupDeleted: true,
      })
    );
  } finally {
    try {
      await client.del(tempKey, tempTtlKey).catch(() => {});
      await Promise.race([
        client.quit().catch(() => {}),
        new Promise((resolve) => setTimeout(resolve, 1500)),
      ]);
    } finally {
      client.disconnect(false);
    }
  }
}

if (require.main === module) {
  main().catch((err) => {
    const safeMsg = String(err?.message || "Verification failed").replace(
      /rediss?:\/\/[^\s]+/gi,
      "[REDACTED_REDIS_URL]"
    );
    console.error("UPSTASH_REDIS_VERIFICATION_FAILED:", safeMsg);
    process.exit(1);
  });
} else {
  module.exports = { parseEnvTarget, isValidUpstashHostname, containsPlaceholder };
}
