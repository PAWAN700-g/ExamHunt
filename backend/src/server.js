const express = require("express");
const cors = require("cors");
require("dotenv").config();

// Fail fast if critical secrets or DB URL are missing
if (!process.env.DATABASE_URL) {
  console.error("❌ Fatal: DATABASE_URL is missing in backend/.env");
  process.exit(1);
}
if (!process.env.JWT_SECRET) {
  console.error("❌ Fatal: JWT_SECRET is missing in backend/.env");
  process.exit(1);
}

const app = express();
const PORT = parseInt(process.env.PORT || "5000", 10);

// Configure CORS origins cleanly
const allowedOrigins = (process.env.CORS_ORIGIN || "http://localhost:3000")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow same-origin / server-to-server / Capacitor mobile requests with no Origin header
      if (!origin) return callback(null, true);
      if (allowedOrigins.includes("*") || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      // Allow local LAN origins during non-production development
      if (
        process.env.NODE_ENV !== "production" &&
        /^https?:\/\/(localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+)(:\d+)?$/.test(
          origin
        )
      ) {
        return callback(null, true);
      }
      return callback(new Error("Origin not allowed by CORS policy"));
    },
    credentials: true,
  })
);

// Basic security headers
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  next();
});

app.use(express.json({ limit: "1mb" }));

// Mount API routes
const authRoutes = require("./routes/authRoutes");
const examRoutes = require("./routes/examRoutes");
const testRoutes = require("./routes/testRoutes");
const profileRoutes = require("./routes/profileRoutes");
const contactRoutes = require("./routes/contactRoutes");
const adminRoutes = require("./routes/adminRoutes");

app.use("/api/auth", authRoutes);
app.use("/api/exams", examRoutes);
app.use("/api/test", testRoutes);
app.use("/api/profile", profileRoutes);
app.use("/api/contact", contactRoutes);
app.use("/api/admin", adminRoutes);

// Health check route
app.get("/health", (req, res) => {
  res.json({
    service: "ExamHunt API",
    status: "Server is running smoothly!",
    environment: process.env.NODE_ENV || "development",
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: "API route not found." });
});

// Centralized error handler
app.use((err, req, res, next) => {
  console.error("Unhandled API Error:", err.message);
  const status = err.status || (err.message?.includes("CORS") ? 403 : 500);
  res.status(status).json({
    error:
      process.env.NODE_ENV === "production" && status === 500
        ? "Internal server error."
        : err.message || "Internal server error.",
  });
});

const server = app.listen(PORT, "0.0.0.0", () => {
  console.log(`ExamHunt API running on port ${PORT}`);
});

server.on("error", (err) => {
  if (err.code === "EADDRINUSE") {
    console.error(`❌ Error: Port ${PORT} is already in use by another process.`);
    process.exit(1);
  } else {
    console.error("❌ Server Error:", err);
  }
});
