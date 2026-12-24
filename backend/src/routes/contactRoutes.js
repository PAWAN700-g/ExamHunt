const express = require("express");
const router = express.Router();
const contactController = require("../controllers/contactController");
const { protect, requireRole } = require("../middleware/authMiddleware");
const { contactLimiter } = require("../middleware/rateLimiter");

router.post("/", contactLimiter, contactController.submitContactMessage);
router.get(
  "/",
  protect,
  requireRole("ADMIN", "SUPER_ADMIN"),
  contactController.listContactMessages
);

module.exports = router;
