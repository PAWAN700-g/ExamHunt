const express = require("express");
const router = express.Router();
const examController = require("../controllers/examController");
const { protect, requireRole } = require("../middleware/authMiddleware");

router.get("/", examController.getExams);
router.post("/", protect, requireRole("ADMIN"), examController.createExam);
router.get("/shifts/:shiftId/instructions", protect, examController.getShiftInstructions);
router.get("/shifts/:shiftId", protect, examController.getShiftDetails);

module.exports = router;
