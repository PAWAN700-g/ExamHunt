const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const nodemailer = require("nodemailer");
const prisma = require("../lib/prisma");
const redisClient = require("../config/redis");
const { getJwtSecret } = require("../middleware/authMiddleware");

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function signAuthToken(user) {
  return jwt.sign(
    { userId: user.id, role: user.role },
    getJwtSecret(),
    { expiresIn: process.env.JWT_EXPIRES_IN || "7d" }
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
    const rawEmail = typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const password = typeof req.body.password === "string" ? req.body.password : "";
    const rawName = typeof req.body.fullName === "string" ? req.body.fullName.trim() : "";
    const targetExam =
      typeof req.body.targetExam === "string" && req.body.targetExam.trim()
        ? req.body.targetExam.trim().slice(0, 60)
        : "JEE Mains";

    if (!rawEmail || !EMAIL_REGEX.test(rawEmail)) {
      return res.status(400).json({ error: "Please provide a valid email address." });
    }
    if (password.length < 6 || password.length > 128) {
      return res
        .status(400)
        .json({ error: "Password must be between 6 and 128 characters." });
    }

    const fullName = rawName || rawEmail.split("@")[0];
    if (fullName.length < 2 || fullName.length > 80) {
      return res
        .status(400)
        .json({ error: "Full name must be between 2 and 80 characters." });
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
      const ttlSeconds =
        decoded && decoded.exp && decoded.exp > nowSeconds
          ? decoded.exp - nowSeconds
          : 7 * 24 * 60 * 60;

      await redisClient.set(`revoked_token:${token}`, "1", "EX", ttlSeconds);
    }

    return res.status(200).json({ message: "Logged out successfully." });
  } catch (error) {
    console.error("Logout Error:", error);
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
  try {
    const rawEmail = typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : "";
    if (!rawEmail || !EMAIL_REGEX.test(rawEmail)) {
      return res.status(400).json({ error: "Valid email is required." });
    }

    const transporter = createEmailTransporter();
    if (!transporter) {
      return res.status(503).json({
        error: "Email service is not configured yet. Set EMAIL_USER and EMAIL_PASS in backend/.env.",
      });
    }

    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    await redisClient.set(`otp:${rawEmail}`, otp, "EX", 300);

    await transporter.sendMail({
      from: process.env.EMAIL_FROM || `ExamHunt <${process.env.EMAIL_USER}>`,
      to: rawEmail,
      subject: "ExamHunt Verification Code",
      text: `Your ExamHunt verification code is: ${otp}. It expires in 5 minutes.`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px;">
          <h2 style="color: #2563eb; margin: 0 0 12px;">ExamHunt Verification</h2>
          <p style="color: #334155; font-size: 14px;">Use the code below to verify your ExamHunt account. It expires in 5 minutes.</p>
          <div style="font-size: 28px; font-weight: bold; letter-spacing: 6px; color: #0f172a; background: #f1f5f9; padding: 14px; text-align: center; border-radius: 8px; margin: 18px 0;">
            ${otp}
          </div>
          <p style="color: #64748b; font-size: 12px;">If you did not request this code, you can safely ignore this email.</p>
        </div>
      `,
    });

    return res.status(200).json({ message: "Verification code sent to your email." });
  } catch (error) {
    console.error("Error in sendOTP pipeline:", error);
    return res.status(500).json({ error: "Failed to send verification code." });
  }
};

// 6. Verify OTP
exports.verifyOTP = async (req, res) => {
  try {
    const rawEmail = typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const otp = typeof req.body.otp === "string" ? req.body.otp.trim() : "";

    if (!rawEmail || !otp) {
      return res.status(400).json({ error: "Email and OTP code are required." });
    }

    const storedOtp = await redisClient.get(`otp:${rawEmail}`);
    if (!storedOtp || storedOtp !== otp) {
      return res.status(400).json({ error: "Invalid or expired verification code." });
    }

    await redisClient.del(`otp:${rawEmail}`);
    return res.status(200).json({ message: "OTP verified successfully." });
  } catch (error) {
    console.error("Verify OTP Error:", error);
    return res.status(500).json({ error: "Failed to verify code." });
  }
};
