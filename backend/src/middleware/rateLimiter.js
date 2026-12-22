const { rateLimit, MemoryStore } = require("express-rate-limit");
const redisClient = require("../config/redis");

/**
 * Rate-limit store that uses live Redis when connected and falls back cleanly
 * to a per-process express-rate-limit MemoryStore when Redis is unavailable.
 *
 * NOTE: When Redis is unavailable, enforcement is per-process (in-memory only)
 * and NOT shared/distributed across multiple backend instances.
 */
class HybridRateLimitStore {
  constructor(prefix) {
    this.prefix = prefix;
    this.memoryFallback = new MemoryStore();
    this.windowMs = 15 * 60 * 1000;
    this.warnedFallback = false;
  }

  init(options) {
    this.windowMs = options.windowMs;
    this.memoryFallback.init(options);
  }

  _redisKey(key) {
    return `${this.prefix}${key}`;
  }

  _warnOnce(reason) {
    if (!this.warnedFallback) {
      this.warnedFallback = true;
      console.warn(
        `⚠️ Rate limiter [${this.prefix}] using per-process MemoryStore (${reason}); limits are NOT distributed across instances.`
      );
    }
  }

  async get(key) {
    if (redisClient.isLiveRedisConnected()) {
      try {
        return await redisClient.getRateLimit(this._redisKey(key));
      } catch (err) {
        this._warnOnce(`Redis get failed: ${err.message}`);
      }
    }
    return this.memoryFallback.get(key);
  }

  async increment(key) {
    if (redisClient.isLiveRedisConnected()) {
      try {
        return await redisClient.incrementRateLimit(this._redisKey(key), this.windowMs);
      } catch (err) {
        this._warnOnce(`Redis increment failed: ${err.message}`);
      }
    } else {
      this._warnOnce("Redis not connected");
    }
    return this.memoryFallback.increment(key);
  }

  async decrement(key) {
    if (redisClient.isLiveRedisConnected()) {
      try {
        await redisClient.decrementRateLimit(this._redisKey(key));
        return;
      } catch {
        // Fallback to local memory store
      }
    }
    return this.memoryFallback.decrement(key);
  }

  async resetKey(key) {
    if (redisClient.isLiveRedisConnected()) {
      try {
        await redisClient.resetRateLimit(this._redisKey(key));
      } catch {
        // Also clear local fallback
      }
    }
    return this.memoryFallback.resetKey(key);
  }

  shutdown() {
    if (typeof this.memoryFallback.shutdown === "function") {
      this.memoryFallback.shutdown();
    }
  }
}

const activeStores = [];

function createLimiter({ prefix, windowMs, limit, message, skip }) {
  const store = new HybridRateLimitStore(prefix);
  activeStores.push(store);

  return rateLimit({
    windowMs,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    store,
    passOnStoreError: false,
    skip: (req, res) => {
      if (req.method === "OPTIONS") return true;
      return typeof skip === "function" ? skip(req, res) : false;
    },
    handler: (req, res, _next, options) => {
      res.status(options.statusCode || 429).json({
        error: message,
        retryAfterSeconds: Math.ceil(options.windowMs / 1000),
      });
    },
  });
}

const STRICT_RATE_LIMITED_PATHS = new Set([
  "/api/auth/login",
  "/api/auth/register",
  "/api/auth/send-otp",
  "/api/auth/verify-otp",
  "/api/auth/forgot-password",
  "/api/auth/reset-password",
  "/api/contact",
]);

const RATE_LIMIT_CONFIG = {
  login: { windowMs: 15 * 60 * 1000, limit: 10 },
  register: { windowMs: 60 * 60 * 1000, limit: 5 },
  sendOtp: { windowMs: 15 * 60 * 1000, limit: 5 },
  verifyOtp: { windowMs: 15 * 60 * 1000, limit: 10 },
  forgotPassword: { windowMs: 15 * 60 * 1000, limit: 5 },
  resetPassword: { windowMs: 15 * 60 * 1000, limit: 10 },
  contact: { windowMs: 60 * 60 * 1000, limit: 5 },
  generalApi: { windowMs: 15 * 60 * 1000, limit: 300 },
};

const loginLimiter = createLimiter({
  prefix: "rl:login:",
  windowMs: RATE_LIMIT_CONFIG.login.windowMs,
  limit: RATE_LIMIT_CONFIG.login.limit,
  message: "Too many login attempts from this IP. Please try again after 15 minutes.",
});

const registerLimiter = createLimiter({
  prefix: "rl:register:",
  windowMs: RATE_LIMIT_CONFIG.register.windowMs,
  limit: RATE_LIMIT_CONFIG.register.limit,
  message: "Too many registration attempts from this IP. Please try again in an hour.",
});

const sendOtpLimiter = createLimiter({
  prefix: "rl:send-otp:",
  windowMs: RATE_LIMIT_CONFIG.sendOtp.windowMs,
  limit: RATE_LIMIT_CONFIG.sendOtp.limit,
  message: "Too many OTP requests. Please wait 15 minutes before requesting another code.",
});

const verifyOtpLimiter = createLimiter({
  prefix: "rl:verify-otp:",
  windowMs: RATE_LIMIT_CONFIG.verifyOtp.windowMs,
  limit: RATE_LIMIT_CONFIG.verifyOtp.limit,
  message: "Too many OTP verification attempts. Please wait 15 minutes before retrying.",
});

const forgotPasswordLimiter = createLimiter({
  prefix: "rl:forgot-password:",
  windowMs: RATE_LIMIT_CONFIG.forgotPassword.windowMs,
  limit: RATE_LIMIT_CONFIG.forgotPassword.limit,
  message: "Too many password reset requests. Please wait 15 minutes before trying again.",
});

const resetPasswordLimiter = createLimiter({
  prefix: "rl:reset-password:",
  windowMs: RATE_LIMIT_CONFIG.resetPassword.windowMs,
  limit: RATE_LIMIT_CONFIG.resetPassword.limit,
  message: "Too many password reset attempts. Please wait 15 minutes before retrying.",
});

const contactLimiter = createLimiter({
  prefix: "rl:contact:",
  windowMs: RATE_LIMIT_CONFIG.contact.windowMs,
  limit: RATE_LIMIT_CONFIG.contact.limit,
  message: "Too many support inquiries sent from this IP. Please try again later.",
});

const generalApiLimiter = createLimiter({
  prefix: "rl:api:",
  windowMs: RATE_LIMIT_CONFIG.generalApi.windowMs,
  limit: RATE_LIMIT_CONFIG.generalApi.limit,
  message: "Too many API requests. Please slow down and try again shortly.",
  skip: (req) => {
    const cleanPath = `${req.baseUrl || ""}${req.path || ""}`.replace(/\/+$/, "");
    return req.method === "POST" && STRICT_RATE_LIMITED_PATHS.has(cleanPath);
  },
});

function getRateLimiterMode() {
  return redisClient.isLiveRedisConnected()
    ? "redis-distributed"
    : "in-memory-fallback";
}

function shutdownRateLimiters() {
  for (const store of activeStores) {
    store.shutdown();
  }
}

module.exports = {
  HybridRateLimitStore,
  RATE_LIMIT_CONFIG,
  loginLimiter,
  registerLimiter,
  sendOtpLimiter,
  verifyOtpLimiter,
  forgotPasswordLimiter,
  resetPasswordLimiter,
  contactLimiter,
  generalApiLimiter,
  getRateLimiterMode,
  shutdownRateLimiters,
};
