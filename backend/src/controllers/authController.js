const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const prisma = require("../lib/prisma");
const redisClient = require("../config/redis");
const { getJwtSecret } = require("../middleware/authMiddleware");
const {
  loadActiveCatalogIndex,
  findCatalogExam,
  hydrateProfileTargets,
  isAdminRole,
} = require("../lib/examPreferences");
const {
  EmailNotConfiguredError,
  EmailDeliveryError,
  isEmailServiceConfigured,
  sendTransactionalEmail,
} = require("../lib/emailService");
const {
  OTP_NAMESPACES,
  issueOtpChallenge,
  revokeOtpChallengeOnly,
  verifyOtpChallenge,
} = require("../lib/otpService");

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PASSWORD_MIN_LENGTH = 8;
const PASSWORD_MAX_LENGTH = 128;

function validateNewPassword(password) {
  if (typeof password !== "string") {
    return "Password must be a valid string.";
  }
  if (password.length < PASSWORD_MIN_LENGTH || password.length > PASSWORD_MAX_LENGTH) {
    return `Password must be between ${PASSWORD_MIN_LENGTH} and ${PASSWORD_MAX_LENGTH} characters.`;
  }
  if (!/[a-zA-Z]/.test(password) || !/[0-9]/.test(password)) {
    return "Password must include at least one letter and at least one number.";
  }
  return null;
}

function signAuthToken(user, tokenIssuedMs = Date.now()) {
  const tokenVersion = Number(user?.tokenVersion);
  if (!Number.isInteger(tokenVersion) || tokenVersion < 1) {
    throw new Error("Cannot issue authentication token without valid tokenVersion.");
  }
  return jwt.sign(
    { userId: user.id, role: user.role, tokenVersion, tokenIssuedMs },
    getJwtSecret(),
    { algorithm: "HS256", expiresIn: process.env.JWT_EXPIRES_IN || "7d" }
  );
}

function formatAuthUser(user, catalogIndex, { includeCreatedAt = false } = {}) {
  const targets = hydrateProfileTargets(user.profiles, catalogIndex);
  const admin = isAdminRole(user.role);
  const payload = {
    id: user.id,
    email: user.email,
    role: user.role,
    fullName: user.profiles?.fullName || "Student",
    targetExam: targets.targetExam,
    targetExamSlug: targets.targetExamSlug,
    targetExamSlugs: targets.targetExamSlugs,
    onboardingCompleted: admin ? true : Boolean(user.profiles?.onboardingCompleted),
    onboardingStep: admin ? 5 : (user.profiles?.onboardingStep ?? 1),
  };
  if (includeCreatedAt) {
    payload.createdAt = user.createdAt;
  }
  return payload;
}

