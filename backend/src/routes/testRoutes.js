const express = require("express");
const router = express.Router();
const testController = require("../controllers/testController");
const { protect } = require("../middleware/authMiddleware");

router.post("/save-answer", protect, testController.saveAnswerToCache);
router.get("/snapshot/:shiftId", protect, testController.getTestSnapshot);
router.post("/submit", protect, testController.submitTest);

module.exports = router;
