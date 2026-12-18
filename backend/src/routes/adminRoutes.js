const express = require("express");
const router = express.Router();
const adminController = require("../controllers/adminController");
const { protect, requireRole } = require("../middleware/authMiddleware");

// Strictly enforce authentication + ADMIN role on every admin route
router.use(protect, requireRole("ADMIN"));

router.get("/overview", adminController.getOverview);

router.get("/exams", adminController.listExams);
router.post("/exams", adminController.createExam);
router.patch("/exams/:shiftId", adminController.updateExam);

router.get("/questions", adminController.listQuestions);
router.post("/questions", adminController.createQuestion);
router.patch("/questions/:questionId", adminController.updateQuestion);
router.delete("/questions/:questionId", adminController.deleteQuestion);

router.get("/questions/template", adminController.downloadImportTemplate);
router.post("/questions/import/preview", adminController.previewQuestionImport);
router.post("/questions/import/confirm", adminController.confirmQuestionImport);

router.get("/students", adminController.listStudents);
router.get("/results", adminController.listResults);
router.get("/audit-logs", adminController.getAuditLogs);
router.get("/settings", adminController.getSettings);

module.exports = router;