// 1. Register new student account
exports.register = async (req, res) => {
  try {
    if (typeof req.body.email !== "string") {
      return res.status(400).json({ error: "Please provide a valid email address." });
    }
    const rawEmail = req.body.email.trim().toLowerCase();
    const password = req.body.password;

    if (!rawEmail || rawEmail.length > 254 || !EMAIL_REGEX.test(rawEmail)) {
      return res.status(400).json({ error: "Please provide a valid email address." });
    }

    const passwordError = validateNewPassword(password);
    if (passwordError) {
      return res.status(400).json({ error: passwordError });
    }

    if (req.body.fullName !== undefined && typeof req.body.fullName !== "string") {
      return res.status(400).json({ error: "Full name must be a string." });
    }
    const rawName = typeof req.body.fullName === "string" ? req.body.fullName.trim() : "";
    const fullName = rawName || rawEmail.split("@")[0];
    if (fullName.length < 2 || fullName.length > 80) {
      return res
        .status(400)
        .json({ error: "Full name must be between 2 and 80 characters." });
    }

    if (req.body.targetExam !== undefined && typeof req.body.targetExam !== "string") {
      return res.status(400).json({ error: "Target exam must be a string." });
    }
    const rawTargetExam =
      typeof req.body.targetExam === "string" ? req.body.targetExam.trim() : "";
    if (rawTargetExam.length > 60) {
      return res
        .status(400)
        .json({ error: "Target exam must not exceed 60 characters." });
    }

    const catalogIndex = await loadActiveCatalogIndex();
    let targetExam = "";
    let targetExamSlugs = [];
    if (rawTargetExam) {
      const matchedExam = findCatalogExam(catalogIndex, rawTargetExam);
      if (!matchedExam || !matchedExam.slug) {
        return res
          .status(400)
          .json({ error: `Invalid or inactive target examination: ${rawTargetExam}` });
      }
      targetExam = matchedExam.displayName;
      targetExamSlugs = [matchedExam.slug];
    }

    const existingUser = await prisma.user.findUnique({
      where: { email: rawEmail },
      select: { id: true },
    });

    if (existingUser) {
      return res.status(409).json({ error: "An account with this email already exists." });
    }

    const hashedPassword = await bcrypt.hash(password, 12);
    const todayStr = new Date().toISOString().split("T")[0];

    const createdUser = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: rawEmail,
          password: hashedPassword,
          role: "STUDENT",
        },
        select: { id: true, email: true, role: true, tokenVersion: true },
      });

      const profile = await tx.profile.create({
        data: {
          userId: user.id,
          fullName,
          targetExam,
          targetExamSlugs,
          preferredLanguage: "English",
          onboardingCompleted: false,
          onboardingStep: 1,
          currentStreak: 1,
          longestStreak: 1,
          lastActiveDate: new Date(),
          streakHistory: [todayStr],
        },
      });

      return { ...user, profiles: profile };
    });

    const token = signAuthToken(createdUser);

    return res.status(201).json({
      message: "Welcome to ExamHunt! Account created successfully.",
      token,
      user: formatAuthUser(createdUser, catalogIndex),
    });
  } catch (error) {
    console.error("Registration Error:", error);
    return res
      .status(500)
      .json({ error: "Internal server error during registration." });
  }
};

// 2. Log in with email and password
exports.login = async (req, res) => {
  try {
    const rawEmail = typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const password = typeof req.body.password === "string" ? req.body.password : "";

    if (!rawEmail || !password) {
      return res
        .status(400)
        .json({ error: "Email and password are required to log in." });
    }

    // Record timestamp BEFORE reading user hash so concurrent password reset strictly invalidates stale logins
    const credentialCheckStartedMs = Date.now();
    const user = await prisma.user.findUnique({
      where: { email: rawEmail },
      include: { profiles: true },
    });

    if (!user || !user.password) {
      return res.status(401).json({ error: "Invalid email or password." });
    }

    if (!user.isActive) {
      return res.status(403).json({ error: "This account has been deactivated." });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ error: "Invalid email or password." });
    }

    const latestUser = await prisma.user.findUnique({
      where: { id: user.id },
      select: { isActive: true, tokenVersion: true },
    });
    if (
      !latestUser ||
      !latestUser.isActive ||
      latestUser.tokenVersion !== user.tokenVersion
    ) {
      return res.status(401).json({
        error: "Password was recently updated. Please sign in again.",
      });
    }

    const invalidatedDuringLogin = await redisClient.isUserTokenInvalidated(
      user.id,
      credentialCheckStartedMs,
      Math.floor(credentialCheckStartedMs / 1000)
    );
    if (invalidatedDuringLogin) {
      return res.status(401).json({
        error: "Password was recently updated. Please sign in again.",
      });
    }

    const token = signAuthToken(user, credentialCheckStartedMs);
    const catalogIndex = await loadActiveCatalogIndex();

    return res.status(200).json({
      message: "Login successful!",
      token,
      user: formatAuthUser(user, catalogIndex),
    });
  } catch (error) {
    if (error && (error.name === "RedisUnavailableError" || error.status === 503)) {
      return res.status(503).json({
        error: "Authentication service temporarily unavailable. Please try again shortly.",
      });
    }
    console.error("Login Error:", error);
    return res.status(500).json({ error: "Internal server error during login." });
  }
};

