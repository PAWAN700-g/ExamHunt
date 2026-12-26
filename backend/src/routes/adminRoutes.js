const express = require("express");
const router = express.Router();
const adminController = require("../controllers/adminController");
const superAdminController = require("../controllers/superAdminController");
const {
  protect,
  requireRole,
  requireSuperAdmin,
} = require("../middleware/authMiddleware");

// Strictly enforce authentication + ADMIN or SUPER_ADMIN role on admin routes
router.use(protect, requireRole("ADMIN", "SUPER_ADMIN"));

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
router.get("/exams/:shiftId/publish-readiness", adminController.getPublishReadiness);
router.post("/exams/:shiftId/duplicate", adminController.duplicateExam);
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
router.get("/audit-logs", requireSuperAdmin, adminController.getAuditLogs);
router.get("/settings", requireSuperAdmin, adminController.getSettings);

// Super Admin Management Routes (strictly SUPER_ADMIN only)
router.get("/super/admins", requireSuperAdmin, superAdminController.listAdmins);
router.get("/super/users", requireSuperAdmin, superAdminController.listUsers);
router.post(
  "/super/users/:userId/promote",
  requireSuperAdmin,
  superAdminController.promoteToAdmin
);
router.post(
  "/super/users/:userId/demote",
  requireSuperAdmin,
  superAdminController.demoteToStudent
);
router.get(
  "/super/audit-logs",
  requireSuperAdmin,
  superAdminController.listRoleAuditLogs
);

module.exports = router;
