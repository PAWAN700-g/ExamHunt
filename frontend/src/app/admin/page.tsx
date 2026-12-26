"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { readSheet } from "read-excel-file/browser";
import {
  Activity,
  Archive,
  Award,
  BookOpen,
  Check,
  CheckCircle2,
  ClipboardList,
  Copy,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  FileText,
  Filter,
  GraduationCap,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  Power,
  RefreshCw,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Upload,
  UserCheck,
  UserCog,
  UserMinus,
  Users,
  X,
  AlertTriangle,
  Lock,
} from "lucide-react";
import {
  fetchCurrentUser,
  getAuthToken,
  getSafeImageSrc,
  isAdminRole,
  logoutUser,
  type AuthUser,
  type PaginationMeta,
  type UserRole,
} from "../../lib/apiClient";
import { PaginationControls } from "../components/PaginationControls";
import { LatexRenderer } from "../components/LatexRenderer";
import {
  TEST_TYPE_LABELS,
  type PaperTestType,
} from "../../lib/examCatalogApi";
import {
  confirmAdminQuestionImport,
  createAdminCatalogExam,
  createAdminCategory,
  createAdminExam,
  createAdminExamChapter,
  createAdminExamSubject,
  createAdminQuestion,
  deleteAdminExamChapter,
  deleteAdminExamSubject,
  deleteAdminQuestion,
  demoteAdminToStudent,
  downloadQuestionTemplateCsv,
  duplicateAdminExam,
  fetchAdminAuditLogs,
  fetchAdminCatalogExams,
  fetchAdminCategories,
  fetchAdminExams,
  fetchAdminOverview,
  fetchAdminQuestions,
  fetchAdminResults,
  fetchAdminSettings,
  fetchAdminStudents,
  fetchPublishReadiness,
  fetchRoleAuditLogs,
  fetchSuperAdminUsers,
  previewAdminQuestionImport,
  promoteUserToAdmin,
  updateAdminCatalogExam,
  updateAdminCategory,
  updateAdminExam,
  updateAdminExamChapter,
  updateAdminExamSubject,
  updateAdminQuestion,
  type AdminAuditLog,
  type AdminCatalogExam,
  type AdminCategory,
  type AdminExam,
  type AdminManagedUser,
  type AdminOverviewStats,
  type AdminQuestion,
  type AdminResultRecord,
  type AdminSettings,
  type AdminStudent,
  type ExamStatus,
  type ImportConfirmResponse,
  type ImportPreviewResponse,
  type PublishReadinessReport,
  type RecentStudentActivity,
  type RoleAuditDetails,
  type RoleCounts,
} from "../../lib/adminApi";

type AdminTab =
  | "overview"
  | "catalogue"
  | "exams"
  | "questions"
  | "students"
  | "results"
  | "manage-admins"
  | "settings";

const SUBJECT_OPTIONS = [
  "Physics",
  "Chemistry",
  "Math",
  "Mathematics",
  "Biology",
  "Quantitative Aptitude",
  "Reasoning",
  "English Comprehension",
  "General Awareness",
  "General Science",
  "General Hindi",
  "Child Development & Pedagogy",
  "General",
];