// 3. Logout (revoke active JWT)
exports.logout = async (req, res) => {
  try {
    const token = req.token;
    if (token) {
      const decoded = jwt.decode(token);
      const nowSeconds = Math.floor(Date.now() / 1000);
      const ttlSeconds = decoded?.exp
        ? Math.max(0, decoded.exp - nowSeconds)
        : 7 * 24 * 60 * 60;

      if (ttlSeconds > 0) {
        await redisClient.revokeToken(token, ttlSeconds);
      }
    }

    return res.status(200).json({ message: "Logged out successfully." });
  } catch (error) {
    if (error && (error.name === "RedisUnavailableError" || error.status === 503)) {
      return res.status(503).json({
        error: "Unable to revoke session right now. Please try again shortly.",
      });
    }
    console.error("Logout Error:", error?.message || "Unknown logout error");
    return res.status(500).json({ error: "Failed to log out cleanly." });
  }
};

// 4. Get current authenticated user
exports.me = async (req, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.userId },
      select: {
        id: true,
        email: true,
        role: true,
        createdAt: true,
        profiles: true,
      },
    });

    if (!user) {
      return res.status(404).json({ error: "User not found." });
    }

    const catalogIndex = await loadActiveCatalogIndex();

    return res.status(200).json({
      user: formatAuthUser(user, catalogIndex, { includeCreatedAt: true }),
    });
  } catch (error) {
    console.error("Me Endpoint Error:", error);
    return res.status(500).json({ error: "Failed to load account session." });
  }
};

