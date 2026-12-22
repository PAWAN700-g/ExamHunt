const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const nodemailer = require("nodemailer");
const prisma = require("../lib/prisma");
const redisClient = require("../config/redis");
const { getJwtSecret } = require("../middleware/authMiddleware");
const {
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

function signAuthToken(user) {
  return jwt.sign(
    { userId: user.id, role: user.role },
    getJwtSecret(),
    { algorithm: "HS256", expiresIn: process.env.JWT_EXPIRES_IN || "7d" }
  );
}

function createEmailTransporter() {
  if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
    return null;
  }

  if (process.env.SMTP_HOST) {
    return nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: parseInt(process.env.SMTP_PORT || "587", 10),
      secure: process.env.SMTP_SECURE === "true",
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS,
      },
    });
  }

  return nodemailer.createTransport({
    service: process.env.EMAIL_SERVICE || "gmail",
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASS,
    },
  });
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
    const targetExam = rawTargetExam || "JEE Mains";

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
        select: { id: true, email: true, role: true },
      });

      const profile = await tx.profile.create({
        data: {
          userId: user.id,
          fullName,
          targetExam,
          currentStreak: 1,
          longestStreak: 1,
          lastActiveDate: new Date(),
          streakHistory: [todayStr],
        },
      });

      return { ...user, profile };
    });

    const token = signAuthToken(createdUser);

    return res.status(201).json({
      message: "Welcome to ExamHunt! Account created successfully.",
      token,
      user: {
        id: createdUser.id,
        email: createdUser.email,
        role: createdUser.role,
        fullName: createdUser.profile.fullName,
        targetExam: createdUser.profile.targetExam,
      },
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

    const token = signAuthToken(user);

    return res.status(200).json({
      message: "Login successful!",
      token,
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        fullName: user.profiles?.fullName || "Student",
        targetExam: user.profiles?.targetExam || "JEE Mains",
      },
    });
  } catch (error) {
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

    return res.status(200).json({
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        createdAt: user.createdAt,
        fullName: user.profiles?.fullName || "Student",
        targetExam: user.profiles?.targetExam || "JEE Mains",
      },
    });
  } catch (error) {
    console.error("Me Endpoint Error:", error);
    return res.status(500).json({ error: "Failed to load account session." });
  }
};

// 5. Send verification OTP via ExamHunt email configuration
exports.sendOTP = async (req, res) => {
  let issuedEmail = null;
  try {
    const rawEmail =
      typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : "";
    if (!rawEmail || rawEmail.length > 254 || !EMAIL_REGEX.test(rawEmail)) {
      return res.status(400).json({ error: "Valid email is required." });
    }

    const transporter = createEmailTransporter();
    if (!transporter) {
      return res.status(503).json({
        error: "Email OTP service is not configured on this server.",
      });
    }

    const challenge = await issueOtpChallenge(rawEmail);
    if (challenge.locked) {
      return res.status(429).json({ error: challenge.error });
    }
    issuedEmail = rawEmail;

    await transporter.sendMail({
      from: process.env.EMAIL_FROM || `ExamHunt <${process.env.EMAIL_USER}>`,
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
      await revokeOtpChallengeOnly(issuedEmail).catch(() => {});
    }
    console.error("Error in sendOTP pipeline:", error?.message || "Unknown SMTP error");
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

    const result = await verifyOtpChallenge(rawEmail, otp);
    if (!result.ok) {
      return res.status(result.status).json({ error: result.error });
    }

    return res.status(200).json({ message: "OTP verified successfully." });
  } catch (error) {
    console.error("Verify OTP Error:", error?.message || "OTP verification error");
    return res.status(500).json({ error: "Failed to verify code." });
  }
};
