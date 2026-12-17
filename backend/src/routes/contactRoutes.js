const express = require("express");
const router = express.Router();
const contactController = require("../controllers/contactController");
const { protect, requireRole } = require("../middleware/authMiddleware");

router.post("/", contactController.submitContactMessage);
router.get("/", protect, requireRole("ADMIN"), contactController.listContactMessages);

module.exports = router;