function StatusBadge({ status }: { status: ExamStatus }) {
  const styles: Record<ExamStatus, string> = {
    PUBLISHED: "bg-emerald-50 text-emerald-700 border-emerald-200",
    DRAFT: "bg-amber-50 text-amber-700 border-amber-200",
    ARCHIVED: "bg-slate-100 text-slate-600 border-slate-200",
  };
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-bold ${styles[status]}`}
    >
      {status}
    </span>
  );
}

export default function AdminPanelPage() {
  const router = useRouter();

  // Auth state
  const [authLoading, setAuthLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  // Layout state
  const [activeTab, setActiveTab] = useState<AdminTab>("overview");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Notifications
  const [banner, setBanner] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Data state
  const [stats, setStats] = useState<AdminOverviewStats | null>(null);
  const [recentActivity, setRecentActivity] = useState<RecentStudentActivity[]>([]);
  const [recentAuditLogs, setRecentAuditLogs] = useState<AdminAuditLog[]>([]);
  const [exams, setExams] = useState<AdminExam[]>([]);
  const [allExamOptions, setAllExamOptions] = useState<AdminExam[]>([]);
  const [adminCategories, setAdminCategories] = useState<AdminCategory[]>([]);
  const [catalogExams, setCatalogExams] = useState<AdminCatalogExam[]>([]);
  const [questions, setQuestions] = useState<AdminQuestion[]>([]);
  const [students, setStudents] = useState<AdminStudent[]>([]);
  const [results, setResults] = useState<AdminResultRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLog[]>([]);
  const [settings, setSettings] = useState<AdminSettings | null>(null);
  const [dataLoading, setDataLoading] = useState(false);

  // Per-tab Pagination State
  const [examsPage, setExamsPage] = useState(1);
  const [examsPagination, setExamsPagination] = useState<PaginationMeta | null>(null);
  const [questionsPage, setQuestionsPage] = useState(1);
  const [questionsPagination, setQuestionsPagination] = useState<PaginationMeta | null>(null);
  const [studentsPage, setStudentsPage] = useState(1);
  const [studentsPagination, setStudentsPagination] = useState<PaginationMeta | null>(null);
  const [resultsPage, setResultsPage] = useState(1);
  const [resultsPagination, setResultsPagination] = useState<PaginationMeta | null>(null);
  const [auditPage, setAuditPage] = useState(1);
  const [auditPagination, setAuditPagination] = useState<PaginationMeta | null>(null);
  const [tableLoading, setTableLoading] = useState(false);

  // Catalogue Management State
  const [catalogueCategoryFilter, setCatalogueCategoryFilter] = useState("");
  const [catalogueSearch, setCatalogueSearch] = useState("");
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<AdminCategory | null>(null);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [newCategoryDesc, setNewCategoryDesc] = useState("");
  const [newCategoryActive, setNewCategoryActive] = useState(true);
  const [catSubmitting, setCatSubmitting] = useState(false);
  const [catalogExamModalOpen, setCatalogExamModalOpen] = useState(false);
  const [editingCatalogExam, setEditingCatalogExam] =
    useState<AdminCatalogExam | null>(null);
  const [catalogExamSubmitting, setCatalogExamSubmitting] = useState(false);
  const [catalogExamForm, setCatalogExamForm] = useState({
    name: "",
    displayName: "",
    categoryId: "",
    description: "",
    defaultDurationMinutes: "60",
    defaultPositiveMarks: "1",
    defaultNegativeMarks: "-0.25",
    isActive: true,
  });
  const [syllabusExamId, setSyllabusExamId] = useState<string | null>(null);
  const [newSubjectName, setNewSubjectName] = useState("");
  const [newChapterTargetSubId, setNewChapterTargetSubId] = useState("");
  const [newChapterName, setNewChapterName] = useState("");
  const [editingSubjectId, setEditingSubjectId] = useState<string | null>(null);
  const [editingSubjectName, setEditingSubjectName] = useState("");
  const [editingChapterId, setEditingChapterId] = useState<string | null>(null);
  const [editingChapterName, setEditingChapterName] = useState("");

  // Exam Paper Modal State
  const [examModalOpen, setExamModalOpen] = useState(false);
  const [editingExam, setEditingExam] = useState<AdminExam | null>(null);
  const [examSubmitting, setExamSubmitting] = useState(false);
  const [dupTargetExam, setDupTargetExam] = useState<AdminExam | null>(null);
  const [dupName, setDupName] = useState("");
  const [dupSubmitting, setDupSubmitting] = useState(false);
  const [publishTargetExam, setPublishTargetExam] = useState<AdminExam | null>(null);
  const [publishReadiness, setPublishReadiness] = useState<PublishReadinessReport | null>(null);
  const [publishLoading, setPublishLoading] = useState(false);
  const [publishingExam, setPublishingExam] = useState(false);
  const [examForm, setExamForm] = useState({
    examId: "",
    category: "JEE Main",
    name: "",
    year: String(new Date().getFullYear()),
    session: "January Attempt",
    testType: "FULL_LENGTH" as PaperTestType,
    subjectId: "",
    chapterId: "",
    date: new Date().toISOString().split("T")[0],
    durationMinutes: "180",
    maxMarks: "300",
    positiveMarks: "4",
    negativeMarks: "-1",
    source: "",
  });

  // Question Filter State
  const [qFilters, setQFilters] = useState({
    search: "",
    subject: "",
    topic: "",
    year: "",
    difficulty: "",
    shiftId: "",
  });

  // Question Modal State
  const [questionModalOpen, setQuestionModalOpen] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState<AdminQuestion | null>(null);
  const [questionSubmitting, setQuestionSubmitting] = useState(false);
  const [qForm, setQForm] = useState({
    shiftId: "",
    questionText: "",
    subject: "Physics",
    topic: "",
    difficulty: "Medium",
    questionType: "MCQ",
    optionA: "",
    optionB: "",
    optionC: "",
    optionD: "",
    correctOption: "A",
    explanation: "",
    positiveMarks: "4",
    negativeMarks: "-1",
    imageUrl: "",
  });

  // Preview & Delete Confirm Modals
  const [previewQuestion, setPreviewQuestion] = useState<AdminQuestion | null>(null);
  const [deleteTargetQuestion, setDeleteTargetQuestion] =
    useState<AdminQuestion | null>(null);
  const [deletingQuestion, setDeletingQuestion] = useState(false);

  // Bulk Import State
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importShiftId, setImportShiftId] = useState("");
  const [importCsvText, setImportCsvText] = useState<string>("");
  const [importParsedRows, setImportParsedRows] = useState<Record<string, unknown>[] | null>(
    null
  );
  const [importFileName, setImportFileName] = useState<string>("");
  const [importPreview, setImportPreview] = useState<ImportPreviewResponse | null>(null);
  const [importConfirmResult, setImportConfirmResult] =
    useState<ImportConfirmResponse | null>(null);
  const [allowPartialConfirm, setAllowPartialConfirm] = useState(false);
  const [importLoading, setImportLoading] = useState(false);

  // Student & Result Filters
  const [studentSearch, setStudentSearch] = useState("");
  const [resultFilters, setResultFilters] = useState({
    search: "",
    examName: "",
    shiftId: "",
    dateFrom: "",
    dateTo: "",
  });

  // Super Admin User & Role Management State
  const [managedUsers, setManagedUsers] = useState<AdminManagedUser[]>([]);
  const [managedUsersPagination, setManagedUsersPagination] =
    useState<PaginationMeta | null>(null);
  const [managedUsersPage, setManagedUsersPage] = useState(1);
  const [managedUsersSearchInput, setManagedUsersSearchInput] = useState("");
  const [managedUsersSearch, setManagedUsersSearch] = useState("");
  const [managedUsersRoleFilter, setManagedUsersRoleFilter] = useState<
    "ALL" | UserRole
  >("ALL");
  const [roleCounts, setRoleCounts] = useState<RoleCounts>({
    SUPER_ADMIN: 0,
    ADMIN: 0,
    STUDENT: 0,
    total: 0,
  });
  const [roleAuditLogs, setRoleAuditLogs] = useState<
    Array<Omit<AdminAuditLog, "details"> & { details: RoleAuditDetails | null }>
  >([]);
  const [roleAuditPagination, setRoleAuditPagination] =
    useState<PaginationMeta | null>(null);
  const [roleAuditPage, setRoleAuditPage] = useState(1);
  const [roleActionModal, setRoleActionModal] = useState<{
    user: AdminManagedUser;
    action: "promote" | "demote";
  } | null>(null);
  const [roleActionSubmitting, setRoleActionSubmitting] = useState(false);
  const [manageAdminsError, setManageAdminsError] = useState<string | null>(null);

  const notify = useCallback((type: "success" | "error", text: string) => {
    setBanner({ type, text });
  }, []);

  const loadAllCoreData = useCallback(async () => {
    setDataLoading(true);
    try {
      const [ov, exPage, exAll, cats, catExams] = await Promise.all([
        fetchAdminOverview(),
        fetchAdminExams({ page: examsPage, limit: 20 }),
        fetchAdminExams({ limit: 100 }),
        fetchAdminCategories(),
        fetchAdminCatalogExams(),
      ]);
      setStats(ov.stats);
      setRecentActivity(ov.recentActivity);
      setRecentAuditLogs(ov.recentAuditLogs);
      setExams(exPage.exams);
      setExamsPagination(exPage.pagination || null);
      setAllExamOptions(exAll.exams);
      setAdminCategories(cats.categories);
      setCatalogExams(catExams.catalogExams);
    } catch (err) {
      notify("error", err instanceof Error ? err.message : "Failed to load admin data.");
    } finally {
      setDataLoading(false);
    }
  }, [examsPage, notify]);

  const loadQuestions = useCallback(async () => {
    setTableLoading(true);
    try {
      const res = await fetchAdminQuestions({ ...qFilters, page: questionsPage, limit: 20 });
      setQuestions(res.questions);
      setQuestionsPagination(res.pagination || null);
    } catch (err) {
      notify("error", err instanceof Error ? err.message : "Failed to load questions.");
    } finally {
      setTableLoading(false);
    }
  }, [qFilters, questionsPage, notify]);

  const loadStudents = useCallback(async () => {
    setTableLoading(true);
    try {
      const res = await fetchAdminStudents(studentSearch, studentsPage, 20);
      setStudents(res.students);
      setStudentsPagination(res.pagination || null);
    } catch (err) {
      notify("error", err instanceof Error ? err.message : "Failed to load students.");
    } finally {
      setTableLoading(false);
    }
  }, [studentSearch, studentsPage, notify]);

  const loadResults = useCallback(async () => {
    setTableLoading(true);
    try {
      const res = await fetchAdminResults({ ...resultFilters, page: resultsPage, limit: 20 });
      setResults(res.results);
      setResultsPagination(res.pagination || null);
    } catch (err) {
      notify("error", err instanceof Error ? err.message : "Failed to load results.");
    } finally {
      setTableLoading(false);
    }
  }, [resultFilters, resultsPage, notify]);

  const loadSettingsAndLogs = useCallback(async () => {
    setTableLoading(true);
    try {
      const [st, logs] = await Promise.all([
        fetchAdminSettings(),
        fetchAdminAuditLogs(auditPage, 20),
      ]);
      setSettings(st.settings);
      setAuditLogs(logs.logs);
      setAuditPagination(logs.pagination || null);
    } catch (err) {
      notify("error", err instanceof Error ? err.message : "Failed to load settings.");
    } finally {
      setTableLoading(false);
    }
  }, [auditPage, notify]);

  const loadManageAdminsData = useCallback(async () => {
    setTableLoading(true);
    setManageAdminsError(null);
    try {
      const [usersRes, auditRes] = await Promise.all([
        fetchSuperAdminUsers({
          search: managedUsersSearch,
          role: managedUsersRoleFilter,
          page: managedUsersPage,
          limit: 15,
        }),
        fetchRoleAuditLogs(roleAuditPage, 10),
      ]);
      setRoleCounts(usersRes.counts);
      setManagedUsers(usersRes.users);
      setManagedUsersPagination(usersRes.pagination || null);
      setRoleAuditLogs(auditRes.logs);
      setRoleAuditPagination(auditRes.pagination || null);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Failed to load administrator directory.";
      setManageAdminsError(msg);
      notify("error", msg);
    } finally {
      setTableLoading(false);
    }
  }, [
    managedUsersSearch,
    managedUsersRoleFilter,
    managedUsersPage,
    roleAuditPage,
    notify,
  ]);

  const handleConfirmRoleTransition = async () => {
    if (!roleActionModal) return;
    setRoleActionSubmitting(true);
    try {
      const { user, action } = roleActionModal;
      const res =
        action === "promote"
          ? await promoteUserToAdmin(user.id)
          : await demoteAdminToStudent(user.id);
      notify("success", res.message);
      setRoleActionModal(null);
      await loadManageAdminsData();
    } catch (err) {
      notify(
        "error",
        err instanceof Error ? err.message : "Failed to update user role."
      );
    } finally {
      setRoleActionSubmitting(false);
    }
  };

  // Verify authentication and ADMIN or SUPER_ADMIN role on mount
  useEffect(() => {
    const token = getAuthToken();
    if (!token) {
      router.push("/login");
      return;
    }

    fetchCurrentUser()
      .then((res) => {
        if (!res?.user) {
          router.push("/login");
          return;
        }
        setCurrentUser(res.user);
        if (!isAdminRole(res.user.role)) {
          setAuthError("Access denied: Administrator privileges are required.");
          return;
        }
        loadAllCoreData();
      })
      .catch(() => {
        router.push("/login");
      })
      .finally(() => setAuthLoading(false));
  }, [router, loadAllCoreData]);

  // Load tab-specific data when switching tabs
  useEffect(() => {
    if (!currentUser || !isAdminRole(currentUser.role)) return;
    if (activeTab === "questions") {
      loadQuestions();
    } else if (activeTab === "students") {
      loadStudents();
    } else if (activeTab === "results") {
      loadResults();
    } else if (activeTab === "manage-admins") {
      if (currentUser.role === "SUPER_ADMIN") {
        loadManageAdminsData();
      } else {
        setActiveTab("overview");
      }
    } else if (activeTab === "settings") {
      if (currentUser.role === "SUPER_ADMIN") {
        loadSettingsAndLogs();
      } else {
        setActiveTab("overview");
      }
    }
  }, [
    activeTab,
    currentUser,
    loadQuestions,
    loadStudents,
    loadResults,
    loadManageAdminsData,
    loadSettingsAndLogs,
  ]);

  const examShiftOptions = useMemo(() => allExamOptions, [allExamOptions]);

  const handleLogout = async () => {
    await logoutUser();
    router.push("/login");
  };

  // ---------------- Catalogue Handlers ----------------
  const syllabusExam = useMemo(
    () => catalogExams.find((e) => e.id === syllabusExamId) || null,
    [catalogExams, syllabusExamId]
  );

  const selectedPaperExamObj = useMemo(
    () =>
      catalogExams.find(
        (e) =>
          e.id === examForm.examId ||
          e.name.toLowerCase() === examForm.category.toLowerCase() ||
          e.displayName.toLowerCase() === examForm.category.toLowerCase()
      ) || null,
    [catalogExams, examForm.examId, examForm.category]
  );

  const openAddCatalogExamModal = () => {
    setEditingCatalogExam(null);
    setCatalogExamForm({
      name: "",
      displayName: "",
      categoryId: adminCategories[0]?.id || "",
      description: "",
      defaultDurationMinutes: "60",
      defaultPositiveMarks: "1",
      defaultNegativeMarks: "-0.25",
      isActive: true,
    });
    setCatalogExamModalOpen(true);
  };

  const openEditCatalogExamModal = (ex: AdminCatalogExam) => {
    setEditingCatalogExam(ex);
    setCatalogExamForm({
      name: ex.name,
      displayName: ex.displayName,
      categoryId: ex.categoryId || adminCategories[0]?.id || "",
      description: ex.description || "",
      defaultDurationMinutes: String(ex.defaultDurationMinutes ?? 60),
      defaultPositiveMarks: String(ex.defaultPositiveMarks ?? 1),
      defaultNegativeMarks: String(ex.defaultNegativeMarks ?? -0.25),
      isActive: ex.isActive,
    });
    setCatalogExamModalOpen(true);
  };

  const handleSaveCatalogExam = async (e: React.FormEvent) => {
    e.preventDefault();
    setCatalogExamSubmitting(true);
    try {
      const payload = {
        name: catalogExamForm.name.trim(),
        displayName: catalogExamForm.displayName.trim() || catalogExamForm.name.trim(),
        categoryId: catalogExamForm.categoryId,
        description: catalogExamForm.description.trim(),
        defaultDurationMinutes: parseInt(catalogExamForm.defaultDurationMinutes, 10),
        defaultPositiveMarks: Number(catalogExamForm.defaultPositiveMarks),
        defaultNegativeMarks: Number(catalogExamForm.defaultNegativeMarks),
        isActive: catalogExamForm.isActive,
      };
      if (editingCatalogExam) {
        const res = await updateAdminCatalogExam(editingCatalogExam.id, payload);
        notify("success", res.message || "Exam updated.");
      } else {
        const res = await createAdminCatalogExam(payload);
        notify("success", res.message || "Exam added to catalogue.");
      }
      setCatalogExamModalOpen(false);
      await loadAllCoreData();
    } catch (err) {
      notify("error", err instanceof Error ? err.message : "Failed to save exam.");
    } finally {
      setCatalogExamSubmitting(false);
    }
  };

  const handleToggleCatalogExamActive = async (ex: AdminCatalogExam) => {
    try {
      const res = await updateAdminCatalogExam(ex.id, { isActive: !ex.isActive });
      notify(
        "success",
        `${ex.displayName} is now ${!ex.isActive ? "Active" : "Inactive"}.`
      );
      if (res.catalogExam) await loadAllCoreData();
    } catch (err) {
      notify("error", err instanceof Error ? err.message : "Failed to toggle exam.");
    }
  };

  const openAddCategoryModal = () => {
    setEditingCategory(null);
    setNewCategoryName("");
    setNewCategoryDesc("");
    setNewCategoryActive(true);
    setCatModalOpen(true);
  };

  const openEditCategoryModal = (cat: AdminCategory) => {
    setEditingCategory(cat);
    setNewCategoryName(cat.name);
    setNewCategoryDesc(cat.description || "");
    setNewCategoryActive(cat.isActive);
    setCatModalOpen(true);
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setCatSubmitting(true);
    try {
      if (editingCategory) {
        const res = await updateAdminCategory(editingCategory.id, {
          name: newCategoryName.trim(),
          description: newCategoryDesc.trim(),
          isActive: newCategoryActive,
        });
        notify("success", res.message || "Category updated.");
      } else {
        const res = await createAdminCategory({
          name: newCategoryName.trim(),
          description: newCategoryDesc.trim(),
        });
        notify("success", res.message || "Category added.");
      }
      setNewCategoryName("");
      setNewCategoryDesc("");
      setEditingCategory(null);
      setCatModalOpen(false);
      await loadAllCoreData();
    } catch (err) {
      notify("error", err instanceof Error ? err.message : "Failed to save category.");
    } finally {
      setCatSubmitting(false);
    }
  };

  const handleToggleCategoryActive = async (cat: AdminCategory) => {
    try {
      await updateAdminCategory(cat.id, { isActive: !cat.isActive });
      notify(
        "success",
        `${cat.name} is now ${!cat.isActive ? "Active" : "Inactive"}.`
      );
      await loadAllCoreData();
    } catch (err) {
      notify("error", err instanceof Error ? err.message : "Failed to toggle category.");
    }
  };

  const handleAddSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!syllabusExam || !newSubjectName.trim()) return;
    try {
      await createAdminExamSubject(syllabusExam.id, newSubjectName.trim());
      setNewSubjectName("");
      notify("success", "Subject added.");
      await loadAllCoreData();
    } catch (err) {
      notify("error", err instanceof Error ? err.message : "Failed to add subject.");
    }
  };

  const handleRenameSubject = async (subjectId: string) => {
    const trimmed = editingSubjectName.trim();
    if (trimmed.length < 2) {
      notify("error", "Subject name must be at least 2 characters.");
      return;
    }
    try {
      await updateAdminExamSubject(subjectId, { name: trimmed });
      setEditingSubjectId(null);
      setEditingSubjectName("");
      notify("success", "Subject renamed.");
      await loadAllCoreData();
    } catch (err) {
      notify("error", err instanceof Error ? err.message : "Failed to rename subject.");
    }
  };

  const handleToggleSubjectActive = async (subId: string, currentActive: boolean) => {
    try {
      await updateAdminExamSubject(subId, { isActive: !currentActive });
      notify("success", `Subject ${!currentActive ? "activated" : "deactivated"}.`);
      await loadAllCoreData();
    } catch (err) {
      notify("error", err instanceof Error ? err.message : "Failed to update subject.");
    }
  };

  const handleAddChapter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newChapterTargetSubId || !newChapterName.trim()) return;
    try {
      await createAdminExamChapter(newChapterTargetSubId, newChapterName.trim());
      setNewChapterName("");
      notify("success", "Chapter added.");
      await loadAllCoreData();
    } catch (err) {
      notify("error", err instanceof Error ? err.message : "Failed to add chapter.");
    }
  };

  const handleRenameChapter = async (chapterId: string) => {
    const trimmed = editingChapterName.trim();
    if (trimmed.length < 2) {
      notify("error", "Chapter name must be at least 2 characters.");
      return;
    }
    try {
      await updateAdminExamChapter(chapterId, { name: trimmed });
      setEditingChapterId(null);
      setEditingChapterName("");
      notify("success", "Chapter renamed.");
      await loadAllCoreData();
    } catch (err) {
      notify("error", err instanceof Error ? err.message : "Failed to rename chapter.");
    }
  };

  const handleToggleChapterActive = async (chapterId: string, currentActive: boolean) => {
    try {
      await updateAdminExamChapter(chapterId, { isActive: !currentActive });
      notify("success", `Chapter ${!currentActive ? "activated" : "deactivated"}.`);
      await loadAllCoreData();
    } catch (err) {
      notify("error", err instanceof Error ? err.message : "Failed to update chapter.");
    }
  };

  // ---------------- Exam Paper Handlers ----------------
  const openCreateExamModal = () => {
    setEditingExam(null);
    const defaultCatExam = catalogExams[0] || null;
    setExamForm({
      examId: defaultCatExam?.id || "",
      category: defaultCatExam?.displayName || "JEE Mains",
      name: "",
      year: String(new Date().getFullYear()),
      session: "Full-Length Series",
      testType: "FULL_LENGTH",
      subjectId: "",
      chapterId: "",
      date: new Date().toISOString().split("T")[0],
      durationMinutes: String(defaultCatExam?.defaultDurationMinutes ?? 180),
      maxMarks: "100",
      positiveMarks: String(defaultCatExam?.defaultPositiveMarks ?? 4),
      negativeMarks: String(defaultCatExam?.defaultNegativeMarks ?? -1),
      source: "",
    });
    setExamModalOpen(true);
  };

  const openEditExamModal = (ex: AdminExam) => {
    setEditingExam(ex);
    setExamForm({
      examId: ex.examId || "",
      category: ex.category,
      name: ex.name,
      year: String(ex.year || new Date(ex.date).getUTCFullYear()),
      session: ex.session || "January Attempt",
      testType: ex.testType || "FULL_LENGTH",
      subjectId: ex.subjectId || "",
      chapterId: ex.chapterId || "",
      date: new Date(ex.date).toISOString().split("T")[0],
      durationMinutes: String(ex.durationMinutes || 180),
      maxMarks: String(ex.maxMarks || 300),
      positiveMarks: String(ex.positiveMarks ?? 4),
      negativeMarks: String(ex.negativeMarks ?? -1),
      source: ex.source || "",
    });
    setExamModalOpen(true);
  };

  const handleSaveExam = async (e: React.FormEvent) => {
    e.preventDefault();
    setExamSubmitting(true);
    try {
      const payload = {
        examId: examForm.examId || undefined,
        category: examForm.category.trim(),
        name: examForm.name.trim(),
        year: parseInt(examForm.year, 10),
        session: examForm.session.trim(),
        testType: examForm.testType,
        subjectId: examForm.subjectId || null,
        chapterId: examForm.chapterId || null,
        date: examForm.date,
        durationMinutes: parseInt(examForm.durationMinutes, 10),
        maxMarks: Number(examForm.maxMarks),
        positiveMarks: Number(examForm.positiveMarks),
        negativeMarks: Number(examForm.negativeMarks),
        source: examForm.source.trim(),
      };
      if (editingExam) {
        const res = await updateAdminExam(editingExam.id, payload);
        notify("success", res.message || "Examination updated.");
      } else {
        const res = await createAdminExam(payload);
        notify("success", res.message || "Examination created as DRAFT.");
      }
      setExamModalOpen(false);
      await loadAllCoreData();
    } catch (err) {
      notify("error", err instanceof Error ? err.message : "Failed to save examination.");
    } finally {
      setExamSubmitting(false);
    }
  };

  const handleChangeExamStatus = async (ex: AdminExam, status: ExamStatus) => {
    try {
      const res = await updateAdminExam(ex.id, { status });
      notify("success", res.message || `Status updated to ${status}.`);
      await loadAllCoreData();
    } catch (err) {
      notify("error", err instanceof Error ? err.message : "Failed to update status.");
    }
  };

  const openPublishReadinessModal = async (ex: AdminExam) => {
    setPublishTargetExam(ex);
    setPublishReadiness(null);
    setPublishLoading(true);
    try {
      const res = await fetchPublishReadiness(ex.id);
      setPublishReadiness(res.readiness);
    } catch (err) {
      notify("error", err instanceof Error ? err.message : "Failed to check readiness.");
      setPublishTargetExam(null);
    } finally {
      setPublishLoading(false);
    }
  };

  const handleConfirmPublishExam = async () => {
    if (!publishTargetExam) return;
    setPublishingExam(true);
    try {
      const res = await updateAdminExam(publishTargetExam.id, { status: "PUBLISHED" });
      notify("success", res.message || "Examination published successfully.");
      setPublishTargetExam(null);
      setPublishReadiness(null);
      await loadAllCoreData();
    } catch (err) {
      notify("error", err instanceof Error ? err.message : "Cannot publish examination.");
    } finally {
      setPublishingExam(false);
    }
  };

  const openDuplicateExamModal = (ex: AdminExam) => {
    setDupTargetExam(ex);
    setDupName(`${ex.name} (Draft Copy)`);
  };

  const handleConfirmDuplicateExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dupTargetExam) return;
    setDupSubmitting(true);
    try {
      const res = await duplicateAdminExam(dupTargetExam.id, dupName.trim() || undefined);
      notify("success", res.message || "Paper duplicated as DRAFT.");
      setDupTargetExam(null);
      setDupName("");
      await loadAllCoreData();
    } catch (err) {
      notify("error", err instanceof Error ? err.message : "Failed to duplicate paper.");
    } finally {
      setDupSubmitting(false);
    }
  };

  // ---------------- Question Handlers ----------------
  const openAddQuestionModal = (defaultShiftId?: string) => {
    const firstUnlockedShift =
      exams.find((x) => x.id === defaultShiftId && !x.isLocked) ||
      exams.find((x) => !x.isLocked) ||
      exams[0];
    const firstShiftId = defaultShiftId || firstUnlockedShift?.id || "";
    const matchedExam = exams.find((x) => x.id === firstShiftId);
    const matchedCatalog = catalogExams.find((cx) => cx.id === matchedExam?.examId);
    const activeSubjects = (matchedCatalog?.subjects || []).filter((s) => s.isActive);
    const defaultSubject = activeSubjects[0]?.name || "Physics";
    setEditingQuestion(null);
    setQForm({
      shiftId: firstShiftId,
      questionText: "",
      subject: defaultSubject,
      topic: "",
      difficulty: "Medium",
      questionType: "MCQ",
      optionA: "",
      optionB: "",
      optionC: "",
      optionD: "",
      correctOption: "A",
      explanation: "",
      positiveMarks: String(matchedExam?.positiveMarks ?? 4),
      negativeMarks: String(matchedExam?.negativeMarks ?? -1),
      imageUrl: "",
    });
    setQuestionModalOpen(true);
  };

  const openEditQuestionModal = (q: AdminQuestion) => {
    setEditingQuestion(q);
    setQForm({
      shiftId: q.shiftId,
      questionText: q.questionText,
      subject: q.subject,
      topic: q.topic || "General",
      difficulty: q.difficulty || "Medium",
      questionType: q.questionType || "MCQ",
      optionA: q.optionA,
      optionB: q.optionB,
      optionC: q.optionC,
      optionD: q.optionD,
      correctOption: q.correctOption,
      explanation: q.explanation || "",
      positiveMarks: String(q.positiveMarks ?? 4),
      negativeMarks: String(q.negativeMarks ?? -1),
      imageUrl: q.imageUrl || "",
    });
    setQuestionModalOpen(true);
  };

  const handleSaveQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    setQuestionSubmitting(true);
    try {
      const payload = {
        shiftId: qForm.shiftId,
        questionText: qForm.questionText.trim(),
        subject: qForm.subject.trim(),
        topic: qForm.topic.trim() || "General",
        difficulty: qForm.difficulty,
        questionType: qForm.questionType,
        optionA: qForm.questionType === "NUMERICAL" ? "" : qForm.optionA.trim(),
        optionB: qForm.questionType === "NUMERICAL" ? "" : qForm.optionB.trim(),
        optionC: qForm.questionType === "NUMERICAL" ? "" : qForm.optionC.trim(),
        optionD: qForm.questionType === "NUMERICAL" ? "" : qForm.optionD.trim(),
        correctOption: qForm.correctOption.trim(),
        explanation: qForm.explanation.trim(),
        positiveMarks: Number(qForm.positiveMarks),
        negativeMarks: Number(qForm.negativeMarks),
        imageUrl: qForm.imageUrl.trim(),
      };

      if (editingQuestion) {
        const res = await updateAdminQuestion(editingQuestion.id, payload);
        notify("success", res.message || "Question updated.");
      } else {
        const res = await createAdminQuestion(payload);
        notify("success", res.message || "Question added.");
      }

      setQuestionModalOpen(false);
      await Promise.all([loadQuestions(), loadAllCoreData()]);
    } catch (err) {
      notify("error", err instanceof Error ? err.message : "Failed to save question.");
    } finally {
      setQuestionSubmitting(false);
    }
  };

  const handleConfirmDeleteQuestion = async () => {
    if (!deleteTargetQuestion) return;
    setDeletingQuestion(true);
    try {
      const res = await deleteAdminQuestion(deleteTargetQuestion.id);
      notify("success", res.message || "Question deleted.");
      setDeleteTargetQuestion(null);
      await Promise.all([loadQuestions(), loadAllCoreData()]);
    } catch (err) {
      notify("error", err instanceof Error ? err.message : "Failed to delete question.");
    } finally {
      setDeletingQuestion(false);
    }
  };

  // ---------------- Bulk Import Handlers ----------------
  const openImportModal = () => {
    const preferredShift =
      exams.find((x) => x.id === qFilters.shiftId && !x.isLocked)?.id ||
      exams.find((x) => !x.isLocked)?.id ||
      qFilters.shiftId ||
      exams[0]?.id ||
      "";
    setImportShiftId(preferredShift);
    setImportCsvText("");
    setImportParsedRows(null);
    setImportFileName("");
    setImportPreview(null);
    setImportConfirmResult(null);
    setAllowPartialConfirm(false);
    setImportModalOpen(true);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const MAX_UPLOAD_BYTES = 1024 * 1024;
    const MAX_UPLOAD_ROWS = 500;
    const MAX_UPLOAD_COLS = 25;
    const FORBIDDEN_HEADER_KEYS = new Set(["__proto__", "constructor", "prototype"]);

    setImportFileName("");
    setImportPreview(null);
    setImportConfirmResult(null);
    setImportParsedRows(null);
    setImportCsvText("");
    setAllowPartialConfirm(false);

    try {
      const lower = file.name.toLowerCase();
      if (!lower.endsWith(".csv") && !lower.endsWith(".xlsx")) {
        notify(
          "error",
          "Unsupported file format. Only .csv and .xlsx files are allowed (please save .xls files as .xlsx or .csv)."
        );
        return;
      }
      if (file.size > MAX_UPLOAD_BYTES) {
        notify("error", "File size exceeds maximum limit of 1 MB.");
        return;
      }

      if (lower.endsWith(".xlsx")) {
        const sheetRows = await readSheet(file);
        if (!Array.isArray(sheetRows) || sheetRows.length < 2) {
          notify("error", "The uploaded .xlsx sheet must contain a header row and at least one data row.");
          return;
        }
        const headers = sheetRows[0].map((cell) => String(cell ?? "").trim());
        if (headers.length > MAX_UPLOAD_COLS) {
          notify("error", `Spreadsheet exceeds maximum limit of ${MAX_UPLOAD_COLS} columns.`);
          return;
        }
        if (sheetRows.length - 1 > MAX_UPLOAD_ROWS) {
          notify("error", `Spreadsheet exceeds maximum limit of ${MAX_UPLOAD_ROWS} rows per upload.`);
          return;
        }
        const rows: Record<string, unknown>[] = [];
        for (let rIdx = 1; rIdx < sheetRows.length; rIdx++) {
          const cells = sheetRows[rIdx] || [];
          const hasContent = cells.some(
            (c) => c !== null && c !== undefined && String(c).trim() !== ""
          );
          if (!hasContent) continue;
          const obj: Record<string, unknown> = {};
          headers.forEach((h, colIdx) => {
            if (!h || FORBIDDEN_HEADER_KEYS.has(h)) return;
            const rawVal = cells[colIdx];
            obj[h] =
              rawVal === null || rawVal === undefined
                ? ""
                : rawVal instanceof Date
                ? rawVal.toISOString()
                : String(rawVal);
          });
          rows.push(obj);
        }
        if (rows.length === 0) {
          notify("error", "No non-empty question rows found in the uploaded .xlsx file.");
          return;
        }
        setImportFileName(file.name);
        setImportParsedRows(rows);
      } else {
        const text = await file.text();
        if (text.includes("\u0000")) {
          notify("error", "Uploaded CSV contains invalid binary data.");
          return;
        }
        setImportFileName(file.name);
        setImportCsvText(text);
      }
    } catch {
      notify("error", "Could not parse the uploaded file. Please use valid CSV or XLSX.");
    }
  };

  const handlePreviewImport = async () => {
    if (!importShiftId) {
      notify("error", "Please select a target examination paper first.");
      return;
    }
    if (!importCsvText.trim() && (!importParsedRows || importParsedRows.length === 0)) {
      notify("error", "Please upload a CSV/Excel file or paste CSV rows first.");
      return;
    }

    setImportLoading(true);
    setImportConfirmResult(null);
    setAllowPartialConfirm(false);
    try {
      const res = await previewAdminQuestionImport({
        shiftId: importShiftId,
        csvText: importParsedRows ? undefined : importCsvText,
        rows: importParsedRows || undefined,
        fileName: importFileName || undefined,
      });
      setImportPreview(res);
    } catch (err) {
      notify("error", err instanceof Error ? err.message : "Failed to preview import.");
    } finally {
      setImportLoading(false);
    }
  };

  const handleConfirmImport = async () => {
    if (!importShiftId) return;
    if (importPreview && importPreview.invalidCount > 0 && !allowPartialConfirm) {
      notify(
        "error",
        "Fix invalid/duplicate rows or check the explicit partial-import confirmation checkbox first."
      );
      return;
    }
    setImportLoading(true);
    try {
      const res = await confirmAdminQuestionImport({
        shiftId: importShiftId,
        csvText: importParsedRows ? undefined : importCsvText,
        rows: importParsedRows || undefined,
        fileName: importFileName || undefined,
        allowPartial:
          importPreview && importPreview.invalidCount > 0 ? allowPartialConfirm : false,
      });
      setImportConfirmResult(res);
      notify("success", res.message);
      await Promise.all([loadQuestions(), loadAllCoreData()]);
    } catch (err) {
      notify("error", err instanceof Error ? err.message : "Import failed.");
    } finally {
      setImportLoading(false);
    }
  };

  // ---------------- Loading / Unauthorized Guards ----------------
  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f8fafc] text-slate-600">
        <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-6 py-4 shadow-sm">
          <RefreshCw className="h-5 w-5 animate-spin text-indigo-600" />
          <span className="font-semibold">Verifying ExamHunt Administrator Session...</span>
        </div>
      </div>
    );
  }

  if (authError || !currentUser || !isAdminRole(currentUser.role)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f8fafc] p-6">
        <div className="max-w-md rounded-3xl border border-rose-200 bg-white p-8 text-center shadow-lg">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
            <ShieldAlert className="h-7 w-7" />
          </div>
          <h1 className="text-xl font-black text-slate-900">Administrator Access Only</h1>
          <p className="mt-2 text-sm text-slate-600">
            {authError ||
              "Your account does not have administrator privileges to manage ExamHunt examinations or question banks."}
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <button
              onClick={() => router.push("/pages/dashboard")}
              className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-indigo-700"
            >
              Return to Student Dashboard
            </button>
          </div>
        </div>
      </div>
    );
  }

  const navItems: Array<{
    id: AdminTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: "overview", label: "Overview", icon: LayoutDashboard },
    { id: "catalogue", label: "Exam Catalogue", icon: Layers },
    { id: "exams", label: "Examinations", icon: ClipboardList },
    { id: "questions", label: "Question Bank", icon: BookOpen },
    { id: "students", label: "Students", icon: Users },
    { id: "results", label: "Results", icon: Award },
    ...(currentUser.role === "SUPER_ADMIN"
      ? [
          { id: "manage-admins" as AdminTab, label: "Manage Admins", icon: UserCog },
          { id: "settings" as AdminTab, label: "Settings & Logs", icon: Settings },
        ]
      : []),
  ];

  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-900 lg:flex">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          onClick={() => setMobileMenuOpen(false)}
          className="fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-xs lg:hidden"
        />
      )}

      {/* SIDEBAR */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-68 flex-col border-r border-slate-200 bg-white transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileMenuOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-18 items-center justify-between border-b border-slate-100 px-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <p className="text-base font-black tracking-tight text-slate-900">
                ExamHunt
              </p>
              <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-600">
                Admin Console
              </p>
            </div>
          </div>
          <button
            onClick={() => setMobileMenuOpen(false)}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 p-4">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                  active
                    ? "bg-indigo-600 text-white shadow-sm"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <Icon className="h-4.5 w-4.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-100 p-4 space-y-2">
          <div className="rounded-xl bg-slate-50 px-3 py-2.5">
            <p className="truncate text-xs font-bold text-slate-800">
              {currentUser.email}
            </p>
            <p className="text-[11px] font-semibold text-indigo-600">
              Role: {currentUser.role}
            </p>
          </div>
          <button
            onClick={() => router.push("/pages/dashboard")}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <GraduationCap className="h-4 w-4" />
            Student View
          </button>
          <button
            onClick={handleLogout}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100"
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* MAIN CONTENT */}
      <div className="flex-1 min-w-0">
        {/* TOPBAR */}
        <header className="sticky top-0 z-30 flex h-18 items-center justify-between border-b border-slate-200 bg-white/90 px-4 backdrop-blur-md sm:px-8">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <h1 className="text-lg font-black text-slate-900 sm:text-xl">
                {navItems.find((n) => n.id === activeTab)?.label}
              </h1>
              <p className="hidden text-xs text-slate-500 sm:block">
                Manage ExamHunt examinations, question banks, students, and analytics.
              </p>
            </div>
          </div>

          <button
            onClick={() => {
              loadAllCoreData();
              if (activeTab === "questions") loadQuestions();
              if (activeTab === "students") loadStudents();
              if (activeTab === "results") loadResults();
              if (activeTab === "manage-admins" && currentUser.role === "SUPER_ADMIN") {
                loadManageAdminsData();
              }
              if (activeTab === "settings" && currentUser.role === "SUPER_ADMIN") {
                loadSettingsAndLogs();
              }
            }}
            disabled={dataLoading}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${dataLoading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </header>

        <main className="mx-auto max-w-7xl p-4 sm:p-8">
          {/* ALERT BANNER / FLOATING TOAST */}
          {banner && (
            <div
              className={`fixed top-5 right-5 z-[70] flex max-w-md items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm font-semibold shadow-xl ${
                banner.type === "success"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-rose-200 bg-rose-50 text-rose-800"
              }`}
            >
              <div className="flex items-center gap-2.5">
                {banner.type === "success" ? (
                  <CheckCircle2 className="h-4.5 w-4.5 shrink-0" />
                ) : (
                  <AlertTriangle className="h-4.5 w-4.5 shrink-0" />
                )}
                <span>{banner.text}</span>
              </div>
              <button
                onClick={() => setBanner(null)}
                className="rounded-lg p-1 hover:bg-black/5"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* ================= OVERVIEW TAB ================= */}
          {activeTab === "overview" && (
            <div className="space-y-8">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
                {[
                  {
                    label: "Total Students",
                    value: stats?.totalStudents ?? 0,
                    icon: Users,
                    color: "text-blue-600 bg-blue-50",
                  },
                  {
                    label: "Total Exams",
                    value: stats?.totalExams ?? 0,
                    icon: ClipboardList,
                    color: "text-indigo-600 bg-indigo-50",
                  },
                  {
                    label: "Published Exams",
                    value: stats?.publishedExams ?? 0,
                    icon: CheckCircle2,
                    color: "text-emerald-600 bg-emerald-50",
                  },
                  {
                    label: "Draft Exams",
                    value: stats?.draftExams ?? 0,
                    icon: FileText,
                    color: "text-amber-600 bg-amber-50",
                  },
                  {
                    label: "Total Questions",
                    value: stats?.totalQuestions ?? 0,
                    icon: BookOpen,
                    color: "text-purple-600 bg-purple-50",
                  },
                  {
                    label: "Submitted Attempts",
                    value: stats?.totalAttempts ?? 0,
                    icon: Award,
                    color: "text-rose-600 bg-rose-50",
                  },
                ].map((card) => {
                  const Icon = card.icon;
                  return (
                    <div
                      key={card.label}
                      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-500">
                          {card.label}
                        </span>
                        <div className={`rounded-xl p-2 ${card.color}`}>
                          <Icon className="h-4 w-4" />
                        </div>
                      </div>
                      <p className="mt-3 text-2xl font-black text-slate-900">
                        {card.value}
                      </p>
                    </div>
                  );
                })}
              </div>

              <div
                className={`grid gap-6 ${
                  currentUser.role === "SUPER_ADMIN" ? "lg:grid-cols-2" : ""
                }`}
              >
                {/* Recent Student Activity */}
                <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                  <div className="mb-4 flex items-center justify-between">
                    <h2 className="flex items-center gap-2 text-base font-black text-slate-900">
                      <Activity className="h-4.5 w-4.5 text-indigo-600" />
                      Recent Student Activity
                    </h2>
                    <button
                      onClick={() => setActiveTab("results")}
                      className="text-xs font-bold text-indigo-600 hover:underline"
                    >
                      View All Results
                    </button>
                  </div>

                  {recentActivity.length === 0 ? (
                    <p className="py-8 text-center text-sm text-slate-400">
                      No examination attempts recorded yet.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {recentActivity.map((act) => (
                        <div
                          key={act.id}
                          className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-4 py-3"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-bold text-slate-800">
                              {act.studentName}{" "}
                              <span className="font-normal text-slate-500">
                                ({act.studentEmail})
                              </span>
                            </p>
                            <p className="truncate text-xs text-slate-500">
                              {act.examName} — {act.shiftName}
                            </p>
                          </div>
                          <div className="ml-4 shrink-0 text-right">
                            <span
                              className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                                act.status === "SUBMITTED"
                                  ? "bg-emerald-100 text-emerald-700"
                                  : "bg-amber-100 text-amber-700"
                              }`}
                            >
                              {act.status}
                            </span>
                            {act.status === "SUBMITTED" && (
                              <p className="mt-0.5 text-xs font-black text-slate-900">
                                {act.score} / {act.maxMarks}
                              </p>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* Recent Admin Audit Logs (SUPER_ADMIN Only) */}
                {currentUser.role === "SUPER_ADMIN" && (
                  <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                    <div className="mb-4 flex items-center justify-between">
                      <h2 className="flex items-center gap-2 text-base font-black text-slate-900">
                        <ShieldCheck className="h-4.5 w-4.5 text-emerald-600" />
                        Recent Admin Audit Trail
                      </h2>
                      <button
                        onClick={() => setActiveTab("settings")}
                        className="text-xs font-bold text-indigo-600 hover:underline"
                      >
                        Full Audit Log
                      </button>
                    </div>

                    {recentAuditLogs.length === 0 ? (
                      <p className="py-8 text-center text-sm text-slate-400">
                        No administrative actions recorded yet.
                      </p>
                    ) : (
                      <div className="space-y-3">
                        {recentAuditLogs.map((log) => (
                          <div
                            key={log.id}
                            className="rounded-xl border border-slate-100 bg-slate-50/70 px-4 py-3"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="rounded-lg bg-indigo-100 px-2 py-0.5 text-[11px] font-bold text-indigo-700">
                                {log.action}
                              </span>
                              <span className="text-[11px] text-slate-400">
                                {new Date(log.createdAt).toLocaleString()}
                              </span>
                            </div>
                            <p className="mt-1 text-xs text-slate-600">
                              By <strong>{log.adminEmail}</strong> • {log.targetType}
                              {log.targetId ? ` (${log.targetId.slice(0, 8)}...)` : ""}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                )}
              </div>
            </div>
          )}

          {/* ================= EXAMINATIONS TAB ================= */}
          {activeTab === "exams" && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-black text-slate-900">
                    Examination Papers & Shifts
                  </h2>
                  <p className="text-xs text-slate-500">
                    Create draft papers, configure duration & marking rules, and publish when questions are ready.
                  </p>
                </div>
                <button
                  onClick={openCreateExamModal}
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-indigo-700"
                >
                  <Plus className="h-4 w-4" />
                  Create Examination
                </button>
              </div>

              {exams.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
                  <p className="font-bold text-slate-700">No examinations created yet.</p>
                  <p className="mt-1 text-xs text-slate-500">
                    Click &quot;Create Examination&quot; to configure a new paper.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-100 bg-slate-50 text-xs font-bold uppercase text-slate-500">
                      <tr>
                        <th className="px-5 py-3.5">Category & Paper</th>
                        <th className="px-5 py-3.5">Year / Session</th>
                        <th className="px-5 py-3.5">Config</th>
                        <th className="px-5 py-3.5">Questions</th>
                        <th className="px-5 py-3.5">Status</th>
                        <th className="px-5 py-3.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {exams.map((ex) => (
                        <tr key={ex.id} className="hover:bg-slate-50/70">
                          <td className="px-5 py-4">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-600">
                              {ex.categoryName ? `${ex.categoryName} • ` : ""}
                              {ex.category}
                            </span>
                            <p className="font-bold text-slate-900">{ex.name}</p>
                            <div className="mt-1 flex flex-wrap gap-1 text-[10px] font-bold">
                              <span className="rounded bg-slate-100 px-2 py-0.5 text-slate-700">
                                {TEST_TYPE_LABELS[ex.testType] || ex.testType}
                              </span>
                              {ex.subjectName && (
                                <span className="rounded bg-indigo-50 px-2 py-0.5 text-indigo-700">
                                  {ex.subjectName}
                                </span>
                              )}
                              {ex.chapterName && (
                                <span className="rounded bg-purple-50 px-2 py-0.5 text-purple-700">
                                  {ex.chapterName}
                                </span>
                              )}
                            </div>
                            {ex.source && (
                              <p className="mt-1 text-xs text-slate-400">Source: {ex.source}</p>
                            )}
                          </td>
                          <td className="px-5 py-4 text-xs text-slate-600">
                            <p className="font-bold text-slate-800">{ex.year}</p>
                            <p>{ex.session}</p>
                            <p className="text-slate-400">
                              {new Date(ex.date).toISOString().split("T")[0]}
                            </p>
                          </td>
                          <td className="px-5 py-4 text-xs text-slate-600">
                            <p>{ex.durationMinutes} min</p>
                            <p>Max Marks: {ex.maxMarks}</p>
                            {ex.questionCount > 0 && (
                              <p
                                className={
                                  Math.abs((ex.calculatedMaxMarks ?? 0) - ex.maxMarks) >= 0.01
                                    ? "font-bold text-amber-600"
                                    : "text-emerald-700"
                                }
                              >
                                Q Total: {ex.calculatedMaxMarks ?? 0}
                                {Math.abs((ex.calculatedMaxMarks ?? 0) - ex.maxMarks) >= 0.01
                                  ? " (Mismatch)"
                                  : " (Matched)"}
                              </p>
                            )}
                            <p className="text-slate-400">
                              +{ex.positiveMarks} / {ex.negativeMarks}
                            </p>
                          </td>
                          <td className="px-5 py-4">
                            <button
                              onClick={() => {
                                setQFilters((prev) => ({ ...prev, shiftId: ex.id }));
                                setActiveTab("questions");
                              }}
                              className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-bold text-indigo-700 hover:bg-indigo-100"
                            >
                              {ex.questionCount} Questions
                            </button>
                            <p className="mt-1 text-[11px] text-slate-400">
                              {ex.attemptCount} attempts
                            </p>
                          </td>
                          <td className="px-5 py-4">
                            <div className="flex flex-col items-start gap-1">
                              <StatusBadge status={ex.status} />
                              {ex.isLocked && (
                                <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                                  <Lock className="h-3 w-3" />
                                  {ex.hasAttempts ? "Attempt-Locked" : "Live-Locked"}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-5 py-4 text-right">
                            <div className="inline-flex flex-wrap justify-end gap-2">
                              <button
                                onClick={() => openEditExamModal(ex)}
                                className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
                              >
                                Edit
                              </button>
                              <button
                                onClick={() => openDuplicateExamModal(ex)}
                                title="Create an editable DRAFT copy with all questions"
                                className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-bold text-indigo-700 hover:bg-indigo-100"
                              >
                                <Copy className="h-3 w-3" />
                                Duplicate
                              </button>
                              {ex.status !== "PUBLISHED" ? (
                                <button
                                  onClick={() => openPublishReadinessModal(ex)}
                                  className="rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                                >
                                  Publish
                                </button>
                              ) : (
                                <button
                                  onClick={() => handleChangeExamStatus(ex, "DRAFT")}
                                  className="rounded-lg bg-amber-500 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-amber-600"
                                >
                                  Unpublish
                                </button>
                              )}
                              {ex.status !== "ARCHIVED" && (
                                <button
                                  onClick={() => handleChangeExamStatus(ex, "ARCHIVED")}
                                  title="Archive examination"
                                  className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-100"
                                >
                                  <Archive className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <PaginationControls
                pagination={examsPagination}
                loading={dataLoading}
                onPageChange={setExamsPage}
                itemLabel="examinations"
              />
            </div>
          )}

          {/* ================= QUESTION BANK TAB ================= */}
          {activeTab === "questions" && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-black text-slate-900">
                    Question Bank Management
                  </h2>
                  <p className="text-xs text-slate-500">
                    Author, filter, preview, edit, or bulk-import questions across Physics, Chemistry & Mathematics.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2.5">
                  <button
                    onClick={openImportModal}
                    className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-sm font-bold text-indigo-700 hover:bg-indigo-100"
                  >
                    <Upload className="h-4 w-4" />
                    Bulk CSV / Excel Import
                  </button>
                  <button
                    onClick={() => openAddQuestionModal(qFilters.shiftId || undefined)}
                    className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-bold text-white shadow-xs hover:bg-indigo-700"
                  >
                    <Plus className="h-4 w-4" />
                    Add Question
                  </button>
                </div>
              </div>

              {/* Filter Bar */}
              <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:grid-cols-2 lg:grid-cols-6">
                <div className="relative lg:col-span-2">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Search statement or topic..."
                    value={qFilters.search}
                    onChange={(e) =>
                      setQFilters((p) => ({ ...p, search: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-indigo-500"
                  />
                </div>
                <select
                  value={qFilters.shiftId}
                  onChange={(e) =>
                    setQFilters((p) => ({ ...p, shiftId: e.target.value }))
                  }
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                >
                  <option value="">All Examinations</option>
                  {examShiftOptions.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.category} — {ex.name} ({ex.year})
                    </option>
                  ))}
                </select>
                <select
                  value={qFilters.subject}
                  onChange={(e) =>
                    setQFilters((p) => ({ ...p, subject: e.target.value }))
                  }
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                >
                  <option value="">All Subjects</option>
                  {SUBJECT_OPTIONS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
                <select
                  value={qFilters.difficulty}
                  onChange={(e) =>
                    setQFilters((p) => ({ ...p, difficulty: e.target.value }))
                  }
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                >
                  <option value="">All Difficulties</option>
                  <option value="Easy">Easy</option>
                  <option value="Medium">Medium</option>
                  <option value="Hard">Hard</option>
                </select>
                <input
                  type="number"
                  placeholder="Year (e.g. 2026)"
                  value={qFilters.year}
                  onChange={(e) =>
                    setQFilters((p) => ({ ...p, year: e.target.value }))
                  }
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                />
              </div>

              <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                <span>
                  Showing {questions.length} of {questionsPagination?.total ?? questions.length} question(s)
                </span>
                <div className="flex gap-2">
                  <button
                    onClick={() => {
                      if (questionsPage !== 1) setQuestionsPage(1);
                      else loadQuestions();
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-white hover:bg-slate-800"
                  >
                    <Filter className="h-3.5 w-3.5" />
                    Apply Filters
                  </button>
                  <button
                    onClick={() => {
                      setQFilters({
                        search: "",
                        subject: "",
                        topic: "",
                        year: "",
                        difficulty: "",
                        shiftId: "",
                      });
                      setQuestionsPage(1);
                    }}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-slate-600 hover:bg-slate-50"
                  >
                    Reset
                  </button>
                </div>
              </div>

              {questions.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
                  <p className="font-bold text-slate-700">No matching questions found.</p>
                  <p className="mt-1 text-xs text-slate-500">
                    Try clearing filters, adding a new question, or importing via CSV/Excel.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {questions.map((q) => (
                    <div
                      key={q.id}
                      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-indigo-200"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="space-y-2 flex-1 min-w-[260px]">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="rounded-lg bg-indigo-50 px-2.5 py-0.5 font-bold text-indigo-700">
                              {q.subject}
                            </span>
                            <span className="rounded-lg bg-slate-100 px-2.5 py-0.5 font-semibold text-slate-700">
                              {q.topic}
                            </span>
                            <span
                              className={`rounded-lg px-2.5 py-0.5 font-bold ${
                                q.difficulty === "Easy"
                                  ? "bg-emerald-50 text-emerald-700"
                                  : q.difficulty === "Hard"
                                  ? "bg-rose-50 text-rose-700"
                                  : "bg-amber-50 text-amber-700"
                              }`}
                            >
                              {q.difficulty}
                            </span>
                            <span className="text-slate-400">
                              {q.questionType} • +{q.positiveMarks} / {q.negativeMarks}
                            </span>
                            {q.shift && (
                              <span className="text-slate-500 font-semibold">
                                • {q.shift.exam?.name} ({q.shift.name})
                              </span>
                            )}
                          </div>
                          <p className="text-sm font-semibold text-slate-900">
                            {q.questionText}
                          </p>
                          <p className="text-xs font-bold text-emerald-700">
                            Correct Answer: {q.correctOption}
                          </p>
                          {q.isLocked && (
                            <p className="inline-flex items-center gap-1.5 rounded-lg bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800">
                              <Lock className="h-3 w-3 shrink-0" />
                              <span>
                                {q.lockReason ||
                                  "Locked because paper is published or has student attempts. Duplicate the paper in Examinations to edit."}
                              </span>
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            onClick={() => setPreviewQuestion(q)}
                            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Preview
                          </button>
                          <button
                            disabled={Boolean(q.isLocked)}
                            title={
                              q.isLocked
                                ? q.lockReason || "Locked question cannot be edited"
                                : "Edit question"
                            }
                            onClick={() => openEditQuestionModal(q)}
                            className="inline-flex items-center gap-1 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-700 hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-45"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            Edit
                          </button>
                          <button
                            disabled={Boolean(q.isLocked)}
                            title={
                              q.isLocked
                                ? q.lockReason || "Locked question cannot be deleted"
                                : "Delete question"
                            }
                            onClick={() => setDeleteTargetQuestion(q)}
                            className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-45"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Delete
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <PaginationControls
                pagination={questionsPagination}
                loading={tableLoading}
                onPageChange={setQuestionsPage}
                itemLabel="questions"
              />
            </div>
          )}

          {/* ================= STUDENTS TAB ================= */}
          {activeTab === "students" && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-black text-slate-900">
                    Registered Students
                  </h2>
                  <p className="text-xs text-slate-500">
                    View sanitized student profiles and examination participation counts. Passwords and tokens are never exposed.
                  </p>
                </div>
                <div className="flex gap-2">
                  <div className="relative">
                    <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Search name, email, target exam..."
                      value={studentSearch}
                      onChange={(e) => setStudentSearch(e.target.value)}
                      className="w-64 rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-indigo-500"
                    />
                  </div>
                  <button
                    onClick={() => {
                      if (studentsPage !== 1) setStudentsPage(1);
                      else loadStudents();
                    }}
                    className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800"
                  >
                    Search
                  </button>
                </div>
              </div>

              {students.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-500">
                  No registered students matched your filter.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-100 bg-slate-50 text-xs font-bold uppercase text-slate-500">
                      <tr>
                        <th className="px-5 py-3.5">Student</th>
                        <th className="px-5 py-3.5">Target Exam</th>
                        <th className="px-5 py-3.5">Streak</th>
                        <th className="px-5 py-3.5">Completed Tests</th>
                        <th className="px-5 py-3.5">Joined</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {students.map((s) => (
                        <tr key={s.id} className="hover:bg-slate-50/70">
                          <td className="px-5 py-4">
                            <p className="font-bold text-slate-900">{s.fullName}</p>
                            <p className="text-xs text-slate-500">{s.email}</p>
                          </td>
                          <td className="px-5 py-4 text-xs font-semibold text-indigo-700">
                            {s.targetExam}
                          </td>
                          <td className="px-5 py-4 text-xs text-slate-600">
                            Current: <strong>{s.currentStreak}d</strong> • Best:{" "}
                            <strong>{s.longestStreak}d</strong>
                          </td>
                          <td className="px-5 py-4 text-xs font-bold text-slate-800">
                            {s.submittedAttemptsCount}
                          </td>
                          <td className="px-5 py-4 text-xs text-slate-500">
                            {new Date(s.createdAt).toLocaleDateString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <PaginationControls
                pagination={studentsPagination}
                loading={tableLoading}
                onPageChange={setStudentsPage}
                itemLabel="students"
              />
            </div>
          )}

          {/* ================= RESULTS TAB ================= */}
          {activeTab === "results" && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg font-black text-slate-900">
                  Student Examination Results
                </h2>
                <p className="text-xs text-slate-500">
                  Filter submitted examination attempts by student, examination paper, and submission date.
                </p>
              </div>

              <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:grid-cols-2 lg:grid-cols-5">
                <input
                  type="text"
                  placeholder="Student name or email..."
                  value={resultFilters.search}
                  onChange={(e) =>
                    setResultFilters((p) => ({ ...p, search: e.target.value }))
                  }
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                />
                <select
                  value={resultFilters.shiftId}
                  onChange={(e) =>
                    setResultFilters((p) => ({ ...p, shiftId: e.target.value }))
                  }
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                >
                  <option value="">All Examination Papers</option>
                  {examShiftOptions.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.category} — {ex.name} ({ex.year})
                    </option>
                  ))}
                </select>
                <input
                  type="date"
                  value={resultFilters.dateFrom}
                  onChange={(e) =>
                    setResultFilters((p) => ({ ...p, dateFrom: e.target.value }))
                  }
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                />
                <input
                  type="date"
                  value={resultFilters.dateTo}
                  onChange={(e) =>
                    setResultFilters((p) => ({ ...p, dateTo: e.target.value }))
                  }
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                />
                <button
                  onClick={() => {
                    if (resultsPage !== 1) setResultsPage(1);
                    else loadResults();
                  }}
                  className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800"
                >
                  Filter Results
                </button>
              </div>

              {results.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-500">
                  No submitted results matched your filters.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-100 bg-slate-50 text-xs font-bold uppercase text-slate-500">
                      <tr>
                        <th className="px-5 py-3.5">Student</th>
                        <th className="px-5 py-3.5">Examination</th>
                        <th className="px-5 py-3.5">Score</th>
                        <th className="px-5 py-3.5">Breakdown</th>
                        <th className="px-5 py-3.5">Accuracy</th>
                        <th className="px-5 py-3.5">Submitted At</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {results.map((r) => (
                        <tr key={r.attemptId} className="hover:bg-slate-50/70">
                          <td className="px-5 py-4">
                            <p className="font-bold text-slate-900">{r.studentName}</p>
                            <p className="text-xs text-slate-500">{r.studentEmail}</p>
                          </td>
                          <td className="px-5 py-4 text-xs">
                            <p className="font-bold text-indigo-700">{r.examName}</p>
                            <p className="text-slate-600">{r.shiftName}</p>
                          </td>
                          <td className="px-5 py-4 font-black text-slate-900">
                            {r.score} / {r.maxMarks}
                          </td>
                          <td className="px-5 py-4 text-xs text-slate-600">
                            {r.correctCount !== null ? (
                              <span>
                                +{r.correctCount} / -{r.incorrectCount} / {r.unattemptedCount} skip
                              </span>
                            ) : (
                              "—"
                            )}
                          </td>
                          <td className="px-5 py-4 text-xs font-bold text-emerald-700">
                            {r.accuracyPercentage !== null ? `${r.accuracyPercentage}%` : "—"}
                          </td>
                          <td className="px-5 py-4 text-xs text-slate-500">
                            {r.submittedAt
                              ? new Date(r.submittedAt).toLocaleString()
                              : "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <PaginationControls
                pagination={resultsPagination}
                loading={tableLoading}
                onPageChange={setResultsPage}
                itemLabel="results"
              />
            </div>
          )}

          {/* ================= EXAM CATALOGUE TAB ================= */}
          {activeTab === "catalogue" && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-black text-slate-900">
                    Multi-Exam Categories, Catalogue & Syllabus
                  </h2>
                  <p className="text-xs text-slate-500">
                    Manage exam categories, add/edit exams, activate/deactivate visibility, and configure exam subjects & chapters.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2.5">
                  <button
                    onClick={openAddCategoryModal}
                    className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-xs font-bold text-indigo-700 hover:bg-indigo-100"
                  >
                    <Plus className="h-4 w-4" />
                    Add Category
                  </button>
                  <button
                    onClick={openAddCatalogExamModal}
                    className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-indigo-700"
                  >
                    <Plus className="h-4 w-4" />
                    Add Exam
                  </button>
                </div>
              </div>

              {/* Categories Bar */}
              <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => setCatalogueCategoryFilter("")}
                    className={`rounded-xl px-3 py-1.5 text-xs font-bold ${
                      !catalogueCategoryFilter
                        ? "bg-slate-900 text-white"
                        : "border border-slate-200 bg-white text-slate-700"
                    }`}
                  >
                    All Categories ({catalogExams.length})
                  </button>
                  {adminCategories.map((cat) => (
                    <div
                      key={cat.id}
                      className={`inline-flex items-center gap-1 rounded-xl border p-1 text-xs font-bold ${
                        catalogueCategoryFilter === cat.id
                          ? "border-indigo-600 bg-indigo-600 text-white"
                          : cat.isActive
                          ? "border-slate-200 bg-white text-slate-700"
                          : "border-slate-200 bg-slate-100 text-slate-400"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setCatalogueCategoryFilter(cat.id)}
                        className="px-2 py-0.5 text-left"
                      >
                        {cat.name} ({cat.examCount})
                        {!cat.isActive ? " • Inactive" : ""}
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditCategoryModal(cat)}
                        title={`Edit ${cat.name}`}
                        className={`rounded-lg p-1 ${
                          catalogueCategoryFilter === cat.id
                            ? "hover:bg-indigo-500"
                            : "text-slate-500 hover:bg-slate-100"
                        }`}
                      >
                        <Edit3 className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleCategoryActive(cat)}
                        title={cat.isActive ? `Deactivate ${cat.name}` : `Activate ${cat.name}`}
                        className={`rounded-lg p-1 ${
                          catalogueCategoryFilter === cat.id
                            ? "hover:bg-indigo-500"
                            : cat.isActive
                            ? "text-amber-600 hover:bg-amber-50"
                            : "text-emerald-600 hover:bg-emerald-50"
                        }`}
                      >
                        <Power className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="relative flex-1 max-w-sm">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    value={catalogueSearch}
                    onChange={(e) => setCatalogueSearch(e.target.value)}
                    placeholder="Filter exams in catalogue..."
                    className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-100 bg-slate-50 text-xs font-bold uppercase text-slate-500">
                    <tr>
                      <th className="px-5 py-3.5">Exam & Slug</th>
                      <th className="px-5 py-3.5">Category</th>
                      <th className="px-5 py-3.5">Default Blueprint</th>
                      <th className="px-5 py-3.5">Syllabus</th>
                      <th className="px-5 py-3.5">Status</th>
                      <th className="px-5 py-3.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {catalogExams
                      .filter(
                        (ex) =>
                          (!catalogueCategoryFilter ||
                            ex.categoryId === catalogueCategoryFilter) &&
                          (!catalogueSearch.trim() ||
                            `${ex.displayName} ${ex.name} ${ex.categoryName}`
                              .toLowerCase()
                              .includes(catalogueSearch.trim().toLowerCase()))
                      )
                      .map((ex) => (
                        <tr key={ex.id} className="hover:bg-slate-50/70">
                          <td className="px-5 py-3.5">
                            <p className="font-bold text-slate-900">{ex.displayName}</p>
                            <p className="font-mono text-[11px] text-slate-400">
                              /{ex.slug}
                            </p>
                          </td>
                          <td className="px-5 py-3.5 text-xs font-bold text-indigo-700">
                            {ex.categoryName}
                          </td>
                          <td className="px-5 py-3.5 text-xs text-slate-600">
                            <p>{ex.defaultDurationMinutes} min</p>
                            <p>
                              +{ex.defaultPositiveMarks} / {ex.defaultNegativeMarks}
                            </p>
                          </td>
                          <td className="px-5 py-3.5 text-xs text-slate-600">
                            <button
                              onClick={() => {
                                setSyllabusExamId(ex.id);
                                setNewChapterTargetSubId(ex.subjects[0]?.id || "");
                              }}
                              className="rounded-lg bg-slate-100 px-2.5 py-1 font-bold text-slate-700 hover:bg-indigo-50 hover:text-indigo-700"
                            >
                              {ex.subjects.length} Subjects • {ex.paperCount} Papers
                            </button>
                          </td>
                          <td className="px-5 py-3.5">
                            <span
                              className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-bold ${
                                ex.isActive
                                  ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                  : "border-slate-200 bg-slate-100 text-slate-500"
                              }`}
                            >
                              {ex.isActive ? "Active" : "Inactive"}
                            </span>
                          </td>
                          <td className="px-5 py-3.5 text-right">
                            <div className="inline-flex gap-2">
                              <button
                                onClick={() => openEditCatalogExamModal(ex)}
                                className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
                              >
                                Edit
                              </button>
                              <button
                                onClick={() => handleToggleCatalogExamActive(ex)}
                                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold ${
                                  ex.isActive
                                    ? "bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100"
                                    : "bg-emerald-600 text-white hover:bg-emerald-700"
                                }`}
                              >
                                <Power className="h-3 w-3" />
                                {ex.isActive ? "Deactivate" : "Activate"}
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ================= MANAGE ADMINS TAB (SUPER_ADMIN ONLY) ================= */}
          {activeTab === "manage-admins" && currentUser.role === "SUPER_ADMIN" && (
            <div className="space-y-8">
              {/* Role Counts Summary Cards */}
              <div className="grid gap-4 sm:grid-cols-3">
                <button
                  type="button"
                  onClick={() => {
                    setManagedUsersRoleFilter("SUPER_ADMIN");
                    setManagedUsersPage(1);
                  }}
                  className="rounded-2xl border border-amber-200 bg-white p-5 text-left shadow-xs transition hover:border-amber-300"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-amber-700">
                      Super Admins
                    </span>
                    <Lock className="h-4.5 w-4.5 text-amber-600" />
                  </div>
                  <p className="mt-2 text-2xl font-black text-slate-900">
                    {roleCounts.SUPER_ADMIN}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Protected owner-level governance accounts
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setManagedUsersRoleFilter("ADMIN");
                    setManagedUsersPage(1);
                  }}
                  className="rounded-2xl border border-indigo-200 bg-white p-5 text-left shadow-xs transition hover:border-indigo-300"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-indigo-700">
                      Administrators
                    </span>
                    <ShieldCheck className="h-4.5 w-4.5 text-indigo-600" />
                  </div>
                  <p className="mt-2 text-2xl font-black text-slate-900">
                    {roleCounts.ADMIN}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Content &amp; examination managers
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setManagedUsersRoleFilter("STUDENT");
                    setManagedUsersPage(1);
                  }}
                  className="rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-xs transition hover:border-slate-300"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
                      Students
                    </span>
                    <Users className="h-4.5 w-4.5 text-slate-500" />
                  </div>
                  <p className="mt-2 text-2xl font-black text-slate-900">
                    {roleCounts.STUDENT}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Registered learner accounts
                  </p>
                </button>
              </div>

              {/* Directory Search, Filter & Paginated Table */}
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
                <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <div>
                    <h2 className="text-base font-black text-slate-900">
                      User Role &amp; Access Directory
                    </h2>
                    <p className="text-xs text-slate-500">
                      Promote eligible students to Admin or revoke Admin privileges. Role changes invalidate active sessions immediately.
                    </p>
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      setManagedUsersSearch(managedUsersSearchInput.trim());
                      setManagedUsersPage(1);
                    }}
                    className="flex flex-col gap-2 sm:flex-row sm:items-center"
                  >
                    <div className="relative">
                      <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
                      <input
                        type="text"
                        placeholder="Search by name or email..."
                        value={managedUsersSearchInput}
                        onChange={(e) => setManagedUsersSearchInput(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 py-2 pr-3 pl-9 text-xs outline-none focus:border-indigo-500 sm:w-60"
                      />
                    </div>
                    <select
                      value={managedUsersRoleFilter}
                      onChange={(e) => {
                        setManagedUsersRoleFilter(e.target.value as "ALL" | UserRole);
                        setManagedUsersPage(1);
                      }}
                      className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 outline-none focus:border-indigo-500"
                    >
                      <option value="ALL">All Roles</option>
                      <option value="SUPER_ADMIN">Super Admin</option>
                      <option value="ADMIN">Admin</option>
                      <option value="STUDENT">Student</option>
                    </select>
                    <button
                      type="submit"
                      className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700"
                    >
                      Search
                    </button>
                    {(managedUsersSearch || managedUsersRoleFilter !== "ALL") && (
                      <button
                        type="button"
                        onClick={() => {
                          setManagedUsersSearchInput("");
                          setManagedUsersSearch("");
                          setManagedUsersRoleFilter("ALL");
                          setManagedUsersPage(1);
                        }}
                        className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50"
                      >
                        Reset
                      </button>
                    )}
                  </form>
                </div>

                {manageAdminsError && (
                  <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
                    {manageAdminsError}
                  </div>
                )}

                {tableLoading && managedUsers.length === 0 ? (
                  <div className="flex items-center justify-center gap-2 py-12 text-xs font-semibold text-slate-500">
                    <RefreshCw className="h-4 w-4 animate-spin text-indigo-600" />
                    Loading users...
                  </div>
                ) : managedUsers.length === 0 ? (
                  <p className="py-10 text-center text-sm text-slate-400">
                    No accounts match your current search or role filter.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-slate-100 bg-slate-50 font-bold uppercase text-slate-500">
                        <tr>
                          <th className="px-4 py-3">User</th>
                          <th className="px-4 py-3">Role</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3">Joined</th>
                          <th className="px-4 py-3 text-right">Access Control</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {managedUsers.map((u) => {
                          const isSelf = u.id === currentUser.id;
                          const isSuper = u.role === "SUPER_ADMIN";
                          const isAdminUser = u.role === "ADMIN";
                          const isEligibleStudent =
                            u.role === "STUDENT" && u.isActive && u.hasPassword;

                          return (
                            <tr key={u.id} className="hover:bg-slate-50/70">
                              <td className="px-4 py-3">
                                <p className="font-bold text-slate-900">{u.fullName}</p>
                                <p className="text-[11px] text-slate-500">{u.email}</p>
                              </td>
                              <td className="px-4 py-3">
                                {isSuper ? (
                                  <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 font-bold text-amber-800">
                                    <Lock className="h-3 w-3" />
                                    SUPER_ADMIN
                                  </span>
                                ) : isAdminUser ? (
                                  <span className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 font-bold text-indigo-700">
                                    <ShieldCheck className="h-3 w-3" />
                                    ADMIN
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 font-bold text-slate-700">
                                    STUDENT
                                  </span>
                                )}
                              </td>
                              <td className="px-4 py-3">
                                <span
                                  className={`inline-flex items-center rounded-full border px-2.5 py-0.5 font-bold ${
                                    u.isActive
                                      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                      : "border-rose-200 bg-rose-50 text-rose-700"
                                  }`}
                                >
                                  {u.isActive ? "Active" : "Inactive"}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-slate-500 whitespace-nowrap">
                                {new Date(u.createdAt).toLocaleDateString()}
                              </td>
                              <td className="px-4 py-3 text-right whitespace-nowrap">
                                {isSuper ? (
                                  <span className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50/70 px-2.5 py-1 text-[11px] font-bold text-amber-800">
                                    <Lock className="h-3 w-3" />
                                    Protected Owner Account
                                  </span>
                                ) : isSelf ? (
                                  <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-500">
                                    Current Session
                                  </span>
                                ) : isAdminUser ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setRoleActionModal({ user: u, action: "demote" })
                                    }
                                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 transition hover:bg-rose-100"
                                  >
                                    <UserMinus className="h-3.5 w-3.5" />
                                    Revoke Admin Access
                                  </button>
                                ) : isEligibleStudent ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setRoleActionModal({ user: u, action: "promote" })
                                    }
                                    className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-700 transition hover:bg-indigo-100"
                                  >
                                    <UserCheck className="h-3.5 w-3.5" />
                                    Promote to Admin
                                  </button>
                                ) : (
                                  <span className="text-[11px] font-semibold text-slate-400">
                                    Not Eligible
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                <div className="mt-4">
                  <PaginationControls
                    pagination={managedUsersPagination}
                    loading={tableLoading}
                    onPageChange={setManagedUsersPage}
                    itemLabel="users"
                  />
                </div>
              </section>

              {/* Role-Change Audit History */}
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
                <h2 className="mb-1 text-base font-black text-slate-900">
                  Role-Change Audit History
                </h2>
                <p className="mb-4 text-xs text-slate-500">
                  Immutable transactional log of all administrator promotions, revocations, and owner bootstraps.
                </p>

                {roleAuditLogs.length === 0 ? (
                  <p className="py-8 text-center text-sm text-slate-400">
                    No role changes recorded yet.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-slate-100 bg-slate-50 font-bold uppercase text-slate-500">
                        <tr>
                          <th className="px-4 py-3">Timestamp</th>
                          <th className="px-4 py-3">Actor</th>
                          <th className="px-4 py-3">Action</th>
                          <th className="px-4 py-3">Target Account</th>
                          <th className="px-4 py-3">Transition</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {roleAuditLogs.map((log) => (
                          <tr key={log.id}>
                            <td className="px-4 py-3 text-slate-500 whitespace-nowrap">
                              {new Date(log.createdAt).toLocaleString()}
                            </td>
                            <td className="px-4 py-3 font-semibold text-slate-800">
                              {log.details?.actorEmail || log.adminEmail}
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`rounded-md px-2 py-0.5 font-bold ${
                                  log.action === "REVOKE_ADMIN"
                                    ? "bg-rose-50 text-rose-700"
                                    : log.action === "BOOTSTRAP_SUPER_ADMIN"
                                    ? "bg-amber-50 text-amber-800"
                                    : "bg-indigo-50 text-indigo-700"
                                }`}
                              >
                                {log.action}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-slate-700">
                              {log.details?.targetEmail || log.targetId || "—"}
                            </td>
                            <td className="px-4 py-3 font-mono text-[11px] font-bold text-slate-600">
                              {log.details?.previousRole && log.details?.newRole
                                ? `${log.details.previousRole} -> ${log.details.newRole}`
                                : "—"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <div className="mt-4">
                  <PaginationControls
                    pagination={roleAuditPagination}
                    loading={tableLoading}
                    onPageChange={setRoleAuditPage}
                    itemLabel="role events"
                  />
                </div>
              </section>
            </div>
          )}

          {/* ================= SETTINGS & AUDIT LOGS TAB (SUPER_ADMIN ONLY) ================= */}
          {activeTab === "settings" && currentUser.role === "SUPER_ADMIN" && (
            <div className="space-y-8">
              <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                <h2 className="mb-4 text-base font-black text-slate-900">
                  ExamHunt Platform Infrastructure
                </h2>
                {settings ? (
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 text-sm">
                    <div className="rounded-xl bg-slate-50 p-4">
                      <p className="text-xs text-slate-500">Platform Brand</p>
                      <p className="mt-1 font-bold text-slate-900">{settings.platformName}</p>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-4">
                      <p className="text-xs text-slate-500">Database Engine</p>
                      <p className="mt-1 font-bold text-slate-900">{settings.databaseProvider}</p>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-4">
                      <p className="text-xs text-slate-500">Cache Mode</p>
                      <p className="mt-1 font-bold text-slate-900">{settings.cacheMode}</p>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-4">
                      <p className="text-xs text-slate-500">Default Marking</p>
                      <p className="mt-1 font-bold text-slate-900">
                        {settings.defaultDurationMinutes} min (+{settings.defaultPositiveMarks} /{" "}
                        {settings.defaultNegativeMarks})
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-slate-500">Loading platform settings...</p>
                )}
              </section>

              <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                <h2 className="mb-4 text-base font-black text-slate-900">
                  Administrator Audit Logs
                </h2>
                {auditLogs.length === 0 ? (
                  <p className="py-8 text-center text-sm text-slate-400">
                    No audit entries recorded yet.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-slate-100 bg-slate-50 font-bold uppercase text-slate-500">
                        <tr>
                          <th className="px-4 py-3">Timestamp</th>
                          <th className="px-4 py-3">Admin</th>
                          <th className="px-4 py-3">Action</th>
                          <th className="px-4 py-3">Target</th>
                          <th className="px-4 py-3">Details</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {auditLogs.map((log) => (
                          <tr key={log.id}>
                            <td className="px-4 py-3 text-slate-500 whitespace-nowrap">
                              {new Date(log.createdAt).toLocaleString()}
                            </td>
                            <td className="px-4 py-3 font-semibold text-slate-800">
                              {log.adminEmail}
                            </td>
                            <td className="px-4 py-3">
                              <span className="rounded-md bg-indigo-50 px-2 py-0.5 font-bold text-indigo-700">
                                {log.action}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-slate-600">
                              {log.targetType}
                              {log.targetId ? ` (${log.targetId.slice(0, 8)})` : ""}
                            </td>
                            <td className="px-4 py-3 font-mono text-[11px] text-slate-500">
                              {log.details ? JSON.stringify(log.details) : "—"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <div className="mt-4">
                  <PaginationControls
                    pagination={auditPagination}
                    loading={tableLoading}
                    onPageChange={setAuditPage}
                    itemLabel="audit logs"
                  />
                </div>
              </section>
            </div>
          )}
        </main>
      </div>

      {/* ================= CREATE / EDIT EXAM MODAL ================= */}
      {examModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl">
            <div className="mb-5 flex items-center justify-between">
              <h3 className="text-lg font-black text-slate-900">
                {editingExam ? "Edit Examination" : "Create New Examination"}
              </h3>
              <button
                onClick={() => setExamModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveExam} className="space-y-4 text-sm">
              {editingExam?.isLocked && (
                <div className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
                  <Lock className="h-4 w-4 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold">
                      {editingExam.hasAttempts
                        ? "Attempt-Protected Paper Configuration"
                        : "Published Paper Configuration Locked"}
                    </p>
                    <p className="mt-0.5">
                      Duration, marking rules, exam target, and test type are locked to preserve result integrity. You may update title/session/source or use Duplicate as Draft.
                    </p>
                  </div>
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Target Exam (Catalogue)
                  </label>
                  <select
                    disabled={Boolean(editingExam?.isLocked)}
                    value={examForm.examId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      const found = catalogExams.find((x) => x.id === nextId);
                      setExamForm((p) => ({
                        ...p,
                        examId: nextId,
                        category: found?.displayName || found?.name || p.category,
                        subjectId: "",
                        chapterId: "",
                        ...(found && !editingExam
                          ? {
                              durationMinutes: String(found.defaultDurationMinutes),
                              positiveMarks: String(found.defaultPositiveMarks),
                              negativeMarks: String(found.defaultNegativeMarks),
                            }
                          : {}),
                      }));
                    }}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2.5 outline-none focus:border-indigo-500 disabled:bg-slate-50 disabled:text-slate-500"
                  >
                    {catalogExams.map((ex) => (
                      <option key={ex.id} value={ex.id}>
                        [{ex.categoryName}] {ex.displayName}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Test Mode Type
                  </label>
                  <select
                    disabled={Boolean(editingExam?.isLocked)}
                    value={examForm.testType}
                    onChange={(e) =>
                      setExamForm((p) => ({
                        ...p,
                        testType: e.target.value as PaperTestType,
                      }))
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2.5 outline-none focus:border-indigo-500 disabled:bg-slate-50 disabled:text-slate-500"
                  >
                    {(Object.keys(TEST_TYPE_LABELS) as PaperTestType[]).map((tt) => (
                      <option key={tt} value={tt}>
                        {TEST_TYPE_LABELS[tt]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Paper / Shift Title
                </label>
                <input
                  required
                  type="text"
                  placeholder="e.g. RRB NTPC CBT-1 Full Mock #1"
                  value={examForm.name}
                  onChange={(e) => setExamForm((p) => ({ ...p, name: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 outline-none focus:border-indigo-500"
                />
              </div>

              {selectedPaperExamObj && selectedPaperExamObj.subjects.length > 0 && (
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-600">
                      Subject Tag (Optional / Required for Subject-Wise)
                    </label>
                    <select
                      disabled={Boolean(editingExam?.isLocked)}
                      value={examForm.subjectId}
                      onChange={(e) =>
                        setExamForm((p) => ({
                          ...p,
                          subjectId: e.target.value,
                          chapterId: "",
                        }))
                      }
                      className="w-full rounded-xl border border-slate-200 px-3 py-2.5 outline-none focus:border-indigo-500 disabled:bg-slate-50 disabled:text-slate-500"
                    >
                      <option value="">All / Multi-Subject</option>
                      {selectedPaperExamObj.subjects.map((sub) => (
                        <option key={sub.id} value={sub.id}>
                          {sub.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-600">
                      Chapter Tag (Optional / Required for Chapter-Wise)
                    </label>
                    <select
                      disabled={!examForm.subjectId || Boolean(editingExam?.isLocked)}
                      value={examForm.chapterId}
                      onChange={(e) =>
                        setExamForm((p) => ({ ...p, chapterId: e.target.value }))
                      }
                      className="w-full rounded-xl border border-slate-200 px-3 py-2.5 outline-none focus:border-indigo-500 disabled:bg-slate-50 disabled:text-slate-500"
                    >
                      <option value="">All / No Specific Chapter</option>
                      {selectedPaperExamObj.subjects
                        .find((s) => s.id === examForm.subjectId)
                        ?.chapters.map((ch) => (
                          <option key={ch.id} value={ch.id}>
                            {ch.name}
                          </option>
                        ))}
                    </select>
                  </div>
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Year
                  </label>
                  <input
                    required
                    type="number"
                    min={2000}
                    max={2100}
                    value={examForm.year}
                    onChange={(e) => setExamForm((p) => ({ ...p, year: e.target.value }))}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2.5 outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Session
                  </label>
                  <input
                    required
                    type="text"
                    placeholder="January Attempt"
                    value={examForm.session}
                    onChange={(e) =>
                      setExamForm((p) => ({ ...p, session: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2.5 outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Exam Date
                  </label>
                  <input
                    required
                    type="date"
                    value={examForm.date}
                    onChange={(e) => setExamForm((p) => ({ ...p, date: e.target.value }))}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2.5 outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-4">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Duration (min)
                  </label>
                  <input
                    required
                    disabled={Boolean(editingExam?.isLocked)}
                    type="number"
                    min={5}
                    max={360}
                    value={examForm.durationMinutes}
                    onChange={(e) =>
                      setExamForm((p) => ({ ...p, durationMinutes: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2.5 outline-none focus:border-indigo-500 disabled:bg-slate-50 disabled:text-slate-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Max Marks
                  </label>
                  <input
                    required
                    disabled={Boolean(editingExam?.isLocked)}
                    type="number"
                    min={0}
                    step="0.01"
                    value={examForm.maxMarks}
                    onChange={(e) =>
                      setExamForm((p) => ({ ...p, maxMarks: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2.5 outline-none focus:border-indigo-500 disabled:bg-slate-50 disabled:text-slate-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Positive (+)
                  </label>
                  <input
                    required
                    disabled={Boolean(editingExam?.isLocked)}
                    type="number"
                    step="0.01"
                    min={0}
                    value={examForm.positiveMarks}
                    onChange={(e) =>
                      setExamForm((p) => ({ ...p, positiveMarks: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2.5 outline-none focus:border-indigo-500 disabled:bg-slate-50 disabled:text-slate-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Negative (-)
                  </label>
                  <input
                    required
                    disabled={Boolean(editingExam?.isLocked)}
                    type="number"
                    step="0.01"
                    max={0}
                    value={examForm.negativeMarks}
                    onChange={(e) =>
                      setExamForm((p) => ({ ...p, negativeMarks: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2.5 outline-none focus:border-indigo-500 disabled:bg-slate-50 disabled:text-slate-500"
                  />
                </div>
              </div>

              {editingExam && (
                <div
                  className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
                    editingExam.questionCount > 0 &&
                    Math.abs(
                      (editingExam.calculatedMaxMarks ?? 0) -
                        Number(examForm.maxMarks || 0)
                    ) >= 0.01
                      ? "border-amber-200 bg-amber-50 text-amber-900"
                      : "border-slate-200 bg-slate-50 text-slate-700"
                  }`}
                >
                  <span>
                    Questions: <strong>{editingExam.questionCount}</strong> • Calculated
                    Question Total:{" "}
                    <strong>{editingExam.calculatedMaxMarks ?? 0}</strong> marks
                  </span>
                  {!editingExam.isLocked &&
                    editingExam.questionCount > 0 &&
                    Math.abs(
                      (editingExam.calculatedMaxMarks ?? 0) -
                        Number(examForm.maxMarks || 0)
                    ) >= 0.01 && (
                      <button
                        type="button"
                        onClick={() =>
                          setExamForm((p) => ({
                            ...p,
                            maxMarks: String(editingExam.calculatedMaxMarks ?? 0),
                          }))
                        }
                        className="rounded-lg bg-amber-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-amber-700"
                      >
                        Match Question Total ({editingExam.calculatedMaxMarks ?? 0})
                      </button>
                    )}
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Source / Attribution (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Official NTA Paper / Practice Bank"
                  value={examForm.source}
                  onChange={(e) => setExamForm((p) => ({ ...p, source: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 outline-none focus:border-indigo-500"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setExamModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={examSubmitting}
                  className="rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-60"
                >
                  {examSubmitting
                    ? "Saving..."
                    : editingExam
                    ? "Save Changes"
                    : "Create Draft Examination"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= ADD / EDIT QUESTION MODAL ================= */}
      {questionModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl">
            <div className="mb-5 flex items-center justify-between">
              <h3 className="text-lg font-black text-slate-900">
                {editingQuestion ? "Edit Question" : "Add Question"}
              </h3>
              <button
                onClick={() => setQuestionModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveQuestion} className="space-y-4 text-sm">
              {!editingQuestion && (
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Target Examination Paper
                  </label>
                  <select
                    required
                    value={qForm.shiftId}
                    onChange={(e) => {
                      const nextShiftId = e.target.value;
                      const matchedShift = exams.find((ex) => ex.id === nextShiftId);
                      const matchedCat = catalogExams.find(
                        (cx) => cx.id === matchedShift?.examId
                      );
                      const catSubjects = (matchedCat?.subjects || [])
                        .filter((s) => s.isActive)
                        .map((s) => s.name);
                      setQForm((p) => ({
                        ...p,
                        shiftId: nextShiftId,
                        subject:
                          catSubjects.length > 0 && !catSubjects.includes(p.subject)
                            ? catSubjects[0]
                            : p.subject,
                        positiveMarks: matchedShift
                          ? String(matchedShift.positiveMarks)
                          : p.positiveMarks,
                        negativeMarks: matchedShift
                          ? String(matchedShift.negativeMarks)
                          : p.negativeMarks,
                      }));
                    }}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2.5 outline-none focus:border-indigo-500"
                  >
                    <option value="">Select Examination...</option>
                    {exams.map((ex) => (
                      <option key={ex.id} value={ex.id} disabled={Boolean(ex.isLocked)}>
                        {ex.category} — {ex.name} ({ex.year}, {ex.status}
                        {ex.hasAttempts ? ", Locked: Has Attempts" : ex.status === "PUBLISHED" ? ", Locked: Published" : ""})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-4">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Subject
                  </label>
                  <select
                    value={qForm.subject}
                    onChange={(e) => setQForm((p) => ({ ...p, subject: e.target.value }))}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-indigo-500"
                  >
                    {(() => {
                      const shiftExamId = exams.find((sh) => sh.id === qForm.shiftId)?.examId;
                      const examSubs = (
                        catalogExams.find((cx) => cx.id === shiftExamId)?.subjects || []
                      )
                        .filter((sub) => sub.isActive)
                        .map((sub) => sub.name);
                      const list =
                        examSubs.length > 0
                          ? Array.from(
                              new Set([
                                ...examSubs,
                                ...(qForm.subject ? [qForm.subject] : []),
                              ])
                            )
                          : Array.from(
                              new Set([
                                ...SUBJECT_OPTIONS,
                                ...(qForm.subject ? [qForm.subject] : []),
                              ])
                            );
                      return list.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ));
                    })()}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Topic
                  </label>
                  <input
                    required
                    type="text"
                    placeholder="e.g. Kinematics"
                    value={qForm.topic}
                    onChange={(e) => setQForm((p) => ({ ...p, topic: e.target.value }))}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Difficulty
                  </label>
                  <select
                    value={qForm.difficulty}
                    onChange={(e) =>
                      setQForm((p) => ({ ...p, difficulty: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-indigo-500"
                  >
                    <option value="Easy">Easy</option>
                    <option value="Medium">Medium</option>
                    <option value="Hard">Hard</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Type
                  </label>
                  <select
                    value={qForm.questionType}
                    onChange={(e) => {
                      const nextType = e.target.value;
                      setQForm((p) => ({
                        ...p,
                        questionType: nextType,
                        ...(nextType === "NUMERICAL"
                          ? {
                              optionA: "",
                              optionB: "",
                              optionC: "",
                              optionD: "",
                              correctOption:
                                ["A", "B", "C", "D"].includes(p.correctOption.toUpperCase())
                                  ? ""
                                  : p.correctOption,
                            }
                          : {
                              correctOption: ["A", "B", "C", "D"].includes(
                                p.correctOption.toUpperCase()
                              )
                                ? p.correctOption.toUpperCase()
                                : "A",
                            }),
                      }));
                    }}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-indigo-500"
                  >
                    <option value="MCQ">MCQ</option>
                    <option value="NUMERICAL">NUMERICAL</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Question Statement (Supports LaTeX `$...$` and `$$...$$`)
                </label>
                <textarea
                  required
                  rows={3}
                  placeholder="Enter full question statement..."
                  value={qForm.questionText}
                  onChange={(e) =>
                    setQForm((p) => ({ ...p, questionText: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-200 p-3 outline-none focus:border-indigo-500"
                />
              </div>

              {qForm.questionType === "MCQ" ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  {(["A", "B", "C", "D"] as const).map((opt) => {
                    const key = `option${opt}` as
                      | "optionA"
                      | "optionB"
                      | "optionC"
                      | "optionD";
                    return (
                      <div key={opt}>
                        <label className="mb-1 block text-xs font-bold text-slate-600">
                          Option {opt}
                        </label>
                        <input
                          required
                          type="text"
                          value={qForm[key]}
                          onChange={(e) =>
                            setQForm((p) => ({ ...p, [key]: e.target.value }))
                          }
                          className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-indigo-500"
                        />
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="rounded-xl border border-indigo-100 bg-indigo-50/60 px-3.5 py-2.5 text-xs text-indigo-900">
                  Numerical answer questions accept a finite numeric answer only and do not contain MCQ options A–D.
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Correct Answer
                  </label>
                  {qForm.questionType === "MCQ" ? (
                    <select
                      value={qForm.correctOption}
                      onChange={(e) =>
                        setQForm((p) => ({ ...p, correctOption: e.target.value }))
                      }
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-indigo-500"
                    >
                      <option value="A">Option A</option>
                      <option value="B">Option B</option>
                      <option value="C">Option C</option>
                      <option value="D">Option D</option>
                    </select>
                  ) : (
                    <input
                      required
                      type="text"
                      placeholder="Numeric answer"
                      value={qForm.correctOption}
                      onChange={(e) =>
                        setQForm((p) => ({ ...p, correctOption: e.target.value }))
                      }
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-indigo-500"
                    />
                  )}
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Positive Marks
                  </label>
                  <input
                    required
                    type="number"
                    step="0.01"
                    min={0}
                    value={qForm.positiveMarks}
                    onChange={(e) =>
                      setQForm((p) => ({ ...p, positiveMarks: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Negative Marks
                  </label>
                  <input
                    required
                    type="number"
                    step="0.01"
                    max={0}
                    value={qForm.negativeMarks}
                    onChange={(e) =>
                      setQForm((p) => ({ ...p, negativeMarks: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Detailed Explanation (Shown after submission)
                </label>
                <textarea
                  rows={2}
                  placeholder="Step-by-step solution explanation..."
                  value={qForm.explanation}
                  onChange={(e) =>
                    setQForm((p) => ({ ...p, explanation: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-200 p-3 outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Optional Image URL
                </label>
                <input
                  type="url"
                  placeholder="https://..."
                  value={qForm.imageUrl}
                  onChange={(e) => setQForm((p) => ({ ...p, imageUrl: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-indigo-500"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setQuestionModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={questionSubmitting}
                  className="rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-60"
                >
                  {questionSubmitting
                    ? "Saving..."
                    : editingQuestion
                    ? "Update Question"
                    : "Save Question"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= PREVIEW QUESTION MODAL ================= */}
      {previewQuestion && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-bold">
                <span className="rounded-lg bg-indigo-50 px-2.5 py-1 text-indigo-700">
                  {previewQuestion.subject}
                </span>
                <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-slate-700">
                  {previewQuestion.topic}
                </span>
                <span className="rounded-lg bg-amber-50 px-2.5 py-1 text-amber-700">
                  {previewQuestion.difficulty}
                </span>
              </div>
              <button
                onClick={() => setPreviewQuestion(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="text-base font-bold text-slate-900 leading-relaxed whitespace-pre-line">
              <LatexRenderer text={previewQuestion.questionText} />
            </div>
            {getSafeImageSrc(previewQuestion.imageUrl, true) && (
              <img
                src={getSafeImageSrc(previewQuestion.imageUrl, true)!}
                alt="Question diagram"
                className="mt-3 max-h-56 rounded-xl border border-slate-200 object-contain"
              />
            )}

            {String(previewQuestion.questionType || "MCQ").toUpperCase() === "NUMERICAL" ? (
              <div className="mt-4 rounded-2xl border border-emerald-300 bg-emerald-50 p-4">
                <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                  Numerical Answer Key
                </p>
                <p className="mt-1 font-mono text-xl font-black text-emerald-900">
                  {previewQuestion.correctOption}
                </p>
              </div>
            ) : (
              <div className="mt-4 space-y-2">
                {(["A", "B", "C", "D"] as const).map((opt) => {
                  const val = previewQuestion[`option${opt}`];
                  const isCorrect = previewQuestion.correctOption === opt;
                  return (
                    <div
                      key={opt}
                      className={`rounded-xl border px-4 py-2.5 text-sm ${
                        isCorrect
                          ? "border-emerald-300 bg-emerald-50 font-bold text-emerald-900"
                          : "border-slate-200 bg-slate-50 text-slate-700"
                      }`}
                    >
                      <span className="mr-2 font-black">{opt}.</span>
                      <LatexRenderer text={val || ""} />
                      {isCorrect && (
                        <span className="ml-2 text-xs font-bold text-emerald-700">
                          (Correct)
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {previewQuestion.explanation && (
              <div className="mt-4 rounded-xl border border-indigo-100 bg-indigo-50/60 p-4 text-xs text-slate-700 leading-relaxed whitespace-pre-line">
                <p className="font-bold text-indigo-800">Explanation:</p>
                <div className="mt-1">
                  <LatexRenderer text={previewQuestion.explanation} />
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================= DELETE CONFIRM MODAL ================= */}
      {deleteTargetQuestion && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
            <h3 className="text-lg font-black text-slate-900">Confirm Question Deletion</h3>
            <p className="mt-2 text-xs text-slate-600">
              Are you sure you want to permanently remove this question from the question bank?
            </p>
            <p className="mt-3 rounded-xl bg-slate-50 p-3 text-xs font-semibold text-slate-800">
              {deleteTargetQuestion.questionText}
            </p>
            <div className="mt-5 flex justify-end gap-3">
              <button
                onClick={() => setDeleteTargetQuestion(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmDeleteQuestion}
                disabled={deletingQuestion}
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {deletingQuestion ? "Deleting..." : "Delete Permanently"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= BULK CSV / EXCEL IMPORT MODAL ================= */}
      {importModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl">
            <div className="mb-5 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <FileSpreadsheet className="h-6 w-6 text-indigo-600" />
                <div>
                  <h3 className="text-lg font-black text-slate-900">
                    Bulk CSV / Excel Question Import
                  </h3>
                  <p className="text-xs text-slate-500">
                    Download the sample template, validate every row, and preview before importing.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setImportModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Target Examination Paper
                  </label>
                  <select
                    value={importShiftId}
                    onChange={(e) => {
                      setImportShiftId(e.target.value);
                      setImportPreview(null);
                      setImportConfirmResult(null);
                      setAllowPartialConfirm(false);
                    }}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-500"
                  >
                    <option value="">Select target examination...</option>
                    {exams.map((ex) => (
                      <option key={ex.id} value={ex.id} disabled={Boolean(ex.isLocked)}>
                        {ex.category} — {ex.name} ({ex.year}, {ex.status}
                        {ex.hasAttempts ? ", Locked: Has Attempts" : ex.status === "PUBLISHED" ? ", Locked: Published" : ""})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={() =>
                      downloadQuestionTemplateCsv().catch((err) =>
                        notify("error", err.message)
                      )
                    }
                    className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-xs font-bold text-indigo-700 hover:bg-indigo-100"
                  >
                    <Download className="h-4 w-4" />
                    Download Sample CSV Template
                  </button>
                </div>
              </div>

              <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-4">
                <label className="mb-2 block text-xs font-bold text-slate-700">
                  Upload .CSV or .XLSX File (max 1 MB, 500 rows)
                </label>
                <input
                  type="file"
                  accept=".csv,.xlsx"
                  onChange={handleFileUpload}
                  className="block w-full text-xs text-slate-600 file:mr-4 file:rounded-xl file:border-0 file:bg-indigo-600 file:px-4 file:py-2 file:text-xs file:font-bold file:text-white hover:file:bg-indigo-700"
                />
                {importFileName && (
                  <p className="mt-2 text-xs font-semibold text-indigo-700">
                    Loaded file: {importFileName}
                    {importParsedRows
                      ? ` (${importParsedRows.length} Excel rows parsed)`
                      : ""}
                  </p>
                )}

                {!importParsedRows && (
                  <div className="mt-3">
                    <label className="mb-1 block text-[11px] font-bold text-slate-500">
                      Or paste CSV content directly
                    </label>
                    <textarea
                      rows={4}
                      value={importCsvText}
                      onChange={(e) => {
                        setImportCsvText(e.target.value);
                        setImportPreview(null);
                      }}
                      placeholder="questionText,subject,topic,difficulty,questionType,optionA,optionB,optionC,optionD,correctOption,explanation,positiveMarks,negativeMarks,imageUrl"
                      className="w-full rounded-xl border border-slate-200 bg-white p-2.5 font-mono text-xs outline-none focus:border-indigo-500"
                    />
                  </div>
                )}
              </div>

              {(importPreview?.isLocked || exams.find((x) => x.id === importShiftId)?.isLocked) && (
                <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-xs font-semibold text-amber-900">
                  {importPreview?.lockError ||
                    "This examination paper is published or has student attempts and cannot receive bulk imports. Use Duplicate as Draft on the paper first."}
                </div>
              )}

              {importPreview && importPreview.invalidCount > 0 && !importPreview.isLocked && (
                <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900 space-y-2">
                  <p className="font-bold">
                    {importPreview.invalidCount} invalid or duplicate row(s) detected. By default, all rows must be valid before importing.
                  </p>
                  {importPreview.validCount > 0 && (
                    <label className="flex items-start gap-2 font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={allowPartialConfirm}
                        onChange={(e) => setAllowPartialConfirm(e.target.checked)}
                        className="mt-0.5"
                      />
                      <span>
                        Explicitly skip {importPreview.invalidCount} invalid/duplicate row(s) and import only the {importPreview.validCount} valid row(s)
                      </span>
                    </label>
                  )}
                </div>
              )}

              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={handlePreviewImport}
                  disabled={importLoading}
                  className="rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  {importLoading ? "Validating..." : "Validate & Preview Rows"}
                </button>
                {importPreview &&
                  importPreview.validCount > 0 &&
                  !importPreview.isLocked &&
                  (importPreview.invalidCount === 0 || allowPartialConfirm) && (
                    <button
                      type="button"
                      onClick={handleConfirmImport}
                      disabled={importLoading}
                      className="rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
                    >
                      {importLoading
                        ? "Importing..."
                        : importPreview.invalidCount > 0
                        ? `Confirm Partial Import (${importPreview.validCount} Valid Rows)`
                        : `Confirm Import (${importPreview.validCount} Valid Rows)`}
                    </button>
                  )}
              </div>

              {importConfirmResult && (
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900">
                  <p className="font-black">{importConfirmResult.message}</p>
                  <p className="mt-1">
                    Imported: <strong>{importConfirmResult.importedCount}</strong> • Failed:{" "}
                    <strong>{importConfirmResult.failedCount}</strong> • Duplicates:{" "}
                    <strong>{importConfirmResult.duplicateCount}</strong>
                  </p>
                </div>
              )}

              {importPreview && (
                <div className="space-y-3">
                  <div className="flex flex-wrap gap-3 text-xs font-bold">
                    <span className="rounded-lg bg-slate-100 px-3 py-1.5 text-slate-800">
                      Total Rows: {importPreview.totalRows}
                    </span>
                    <span className="rounded-lg bg-emerald-100 px-3 py-1.5 text-emerald-800">
                      Valid: {importPreview.validCount}
                    </span>
                    <span className="rounded-lg bg-rose-100 px-3 py-1.5 text-rose-800">
                      Invalid / Rejected: {importPreview.invalidCount}
                    </span>
                    <span className="rounded-lg bg-amber-100 px-3 py-1.5 text-amber-800">
                      Duplicates: {importPreview.duplicateCount}
                    </span>
                  </div>

                  <div className="max-h-64 overflow-y-auto rounded-2xl border border-slate-200">
                    <table className="w-full text-left text-xs">
                      <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 font-bold text-slate-600">
                        <tr>
                          <th className="px-3 py-2">Row</th>
                          <th className="px-3 py-2">Status</th>
                          <th className="px-3 py-2">Subject / Topic</th>
                          <th className="px-3 py-2">Question</th>
                          <th className="px-3 py-2">Validation Details</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {importPreview.previewRows.map((row) => (
                          <tr
                            key={row.rowNumber}
                            className={row.valid ? "bg-white" : "bg-rose-50/50"}
                          >
                            <td className="px-3 py-2 font-bold">#{row.rowNumber}</td>
                            <td className="px-3 py-2">
                              {row.valid ? (
                                <span className="rounded bg-emerald-100 px-2 py-0.5 font-bold text-emerald-700">
                                  VALID
                                </span>
                              ) : row.isDuplicate ? (
                                <span className="rounded bg-amber-100 px-2 py-0.5 font-bold text-amber-800">
                                  DUPLICATE
                                </span>
                              ) : (
                                <span className="rounded bg-rose-100 px-2 py-0.5 font-bold text-rose-700">
                                  INVALID
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-2">
                              {row.data.subject || "—"} / {row.data.topic || "—"}
                            </td>
                            <td className="px-3 py-2 max-w-xs truncate">
                              {row.data.questionText || "(missing)"}
                            </td>
                            <td className="px-3 py-2 text-rose-700">
                              {row.errors.length > 0 ? row.errors.join("; ") : "Ready to import"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================= ADD / EDIT CATEGORY MODAL ================= */}
      {catModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-black text-slate-900">
                {editingCategory ? "Edit Exam Category" : "Add Exam Category"}
              </h3>
              <button
                onClick={() => setCatModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveCategory} className="space-y-4 text-sm">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Category Name
                </label>
                <input
                  required
                  type="text"
                  placeholder="e.g. Medical / Management"
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Description
                </label>
                <input
                  type="text"
                  placeholder="Short description..."
                  value={newCategoryDesc}
                  onChange={(e) => setNewCategoryDesc(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 outline-none focus:border-indigo-500"
                />
              </div>
              {editingCategory && (
                <label className="flex items-center gap-2 text-xs font-bold text-slate-700">
                  <input
                    type="checkbox"
                    checked={newCategoryActive}
                    onChange={(e) => setNewCategoryActive(e.target.checked)}
                  />
                  <span>Category is Active (visible in student catalogue)</span>
                </label>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCatModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={catSubmitting}
                  className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-60"
                >
                  {catSubmitting
                    ? "Saving..."
                    : editingCategory
                    ? "Save Category"
                    : "Create Category"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= ADD / EDIT CATALOG EXAM MODAL ================= */}
      {catalogExamModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-black text-slate-900">
                {editingCatalogExam ? "Edit Exam in Catalogue" : "Add New Exam"}
              </h3>
              <button
                onClick={() => setCatalogExamModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveCatalogExam} className="space-y-4 text-sm">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Category
                </label>
                <select
                  required
                  value={catalogExamForm.categoryId}
                  onChange={(e) =>
                    setCatalogExamForm((p) => ({ ...p, categoryId: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 outline-none focus:border-indigo-500"
                >
                  <option value="">Select category...</option>
                  {adminCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Internal Exam Name
                  </label>
                  <input
                    required
                    type="text"
                    placeholder="e.g. RRB JE"
                    value={catalogExamForm.name}
                    onChange={(e) =>
                      setCatalogExamForm((p) => ({ ...p, name: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2.5 outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Display Name
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. RRB JE CBT"
                    value={catalogExamForm.displayName}
                    onChange={(e) =>
                      setCatalogExamForm((p) => ({
                        ...p,
                        displayName: e.target.value,
                      }))
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2.5 outline-none focus:border-indigo-500"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Description
                </label>
                <input
                  type="text"
                  placeholder="Exam overview..."
                  value={catalogExamForm.description}
                  onChange={(e) =>
                    setCatalogExamForm((p) => ({ ...p, description: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 outline-none focus:border-indigo-500"
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Default Duration (m)
                  </label>
                  <input
                    required
                    type="number"
                    min={5}
                    max={360}
                    value={catalogExamForm.defaultDurationMinutes}
                    onChange={(e) =>
                      setCatalogExamForm((p) => ({
                        ...p,
                        defaultDurationMinutes: e.target.value,
                      }))
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Default (+)
                  </label>
                  <input
                    required
                    type="number"
                    step="0.05"
                    value={catalogExamForm.defaultPositiveMarks}
                    onChange={(e) =>
                      setCatalogExamForm((p) => ({
                        ...p,
                        defaultPositiveMarks: e.target.value,
                      }))
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Default (-)
                  </label>
                  <input
                    required
                    type="number"
                    step="0.05"
                    max={0}
                    value={catalogExamForm.defaultNegativeMarks}
                    onChange={(e) =>
                      setCatalogExamForm((p) => ({
                        ...p,
                        defaultNegativeMarks: e.target.value,
                      }))
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-indigo-500"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs font-bold text-slate-700">
                <input
                  type="checkbox"
                  checked={catalogExamForm.isActive}
                  onChange={(e) =>
                    setCatalogExamForm((p) => ({ ...p, isActive: e.target.checked }))
                  }
                />
                <span>Exam is Active and visible in student hub</span>
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCatalogExamModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={catalogExamSubmitting}
                  className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700"
                >
                  {catalogExamSubmitting
                    ? "Saving..."
                    : editingCatalogExam
                    ? "Update Exam"
                    : "Create Exam"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MANAGE SUBJECTS & CHAPTERS MODAL ================= */}
      {syllabusExam && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-black text-slate-900">
                  Manage Subjects & Chapters — {syllabusExam.displayName}
                </h3>
                <p className="text-xs text-slate-500">
                  Configure syllabus subjects and chapters for Subject-Wise & Chapter-Wise tests.
                </p>
              </div>
              <button
                onClick={() => setSyllabusExamId(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleAddSubject} className="mb-5 flex gap-2">
              <input
                type="text"
                placeholder="New subject name (e.g. Thermodynamics)..."
                value={newSubjectName}
                onChange={(e) => setNewSubjectName(e.target.value)}
                className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
              />
              <button
                type="submit"
                className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700"
              >
                Add Subject
              </button>
            </form>

            {syllabusExam.subjects.length > 0 && (
              <form
                onSubmit={handleAddChapter}
                className="mb-5 flex flex-wrap gap-2 rounded-2xl border border-slate-100 bg-slate-50 p-3"
              >
                <select
                  value={newChapterTargetSubId}
                  onChange={(e) => setNewChapterTargetSubId(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold outline-none"
                >
                  <option value="">Select Subject...</option>
                  {syllabusExam.subjects.map((sub) => (
                    <option key={sub.id} value={sub.id}>
                      {sub.name}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  placeholder="New chapter name..."
                  value={newChapterName}
                  onChange={(e) => setNewChapterName(e.target.value)}
                  className="flex-1 min-w-48 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-indigo-500"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800"
                >
                  Add Chapter
                </button>
              </form>
            )}

            <div className="space-y-3">
              {syllabusExam.subjects.map((sub) => (
                <div
                  key={sub.id}
                  className={`rounded-2xl border p-4 space-y-2 ${
                    sub.isActive ? "border-slate-200 bg-white" : "border-slate-200 bg-slate-50/70"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {editingSubjectId === sub.id ? (
                      <div className="flex items-center gap-2 flex-1">
                        <input
                          type="text"
                          value={editingSubjectName}
                          onChange={(e) => setEditingSubjectName(e.target.value)}
                          className="flex-1 rounded-lg border border-indigo-300 px-2.5 py-1 text-sm font-semibold outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => handleRenameSubject(sub.id)}
                          className="rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-bold text-white"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingSubjectId(null);
                            setEditingSubjectName("");
                          }}
                          className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-bold text-slate-600"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        <p
                          className={`font-bold text-sm ${
                            sub.isActive ? "text-slate-900" : "text-slate-400 line-through"
                          }`}
                        >
                          {sub.name}
                        </p>
                        {!sub.isActive && (
                          <span className="rounded bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                            Inactive
                          </span>
                        )}
                      </div>
                    )}
                    <div className="flex items-center gap-3 text-xs font-bold">
                      {editingSubjectId !== sub.id && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingSubjectId(sub.id);
                            setEditingSubjectName(sub.name);
                          }}
                          className="text-indigo-600 hover:underline"
                        >
                          Rename
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleToggleSubjectActive(sub.id, sub.isActive)}
                        className="text-amber-700 hover:underline"
                      >
                        {sub.isActive ? "Deactivate" : "Activate"}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          deleteAdminExamSubject(sub.id)
                            .then((res) => {
                              notify("success", res.message || "Subject removed.");
                              return loadAllCoreData();
                            })
                            .catch((err) => notify("error", err.message))
                        }
                        className="text-rose-600 hover:underline"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                  {sub.chapters.length === 0 ? (
                    <p className="text-xs text-slate-400">No chapters yet.</p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {sub.chapters.map((ch) => (
                        <span
                          key={ch.id}
                          className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold ${
                            ch.isActive
                              ? "bg-slate-100 text-slate-700"
                              : "bg-slate-100/60 text-slate-400"
                          }`}
                        >
                          {editingChapterId === ch.id ? (
                            <>
                              <input
                                type="text"
                                value={editingChapterName}
                                onChange={(e) => setEditingChapterName(e.target.value)}
                                className="w-32 rounded border border-indigo-300 bg-white px-1.5 py-0.5 text-xs outline-none"
                              />
                              <button
                                type="button"
                                onClick={() => handleRenameChapter(ch.id)}
                                className="text-emerald-600 hover:text-emerald-700"
                                title="Save chapter name"
                              >
                                <Check className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingChapterId(null);
                                  setEditingChapterName("");
                                }}
                                className="text-slate-400 hover:text-slate-700"
                                title="Cancel"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </>
                          ) : (
                            <>
                              <span className={ch.isActive ? "" : "line-through"}>
                                {ch.name}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingChapterId(ch.id);
                                  setEditingChapterName(ch.name);
                                }}
                                title="Rename chapter"
                                className="text-slate-400 hover:text-indigo-600"
                              >
                                <Edit3 className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleToggleChapterActive(ch.id, ch.isActive)}
                                title={ch.isActive ? "Deactivate chapter" : "Activate chapter"}
                                className={
                                  ch.isActive
                                    ? "text-amber-500 hover:text-amber-700"
                                    : "text-emerald-600 hover:text-emerald-700"
                                }
                              >
                                <Power className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  deleteAdminExamChapter(ch.id)
                                    .then((res) => {
                                      notify("success", res.message || "Chapter removed.");
                                      return loadAllCoreData();
                                    })
                                    .catch((err) => notify("error", err.message))
                                }
                                title="Remove chapter"
                                className="text-slate-400 hover:text-rose-600"
                              >
                                ×
                              </button>
                            </>
                          )}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ================= DUPLICATE PAPER AS DRAFT MODAL ================= */}
      {dupTargetExam && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-black text-slate-900">Duplicate Paper as Draft</h3>
              <button
                type="button"
                disabled={dupSubmitting}
                onClick={() => setDupTargetExam(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="text-xs text-slate-600">
              Creates a fresh <strong>DRAFT</strong> copy of{" "}
              <strong>{dupTargetExam.name}</strong> with all{" "}
              <strong>{dupTargetExam.questionCount}</strong> question(s) and marking rules. Student attempts, scores, bookmarks, and revision logs are never copied.
            </p>
            <form onSubmit={handleConfirmDuplicateExam} className="mt-4 space-y-4 text-sm">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  New Paper Title (Unique within {dupTargetExam.category})
                </label>
                <input
                  required
                  type="text"
                  minLength={2}
                  value={dupName}
                  onChange={(e) => setDupName(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 outline-none focus:border-indigo-500"
                />
              </div>
              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  disabled={dupSubmitting}
                  onClick={() => setDupTargetExam(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={dupSubmitting}
                  className="rounded-xl bg-indigo-600 px-5 py-2 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-60"
                >
                  {dupSubmitting ? "Duplicating..." : "Create Draft Copy"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= PUBLISH READINESS MODAL ================= */}
      {publishTargetExam && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-black text-slate-900">
                  Publishing Readiness Check
                </h3>
                <p className="text-xs text-slate-500">
                  {publishTargetExam.category} — {publishTargetExam.name}
                </p>
              </div>
              <button
                type="button"
                disabled={publishingExam}
                onClick={() => setPublishTargetExam(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {publishLoading || !publishReadiness ? (
              <div className="flex items-center gap-3 py-8 text-sm text-slate-600">
                <RefreshCw className="h-4 w-4 animate-spin text-indigo-600" />
                <span>Validating paper questions and marking rules...</span>
              </div>
            ) : (
              <div className="space-y-4 text-xs">
                <div className="grid grid-cols-3 gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-3 text-center">
                  <div>
                    <p className="text-[11px] font-bold text-slate-500">Questions</p>
                    <p className="text-base font-black text-slate-900">
                      {publishReadiness.questionCount}
                    </p>
                    <p className="text-[10px] text-slate-500">
                      {publishReadiness.mcqCount} MCQ • {publishReadiness.numericalCount} Num
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-bold text-slate-500">Configured Max</p>
                    <p className="text-base font-black text-slate-900">
                      {publishReadiness.configuredMaxMarks}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-bold text-slate-500">Calculated Total</p>
                    <p
                      className={`text-base font-black ${
                        Math.abs(
                          publishReadiness.calculatedMaxMarks -
                            publishReadiness.configuredMaxMarks
                        ) < 0.01
                          ? "text-emerald-700"
                          : "text-rose-600"
                      }`}
                    >
                      {publishReadiness.calculatedMaxMarks}
                    </p>
                  </div>
                </div>

                <div className="space-y-2">
                  {publishReadiness.checks.map((chk) => (
                    <div
                      key={chk.key}
                      className={`flex items-start gap-2.5 rounded-xl border p-3 ${
                        chk.passed
                          ? "border-emerald-200 bg-emerald-50/70 text-emerald-900"
                          : "border-rose-200 bg-rose-50 text-rose-900"
                      }`}
                    >
                      {chk.passed ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 mt-0.5" />
                      ) : (
                        <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600 mt-0.5" />
                      )}
                      <div>
                        <p className="font-bold">{chk.label}</p>
                        <p className="opacity-85">{chk.detail}</p>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    disabled={publishingExam}
                    onClick={() => setPublishTargetExam(null)}
                    className="rounded-xl border border-slate-200 px-4 py-2 font-bold text-slate-700 hover:bg-slate-50"
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    disabled={!publishReadiness.ready || publishingExam}
                    onClick={handleConfirmPublishExam}
                    className="rounded-xl bg-emerald-600 px-5 py-2 font-bold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {publishingExam ? "Publishing..." : "Confirm & Publish Paper"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
      {/* ================= ROLE TRANSITION CONFIRMATION MODAL ================= */}
      {roleActionModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-black text-slate-900">
                {roleActionModal.action === "promote"
                  ? "Confirm Admin Promotion"
                  : "Confirm Revoke Admin Access"}
              </h3>
              <button
                type="button"
                disabled={roleActionSubmitting}
                onClick={() => setRoleActionModal(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs">
              <p>
                <span className="font-bold text-slate-600">Account:</span>{" "}
                <span className="font-bold text-slate-900">
                  {roleActionModal.user.fullName}
                </span>{" "}
                ({roleActionModal.user.email})
              </p>
              <p>
                <span className="font-bold text-slate-600">Role Change:</span>{" "}
                <span className="font-mono font-bold text-indigo-700">
                  {roleActionModal.action === "promote"
                    ? "STUDENT -> ADMIN"
                    : "ADMIN -> STUDENT"}
                </span>
              </p>
              <p className="text-slate-600">
                All existing login sessions for this user will be immediately invalidated,
                and an entry will be saved in the audit log.
              </p>
            </div>

            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                disabled={roleActionSubmitting}
                onClick={() => setRoleActionModal(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={roleActionSubmitting}
                onClick={handleConfirmRoleTransition}
                className={`rounded-xl px-5 py-2 text-xs font-bold text-white disabled:opacity-60 ${
                  roleActionModal.action === "promote"
                    ? "bg-indigo-600 hover:bg-indigo-700"
                    : "bg-rose-600 hover:bg-rose-700"
                }`}
              >
                {roleActionSubmitting
                  ? "Applying..."
                  : roleActionModal.action === "promote"
                  ? "Promote to Admin"
                  : "Revoke Admin Access"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
