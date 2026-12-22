const express = require("express");
const router = express.Router();
const authController = require("../controllers/authController");
const { protect } = require("../middleware/authMiddleware");
const {
  loginLimiter,
  registerLimiter,
  sendOtpLimiter,
  verifyOtpLimiter,
} = require("../middleware/rateLimiter");

router.post("/register", registerLimiter, authController.register);
router.post("/login", loginLimiter, authController.login);
router.post("/logout", protect, authController.logout);
router.get("/me", protect, authController.me);
router.post("/send-otp", sendOtpLimiter, authController.sendOTP);
router.post("/verify-otp", verifyOtpLimiter, authController.verifyOTP);

module.exports = router;