// 5. Send verification OTP via ExamHunt email service
exports.sendOTP = async (req, res) => {
  let issuedEmail = null;
  let issuedOtp = null;
  try {
    const rawEmail =
      typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : "";
    if (!rawEmail || rawEmail.length > 254 || !EMAIL_REGEX.test(rawEmail)) {
      return res.status(400).json({ error: "Valid email is required." });
    }

    if (!isEmailServiceConfigured()) {
      return res.status(503).json({
        error: "Email OTP service is not configured on this server.",
      });
    }

    const challenge = await issueOtpChallenge(rawEmail, {
      namespace: OTP_NAMESPACES.AUTH,
    });
    if (challenge.locked) {
      return res.status(429).json({ error: challenge.error });
    }
    issuedEmail = rawEmail;
    issuedOtp = challenge.otp;

    await sendTransactionalEmail({
      to: rawEmail,
      subject: "ExamHunt Verification Code",
      text: `Your ExamHunt verification code is: ${challenge.otp}. It expires in 5 minutes.`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px;">
          <h2 style="color: #2563eb; margin: 0 0 12px;">ExamHunt Verification</h2>
          <p style="color: #334155; font-size: 14px;">Use the code below to verify your ExamHunt account. It expires in 5 minutes.</p>
          <div style="font-size: 28px; font-weight: bold; letter-spacing: 6px; color: #0f172a; background: #f1f5f9; padding: 14px; text-align: center; border-radius: 8px; margin: 18px 0;">
            ${challenge.otp}
          </div>
          <p style="color: #64748b; font-size: 12px;">If you did not request this code, you can safely ignore this email.</p>
        </div>
      `,
    });

    return res.status(200).json({ message: "Verification code sent to your email." });
  } catch (error) {
    if (issuedEmail) {
      await revokeOtpChallengeOnly(issuedEmail, {
        namespace: OTP_NAMESPACES.AUTH,
        expectedOtp: issuedOtp,
      }).catch(() => {});
    }
    if (error instanceof EmailNotConfiguredError) {
      return res.status(503).json({ error: error.message });
    }
    if (error instanceof EmailDeliveryError) {
      console.error("Error in sendOTP delivery:", error.code || error.message);
      return res.status(error.status >= 500 ? error.status : 502).json({
        error: "Failed to deliver verification code. Please try again shortly.",
      });
    }
    if (error?.name === "RedisUnavailableError" || error?.status === 503) {
      return res.status(503).json({
        error: "Verification service temporarily unavailable. Please try again shortly.",
      });
    }
    console.error("Error in sendOTP pipeline:", error?.message || "Unknown email error");
    return res.status(500).json({ error: "Failed to send verification code." });
  }
};

// 6. Verify OTP
exports.verifyOTP = async (req, res) => {
  try {
    if (typeof req.body.email !== "string" || typeof req.body.otp !== "string") {
      return res.status(400).json({ error: "Valid email and OTP code are required." });
    }
    const rawEmail = req.body.email.trim().toLowerCase();
    const otp = req.body.otp.trim();

    if (!rawEmail || rawEmail.length > 254 || !EMAIL_REGEX.test(rawEmail) || !otp) {
      return res.status(400).json({ error: "Email and OTP code are required." });
    }

    const result = await verifyOtpChallenge(rawEmail, otp, {
      namespace: OTP_NAMESPACES.AUTH,
    });
    if (!result.ok) {
      return res.status(result.status).json({ error: result.error });
    }

    return res.status(200).json({ message: "OTP verified successfully." });
  } catch (error) {
    if (error?.name === "RedisUnavailableError" || error?.status === 503) {
      return res.status(503).json({
        error: "Verification service temporarily unavailable. Please try again shortly.",
      });
    }
    console.error("Verify OTP Error:", error?.message || "OTP verification error");
    return res.status(500).json({ error: "Failed to verify code." });
  }
};

const GENERIC_FORGOT_PASSWORD_MESSAGE =
  "If an account with that email exists, a password reset code has been sent.";
const FORGOT_PASSWORD_TIMING_FLOOR_MS = 350;

async function padResponseTiming(startedMs, minDurationMs = FORGOT_PASSWORD_TIMING_FLOOR_MS) {
  const jitterMs = Math.floor(Math.random() * 40);
  const remaining = minDurationMs + jitterMs - (Date.now() - startedMs);
  if (remaining > 0) {
    await new Promise((resolve) => setTimeout(resolve, remaining));
  }
}

// 7. Request Password Reset OTP (anti-enumeration status/body/failure/timing + isolated namespace)
exports.forgotPassword = async (req, res) => {
  const requestStartedMs = Date.now();
  let issuedEmail = null;
  let issuedOtp = null;
  try {
    const rawEmail =
      typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : "";
    if (!rawEmail || rawEmail.length > 254 || !EMAIL_REGEX.test(rawEmail)) {
      return res.status(400).json({ error: "Valid email is required." });
    }

    if (!isEmailServiceConfigured()) {
      return res.status(503).json({
        error: "Password recovery email service is not configured on this server.",
      });
    }

    // Fail closed uniformly before querying user existence if Redis is unavailable in production
    await redisClient.strictGet(`pwreset_lockout:${rawEmail}`);

    const user = await prisma.user.findUnique({
      where: { email: rawEmail },
      select: { id: true, email: true, isActive: true },
    });

    if (!user || !user.isActive) {
      await padResponseTiming(requestStartedMs);
      return res.status(200).json({ message: GENERIC_FORGOT_PASSWORD_MESSAGE });
    }

    const challenge = await issueOtpChallenge(rawEmail, {
      namespace: OTP_NAMESPACES.PASSWORD_RESET,
    });
    if (challenge.locked) {
      await padResponseTiming(requestStartedMs);
      return res.status(200).json({ message: GENERIC_FORGOT_PASSWORD_MESSAGE });
    }

    const targetEmail = rawEmail;
    const targetOtp = challenge.otp;
    issuedEmail = targetEmail;
    issuedOtp = targetOtp;

    // Decouple provider latency from HTTP response timing so slow providers (>350ms)
    // cannot be distinguished from nonexistent or locked accounts.
    const deliveryPromise = sendTransactionalEmail({
      to: targetEmail,
      subject: "ExamHunt Password Reset Code",
      text: `Your ExamHunt password reset code is: ${targetOtp}. It expires in 5 minutes. If you did not request a password reset, please ignore this email.`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px;">
          <h2 style="color: #2563eb; margin: 0 0 12px;">ExamHunt Password Reset</h2>
          <p style="color: #334155; font-size: 14px;">Use the one-time code below to reset your ExamHunt password. It expires in 5 minutes.</p>
          <div style="font-size: 28px; font-weight: bold; letter-spacing: 6px; color: #0f172a; background: #f1f5f9; padding: 14px; text-align: center; border-radius: 8px; margin: 18px 0;">
            ${targetOtp}
          </div>
          <p style="color: #64748b; font-size: 12px;">If you did not request a password reset, your account remains safe and you can ignore this email.</p>
        </div>
      `,
    }).catch(async (deliveryErr) => {
      await revokeOtpChallengeOnly(targetEmail, {
        namespace: OTP_NAMESPACES.PASSWORD_RESET,
        expectedOtp: targetOtp,
      }).catch(() => {});
      console.error(
        "Error in forgotPassword delivery:",
        deliveryErr?.code || deliveryErr?.name || "DELIVERY_ERROR"
      );
    });

    await Promise.race([
      deliveryPromise,
      new Promise((resolve) => setTimeout(resolve, FORGOT_PASSWORD_TIMING_FLOOR_MS)),
    ]);

    await padResponseTiming(requestStartedMs);
    return res.status(200).json({ message: GENERIC_FORGOT_PASSWORD_MESSAGE });
  } catch (error) {
    if (issuedEmail) {
      await revokeOtpChallengeOnly(issuedEmail, {
        namespace: OTP_NAMESPACES.PASSWORD_RESET,
        expectedOtp: issuedOtp,
      }).catch(() => {});
    }
    if (error instanceof EmailDeliveryError) {
      // Mask provider delivery failures on forgot-password so attackers cannot enumerate accounts
      console.error("Error in forgotPassword delivery:", error.code || error.name);
      await padResponseTiming(requestStartedMs);
      return res.status(200).json({ message: GENERIC_FORGOT_PASSWORD_MESSAGE });
    }
    if (error instanceof EmailNotConfiguredError) {
      return res.status(503).json({ error: error.message });
    }
    if (error?.name === "RedisUnavailableError" || error?.status === 503) {
      return res.status(503).json({
        error: "Password recovery service temporarily unavailable. Please try again shortly.",
      });
    }
    console.error("Forgot Password Error:", error?.message || "Unknown recovery error");
    return res.status(500).json({ error: "Failed to process password reset request." });
  }
};

