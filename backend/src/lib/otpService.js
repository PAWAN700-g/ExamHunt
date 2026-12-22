const crypto = require("crypto");
const redisClient = require("../config/redis");

const OTP_TTL_SECONDS = 300; // 5 minutes
const OTP_MAX_FAILED_ATTEMPTS = 5;
const OTP_LOCKOUT_SECONDS = 900; // 15 minutes

// Per-email promise mutex to serialize simultaneous requests in this process
const emailLocks = new Map();

function withEmailLock(email, fn) {
  const prev = emailLocks.get(email) || Promise.resolve();
  const next = prev.then(fn, fn);
  const cleanup = next.then(
    () => {
      if (emailLocks.get(email) === cleanup) {
        emailLocks.delete(email);
      }
    },
    () => {
      if (emailLocks.get(email) === cleanup) {
        emailLocks.delete(email);
      }
    }
  );
  emailLocks.set(email, cleanup);
  return next;
}

function getOtpKey(email) {
  return `otp:${email}`;
}

function getAttemptsKey(email) {
  return `otp_attempts:${email}`;
}

function getLockoutKey(email) {
  return `otp_lockout:${email}`;
}

function hashOtpToBuffer(otp) {
  return crypto.createHash("sha256").update(String(otp), "utf8").digest();
}

function generateOtpCode() {
  return String(crypto.randomInt(100000, 1000000));
}

function timingSafeOtpMatch(storedHexHash, candidateOtp) {
  if (
    typeof storedHexHash !== "string" ||
    !/^[0-9a-f]{64}$/i.test(storedHexHash) ||
    typeof candidateOtp !== "string" ||
    candidateOtp.length === 0
  ) {
    return false;
  }

  const storedBuf = Buffer.from(storedHexHash, "hex");
  const candidateBuf = hashOtpToBuffer(candidateOtp);

  if (storedBuf.length !== candidateBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(storedBuf, candidateBuf);
}

/**
 * Generates and stores a hashed 6-digit OTP unless the email is locked out
 * from repeated failed verification attempts. Never logs OTP values.
 */
async function issueOtpChallenge(email) {
  return withEmailLock(email, async () => {
    const locked = await redisClient.get(getLockoutKey(email));
    if (locked) {
      return {
        locked: true,
        error:
          "Too many failed verification attempts. Please wait 15 minutes before requesting a new code.",
      };
    }

    const otp = generateOtpCode();
    const otpHash = hashOtpToBuffer(otp).toString("hex");

    // Preserve existing otp_attempts so resending does not reset brute-force tracking
    await redisClient.set(getOtpKey(email), otpHash, "EX", OTP_TTL_SECONDS);

    return {
      locked: false,
      otp,
      ttlSeconds: OTP_TTL_SECONDS,
    };
  });
}

async function revokeOtpChallengeOnly(email) {
  await redisClient.del(getOtpKey(email));
}

/**
 * Atomically verifies a 6-digit OTP with constant-time comparison, max 5 failed
 * attempts, lockout, and single-use deletion guaranteed under concurrent requests.
 */
async function verifyOtpChallenge(email, candidateOtp) {
  return withEmailLock(email, async () => {
    const locked = await redisClient.get(getLockoutKey(email));
    if (locked) {
      return {
        ok: false,
        status: 429,
        locked: true,
        error:
          "Too many failed verification attempts. Please wait 15 minutes before trying again.",
      };
    }

    const storedHash = await redisClient.get(getOtpKey(email));
    if (!storedHash) {
      return {
        ok: false,
        status: 400,
        locked: false,
        error: "Invalid or expired verification code.",
      };
    }

    const normalizedCandidate = typeof candidateOtp === "string" ? candidateOtp.trim() : "";
    const isValidFormat = /^\d{6}$/.test(normalizedCandidate);
    const matched = isValidFormat && timingSafeOtpMatch(storedHash, normalizedCandidate);

    if (matched) {
      // Atomic single-use deletion: only one concurrent caller can observe deletedCount === 1
      const deletedCount = await redisClient.del(getOtpKey(email));
      if (deletedCount !== 1) {
        return {
          ok: false,
          status: 400,
          locked: false,
          error: "Invalid or expired verification code.",
        };
      }
      await redisClient.del(getAttemptsKey(email));
      return { ok: true, status: 200 };
    }

    const attempts = await redisClient.incrWithExpiry(
      getAttemptsKey(email),
      OTP_LOCKOUT_SECONDS
    );

    if (attempts >= OTP_MAX_FAILED_ATTEMPTS) {
      await redisClient.del(getOtpKey(email));
      await redisClient.set(getLockoutKey(email), "1", "EX", OTP_LOCKOUT_SECONDS);
      await redisClient.del(getAttemptsKey(email));
      return {
        ok: false,
        status: 429,
        locked: true,
        error:
          "Maximum verification attempts exceeded. This code has been invalidated; please wait 15 minutes.",
      };
    }

    return {
      ok: false,
      status: 400,
      locked: false,
      error: "Invalid or expired verification code.",
    };
  });
}

module.exports = {
  OTP_TTL_SECONDS,
  OTP_MAX_FAILED_ATTEMPTS,
  OTP_LOCKOUT_SECONDS,
  generateOtpCode,
  timingSafeOtpMatch,
  issueOtpChallenge,
  revokeOtpChallengeOnly,
  verifyOtpChallenge,
};
