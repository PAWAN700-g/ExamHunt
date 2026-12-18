const express = require("express");
const router = express.Router();
const testController = require("../controllers/testController");
const { protect } = require("../middleware/authMiddleware");

router.post("/start", protect, testController.startExamAttempt);
router.post("/save-answer", protect, testController.saveAnswerToCache);
router.get("/snapshot/:shiftId", protect, testController.getTestSnapshot);
router.post("/submit", protect, testController.submitTest);
router.get("/attempt/:attemptId", protect, testController.getAttemptResult);

module.exports = router;