// 8. Reset Password with Verified OTP & Transaction-Coupled Session Invalidation
exports.resetPassword = async (req, res) => {
  try {
    const rawEmail =
      typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const otp = typeof req.body.otp === "string" ? req.body.otp.trim() : "";
    const newPassword = req.body.newPassword;

    if (!rawEmail || rawEmail.length > 254 || !EMAIL_REGEX.test(rawEmail)) {
      return res.status(400).json({ error: "Valid email is required." });
    }

    if (!otp || otp.length > 12) {
      return res.status(400).json({ error: "Valid verification code is required." });
    }

    const passwordValidationError = validateNewPassword(newPassword);
    if (passwordValidationError) {
      return res.status(400).json({ error: passwordValidationError });
    }

    const verification = await verifyOtpChallenge(rawEmail, otp, {
      namespace: OTP_NAMESPACES.PASSWORD_RESET,
    });
    if (!verification.ok) {
      return res.status(verification.status).json({ error: verification.error });
    }

    const user = await prisma.user.findUnique({
      where: { email: rawEmail },
      select: { id: true, isActive: true },
    });

    if (!user || !user.isActive) {
      return res.status(400).json({
        error: "Unable to complete password reset. Please request a new code.",
      });
    }

    const hashedPassword = await bcrypt.hash(newPassword, 12);

    // Increment tokenVersion atomically in PostgreSQL with password update and update Redis cutoff
    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: {
          password: hashedPassword,
          tokenVersion: { increment: 1 },
        },
        select: { id: true, tokenVersion: true },
      });
      await redisClient.revokeAllUserTokensBefore(user.id, Date.now());
    });

    await new Promise((resolve) => setTimeout(resolve, 5));

    return res.status(200).json({
      message: "Password has been reset successfully. Please sign in with your new password.",
    });
  } catch (error) {
    if (error?.name === "RedisUnavailableError" || error?.status === 503) {
      return res.status(503).json({
        error: "Password recovery service temporarily unavailable. Please try again shortly.",
      });
    }
    console.error("Reset Password Error:", error?.message || "Unknown reset error");
    return res.status(500).json({ error: "Failed to reset password." });
  }
};
