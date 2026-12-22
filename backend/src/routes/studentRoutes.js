const express = require("express");
const router = express.Router();
const studentDashboardController = require("../controllers/studentDashboardController");
const studentAnalysisController = require("../controllers/studentAnalysisController");
const { protect } = require("../middleware/authMiddleware");

// Strictly enforce authenticated student ownership on every endpoint
router.use(protect);

router.get("/dashboard", studentDashboardController.getDashboardOverview);
router.get("/analysis", studentAnalysisController.getStudentAnalysis);

router.get("/saved-questions", studentDashboardController.getSavedQuestions);
router.post("/saved-questions/:questionId", studentDashboardController.bookmarkQuestion);
router.delete("/saved-questions/:questionId", studentDashboardController.unbookmarkQuestion);

router.get("/weak-questions", studentDashboardController.getWeakQuestions);

router.get("/revision", studentDashboardController.getRevisionItems);
router.post("/revision/schedule/:questionId", studentDashboardController.scheduleRevisionItem);
router.post("/revision/:questionId/complete", studentDashboardController.completeRevisionItem);
router.delete("/revision/:questionId", studentDashboardController.removeRevisionItem);

module.exports = router;
