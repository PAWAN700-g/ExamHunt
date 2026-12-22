const crypto = require("crypto");
const redisClient = require("../config/redis");

const OTP_TTL_SECONDS = 300;
const OTP_MAX_FAILED_ATTEMPTS = 5;
const OTP_LOCKOUT_SECONDS = 900;

const OTP_NAMESPACES = Object.freeze({
  AUTH: "otp",
  PASSWORD_RESET: "pwreset",
});

// In-process fallback secret only for local dev/tests when JWT_SECRET/OTP_HMAC_SECRET is unset
const EPHEMERAL_DEV_HMAC_SECRET = crypto.randomBytes(32).toString("hex");

function normalizeEmail(email) {
  return String(email || "").trim().toLowerCase();
}

function resolveNamespace(namespace = OTP_NAMESPACES.AUTH) {
  const ns = String(namespace || OTP_NAMESPACES.AUTH).trim().toLowerCase();
  if (ns === OTP_NAMESPACES.AUTH || ns === OTP_NAMESPACES.PASSWORD_RESET) {
    return ns;
  }
  throw new Error(`Unsupported OTP namespace: ${ns}`);
}

function getOtpHmacKey() {
  const configured =
    (typeof process.env.OTP_HMAC_SECRET === "string" && process.env.OTP_HMAC_SECRET.trim()) ||
    (typeof process.env.JWT_SECRET === "string" && process.env.JWT_SECRET.trim()) ||
    "";

  if (!configured) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("OTP HMAC secret requires JWT_SECRET or OTP_HMAC_SECRET in production.");
    }
    return EPHEMERAL_DEV_HMAC_SECRET;
  }

  return configured;
}

function getChallengeKeys(normalizedEmail, namespace = OTP_NAMESPACES.AUTH) {
  const ns = resolveNamespace(namespace);
  const prefix = ns === OTP_NAMESPACES.AUTH ? "otp" : "pwreset";
  return {
    namespace: ns,
    otpKey: ns === OTP_NAMESPACES.AUTH ? `otp:${normalizedEmail}` : `pwreset_otp:${normalizedEmail}`,
    attemptsKey: `${prefix}_attempts:${normalizedEmail}`,
    lockoutKey: `${prefix}_lockout:${normalizedEmail}`,
  };
}

function hashOtp(otp, normalizedEmail = "", namespace = OTP_NAMESPACES.AUTH) {
  const ns = resolveNamespace(namespace);
  const domainInput =
    ns === OTP_NAMESPACES.PASSWORD_RESET
      ? `${ns}:${normalizeEmail(normalizedEmail)}:${String(otp).trim()}`
      : `${ns}:${String(otp).trim()}`;
  return crypto
    .createHmac("sha256", getOtpHmacKey())
    .update(domainInput, "utf8")
    .digest("hex");
}

function generateOtpCode() {
  return String(crypto.randomInt(100000, 1000000));
}

function safeEqualHex(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function timingSafeOtpMatch(
  storedHash,
  candidateOtp,
  email = "",
  namespace = OTP_NAMESPACES.AUTH
) {
  const submittedHash = hashOtp(candidateOtp, email, namespace);
  return safeEqualHex(storedHash, submittedHash);
}

async function issueOtpChallenge(email, options = {}) {
  const normalizedEmail = normalizeEmail(email);
  const { namespace = OTP_NAMESPACES.AUTH } = options;
  const keys = getChallengeKeys(normalizedEmail, namespace);

  const otp = generateOtpCode();
  const hashed = hashOtp(otp, normalizedEmail, keys.namespace);

  // Atomic check-lockout + set-OTP in Redis Lua so concurrent instances cannot bypass lockouts
  const issued = await redisClient.issueOtpChallengeAtomic(
    keys.lockoutKey,
    keys.otpKey,
    hashed,
    OTP_TTL_SECONDS
  );

  if (!issued) {
    return {
      locked: true,
      status: 429,
      error:
        "Too many incorrect verification attempts. Please wait 15 minutes before trying again.",
    };
  }

  return {
    locked: false,
    otp,
  };
}

async function revokeOtpChallengeOnly(email, options = {}) {
  const normalizedEmail = normalizeEmail(email);
  const { namespace = OTP_NAMESPACES.AUTH, expectedOtp = null } = options;
  const keys = getChallengeKeys(normalizedEmail, namespace);

  const expectedHash =
    expectedOtp !== null && expectedOtp !== undefined
      ? hashOtp(expectedOtp, normalizedEmail, keys.namespace)
      : "";

  return redisClient.revokeOtpChallengeAtomic(keys.otpKey, expectedHash);
}

async function verifyOtpChallenge(email, otpInput, options = {}) {
  const normalizedEmail = normalizeEmail(email);
  const submittedOtp = String(otpInput || "").trim();
  const { namespace = OTP_NAMESPACES.AUTH } = options;
  const keys = getChallengeKeys(normalizedEmail, namespace);

  const submittedHash = hashOtp(submittedOtp, normalizedEmail, keys.namespace);

  // Atomic check-lockout + verify + attempt tracking + consume in Redis Lua across all instances
  const outcome = await redisClient.verifyOtpChallengeAtomic(
    keys.lockoutKey,
    keys.otpKey,
    keys.attemptsKey,
    submittedHash,
    OTP_MAX_FAILED_ATTEMPTS,
    OTP_LOCKOUT_SECONDS
  );

  if (outcome.code === "OK") {
    return { ok: true, status: 200, locked: false };
  }

  if (outcome.code === "LOCKED") {
    return {
      ok: false,
      status: 429,
      locked: true,
      error:
        "Too many incorrect verification attempts. Please wait 15 minutes before requesting a new code.",
    };
  }

  if (outcome.code === "LOCKED_NOW") {
    return {
      ok: false,
      status: 429,
      locked: true,
      error:
        "Too many incorrect verification attempts. Verification has been locked for 15 minutes.",
    };
  }

  if (outcome.code === "MISSING") {
    return {
      ok: false,
      status: 400,
      locked: false,
      error: "Verification code expired or not found.",
    };
  }

  const remaining = Math.max(0, OTP_MAX_FAILED_ATTEMPTS - (outcome.attempts || 0));
  return {
    ok: false,
    status: 400,
    locked: false,
    error: `Invalid verification code. ${remaining} attempt${remaining === 1 ? "" : "s"} remaining.`,
  };
}

module.exports = {
  OTP_TTL_SECONDS,
  OTP_MAX_FAILED_ATTEMPTS,
  OTP_LOCKOUT_SECONDS,
  OTP_NAMESPACES,
  generateOtpCode,
  timingSafeOtpMatch,
  issueOtpChallenge,
  revokeOtpChallengeOnly,
  verifyOtpChallenge,
};
