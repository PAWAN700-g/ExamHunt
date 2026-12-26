const jwt = require("jsonwebtoken");
const prisma = require("../lib/prisma");
const redisClient = require("../config/redis");

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error("JWT_SECRET is not configured in environment variables.");
  }
  return secret;
}

/**
 * Verifies the Bearer JWT, checks revocation blacklist, and loads active user.
 */
async function protect(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res
        .status(401)
        .json({ error: "Access denied. No authentication token provided." });
    }

    const token = authHeader.split(" ")[1]?.trim();
    if (!token) {
      return res
        .status(401)
        .json({ error: "Access denied. Authentication token is empty." });
    }

    const decoded = jwt.verify(token, getJwtSecret(), { algorithms: ["HS256"] });
    if (!decoded || !decoded.userId) {
      return res.status(401).json({ error: "Invalid token payload." });
    }

    const revoked = await redisClient.isTokenRevoked(token);
    if (revoked) {
      return res
        .status(401)
        .json({ error: "Session has been logged out. Please sign in again." });
    }

    const invalidatedBeforeReset = await redisClient.isUserTokenInvalidated(
      decoded.userId,
      decoded.tokenIssuedMs,
      decoded.iat
    );
    if (invalidatedBeforeReset) {
      return res
        .status(401)
        .json({ error: "Session invalidated after password reset. Please sign in again." });
    }

    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      select: { id: true, email: true, role: true, isActive: true, tokenVersion: true },
    });

    if (!user) {
      return res
        .status(401)
        .json({ error: "Account not found. Please register or sign in again." });
    }

    if (!user.isActive) {
      return res
        .status(403)
        .json({ error: "This account has been deactivated." });
    }

    // Strict rollout: reject legacy tokens without tokenVersion and tokens from prior versions
    if (
      !Number.isInteger(decoded.tokenVersion) ||
      decoded.tokenVersion !== user.tokenVersion
    ) {
      return res
        .status(401)
        .json({ error: "Session invalidated or expired. Please sign in again." });
    }

    req.user = {
      userId: user.id,
      email: user.email,
      role: user.role,
    };
    req.userId = user.id;
    req.token = token;

    return next();
  } catch (error) {
    if (error && (error.name === "RedisUnavailableError" || error.status === 503)) {
      return res.status(503).json({
        error: "Authentication service temporarily unavailable. Please try again shortly.",
      });
    }
    if (error.name === "TokenExpiredError") {
      return res
        .status(401)
        .json({ error: "Session expired. Please sign in again." });
    }
    return res
      .status(401)
      .json({ error: "Invalid or expired authentication token." });
  }
}

function optionalProtect(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !String(authHeader).trim()) {
    req.user = null;
    req.userId = null;
    return next();
  }
  return protect(req, res, next);
}

function isAdminRole(role) {
  return role === "ADMIN" || role === "SUPER_ADMIN";
}

/**
 * Enforces role-based access control on protected routes.
 */
function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res
        .status(403)
        .json({ error: "Forbidden. Insufficient permissions." });
    }
    return next();
  };
}

/**
 * Enforces Super Administrator privileges strictly against the live PostgreSQL user record.
 */
async function requireSuperAdmin(req, res, next) {
  try {
    if (!req.user || !req.user.userId || req.user.role !== "SUPER_ADMIN") {
      return res
        .status(403)
        .json({ error: "Forbidden. Super Administrator privileges are required." });
    }

    const dbUser = await prisma.user.findUnique({
      where: { id: req.user.userId },
      select: { id: true, role: true, isActive: true },
    });

    if (!dbUser || !dbUser.isActive || dbUser.role !== "SUPER_ADMIN") {
      return res
        .status(403)
        .json({ error: "Forbidden. Super Administrator privileges are required." });
    }

    return next();
  } catch (error) {
    console.error("SuperAdmin Auth Check Error:", error?.message || "Unknown error");
    return res.status(500).json({ error: "Failed to verify Super Administrator access." });
  }
}

module.exports = protect;
module.exports.protect = protect;
module.exports.optionalProtect = optionalProtect;
module.exports.isAdminRole = isAdminRole;
module.exports.requireRole = requireRole;
module.exports.requireSuperAdmin = requireSuperAdmin;
module.exports.getJwtSecret = getJwtSecret;
