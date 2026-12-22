const express = require("express");
const router = express.Router();
const adminController = require("../controllers/adminController");
const { protect, requireRole } = require("../middleware/authMiddleware");

// Strictly enforce authentication + ADMIN role on every admin route
router.use(protect, requireRole("ADMIN"));

router.get("/overview", adminController.getOverview);

// Exam Categories, Multi-Exam Catalogue, Subjects & Chapters
router.get("/categories", adminController.listCategories);
router.post("/categories", adminController.createCategory);
router.patch("/categories/:categoryId", adminController.updateCategory);

router.get("/catalog-exams", adminController.listCatalogExams);
router.post("/catalog-exams", adminController.createCatalogExam);
router.patch("/catalog-exams/:examId", adminController.updateCatalogExam);

router.post("/catalog-exams/:examId/subjects", adminController.createExamSubject);
router.patch("/subjects/:subjectId", adminController.updateExamSubject);
router.delete("/subjects/:subjectId", adminController.deleteExamSubject);

router.post("/subjects/:subjectId/chapters", adminController.createExamChapter);
router.patch("/chapters/:chapterId", adminController.updateExamChapter);
router.delete("/chapters/:chapterId", adminController.deleteExamChapter);

// Individual Test Papers / Shifts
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
