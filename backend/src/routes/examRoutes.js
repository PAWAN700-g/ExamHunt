const express = require("express");
const router = express.Router();
const examController = require("../controllers/examController");
const { protect, optionalProtect, requireRole } = require("../middleware/authMiddleware");

router.get("/", examController.getExams);
router.get("/catalog", examController.getExamCatalog);
router.get("/by-slug/:slug", optionalProtect, examController.getExamBySlug);
router.post("/", protect, requireRole("ADMIN", "SUPER_ADMIN"), examController.createExam);
router.get("/shifts/:shiftId/instructions", protect, examController.getShiftInstructions);
router.get("/shifts/:shiftId", protect, examController.getShiftDetails);

module.exports = router;
