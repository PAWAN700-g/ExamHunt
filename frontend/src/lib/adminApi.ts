import {
  API_BASE,
  apiRequest,
  getAuthToken,
  type PaginationMeta,
  type UserRole,
} from "./apiClient";
import type { PaperTestType } from "./examCatalogApi";

export type { PaginationMeta, UserRole };
export type ExamStatus = "DRAFT" | "PUBLISHED" | "ARCHIVED";

export interface RoleCounts {
  SUPER_ADMIN: number;
  ADMIN: number;
  STUDENT: number;
  total: number;
}

export interface AdminManagedUser {
  id: string;
  email: string;
  fullName: string;
  targetExam: string | null;
  role: UserRole;
  isActive: boolean;
  hasPassword: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface RoleAuditDetails {
  actorId?: string;
  actorEmail?: string;
  targetId?: string;
  targetEmail?: string;
  targetName?: string | null;
  previousRole?: UserRole;
  newRole?: UserRole;
  source?: string;
  timestamp?: string;
}

export interface AdminCategory {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  orderIndex: number;
  isActive: boolean;
  examCount: number;
}

export interface AdminCatalogChapter {
  id: string;
  examId: string;
  subjectId: string;
  name: string;
  orderIndex: number;
  isActive: boolean;
}

export interface AdminCatalogSubject {
  id: string;
  examId: string;
  name: string;
  orderIndex: number;
  isActive: boolean;
  chapters: AdminCatalogChapter[];
}

export interface AdminCatalogExam {
  id: string;
  name: string;
  displayName: string;
  slug: string;
  categoryId: string | null;
  categoryName: string;
  description: string;
  isActive: boolean;
  defaultDurationMinutes: number;
  defaultPositiveMarks: number;
  defaultNegativeMarks: number;
  orderIndex: number;
  paperCount: number;
  subjects: AdminCatalogSubject[];
}

export interface AdminOverviewStats {
  totalStudents: number;
  totalExams: number;
  publishedExams: number;
  draftExams: number;
  archivedExams: number;
  totalQuestions: number;
  totalAttempts: number;
}

export interface RecentStudentActivity {
  id: string;
  studentName: string;
  studentEmail: string;
  examName: string;
  shiftName: string;
  status: string;
  score: number;
  maxMarks: number;
  startedAt: string;
  submittedAt: string | null;
}

export interface AdminAuditLog {
  id: string;
  adminId: string;
  adminEmail: string;
  action: string;
  targetType: string;
  targetId: string | null;
  details: Record<string, unknown> | null;
  createdAt: string;
}

export interface AdminExam {
  id: string;
  examId: string;
  category: string;
  examSlug?: string | null;
  categoryName?: string | null;
  name: string;
  date: string;
  year: number;
  session: string;
  testType: PaperTestType;
  subjectId?: string | null;
  subjectName?: string | null;
  chapterId?: string | null;
  chapterName?: string | null;
  durationMinutes: number;
  maxMarks: number;
  calculatedMaxMarks?: number;
  positiveMarks: number;
  negativeMarks: number;
  status: ExamStatus;
  source: string;
  questionCount: number;
  attemptCount: number;
  isLocked?: boolean;
  hasAttempts?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PublishReadinessCheck {
  key: string;
  label: string;
  passed: boolean;
  detail: string;
}

export interface PublishReadinessReport {
  ready: boolean;
  questionCount: number;
  mcqCount: number;
  numericalCount: number;
  invalidQuestionCount: number;
  calculatedMaxMarks: number;
  configuredMaxMarks: number;
  durationMinutes: number;
  checks: PublishReadinessCheck[];
  errors: string[];
  warnings: string[];
}

export interface AdminQuestion {
  id: string;
  shiftId: string;
  subject: string;
  topic: string;
  difficulty: "Easy" | "Medium" | "Hard";
  questionType: "MCQ" | "NUMERICAL";
  questionText: string;
  imageUrl?: string | null;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  correctOption: string;
  explanation?: string | null;
  positiveMarks: number;
  negativeMarks: number;
  createdAt: string;
  isLocked?: boolean;
  lockReason?: string | null;
  shift?: {
    id: string;
    name: string;
    year: number;
    status?: ExamStatus;
    examId?: string;
    attemptCount?: number;
    exam?: { name: string; displayName?: string };
  };
}

export interface ImportPreviewRow {
  rowNumber: number;
  valid: boolean;
  isDuplicate: boolean;
  errors: string[];
  data: {
    questionText: string;
    subject: string;
    topic: string;
    difficulty: string;
    questionType: string;
    optionA: string;
    optionB: string;
    optionC: string;
    optionD: string;
    correctOption: string;
    explanation: string | null;
    positiveMarks: number;
    negativeMarks: number;
    imageUrl: string | null;
  };
}

export interface ImportPreviewResponse {
  totalRows: number;
  validCount: number;
  invalidCount: number;
  duplicateCount: number;
  isLocked?: boolean;
  lockError?: string | null;
  previewRows: ImportPreviewRow[];
}

export interface ImportConfirmResponse {
  message: string;
  importedCount: number;
  failedCount: number;
  duplicateCount: number;
  errors: Array<{
    rowNumber: number;
    isDuplicate: boolean;
    errors: string[];
    questionText: string;
  }>;
}

export interface AdminStudent {
  id: string;
  email: string;
  role: string;
  isActive: boolean;
  createdAt: string;
  fullName: string;
  targetExam: string;
  school: string;
  currentStreak: number;
  longestStreak: number;
  submittedAttemptsCount: number;
}

export interface AdminResultRecord {
  attemptId: string;
  studentName: string;
  studentEmail: string;
  examName: string;
  shiftId: string;
  shiftName: string;
  year: number;
  score: number;
  maxMarks: number;
  correctCount: number | null;
  incorrectCount: number | null;
  unattemptedCount: number | null;
  accuracyPercentage: number | null;
  timeTakenSeconds: number | null;
  submittedAt: string | null;
}

export interface AdminSettings {
  platformName: string;
  environment: string;
  databaseProvider: string;
  cacheMode: string;
  emailServiceConfigured: boolean;
  defaultDurationMinutes: number;
  defaultPositiveMarks: number;
  defaultNegativeMarks: number;
}

export function fetchAdminOverview() {
  return apiRequest<{
    stats: AdminOverviewStats;
    recentActivity: RecentStudentActivity[];
    recentAuditLogs: AdminAuditLog[];
  }>("/api/admin/overview", { auth: true });
}

export function fetchAdminExams(params?: {
  page?: number;
  limit?: number;
  status?: ExamStatus;
  search?: string;
}) {
  const qs = new URLSearchParams();
  if (params?.page) qs.set("page", String(params.page));
  if (params?.limit) qs.set("limit", String(params.limit));
  if (params?.status) qs.set("status", params.status);
  if (params?.search?.trim()) qs.set("search", params.search.trim());
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return apiRequest<{ exams: AdminExam[]; pagination?: PaginationMeta }>(
    `/api/admin/exams${suffix}`,
    { auth: true }
  );
}

export function createAdminExam(payload: {
  examId?: string;
  category?: string;
  name: string;
  date: string;
  year: number;
  session: string;
  testType?: PaperTestType;
  subjectId?: string | null;
  chapterId?: string | null;
  durationMinutes: number;
  maxMarks: number;
  positiveMarks: number;
  negativeMarks: number;
  source?: string;
}) {
  return apiRequest<{ message: string; exam: AdminExam }>("/api/admin/exams", {
    method: "POST",
    auth: true,
    body: JSON.stringify(payload),
  });
}

export function updateAdminExam(
  shiftId: string,
  payload: Partial<{
    examId: string;
    category: string;
    name: string;
    date: string;
    year: number;
    session: string;
    testType: PaperTestType;
    subjectId: string | null;
    chapterId: string | null;
    durationMinutes: number;
    maxMarks: number;
    positiveMarks: number;
    negativeMarks: number;
    source: string;
    status: ExamStatus;
  }>
) {
  return apiRequest<{ message: string; exam: AdminExam }>(
    `/api/admin/exams/${encodeURIComponent(shiftId)}`,
    {
      method: "PATCH",
      auth: true,
      body: JSON.stringify(payload),
    }
  );
}

export function fetchPublishReadiness(shiftId: string) {
  return apiRequest<{
    shiftId: string;
    name: string;
    status: ExamStatus;
    attemptCount: number;
    readiness: PublishReadinessReport;
  }>(`/api/admin/exams/${encodeURIComponent(shiftId)}/publish-readiness`, {
    auth: true,
  });
}

export function duplicateAdminExam(shiftId: string, name?: string) {
  return apiRequest<{ message: string; exam: AdminExam }>(
    `/api/admin/exams/${encodeURIComponent(shiftId)}/duplicate`,
    {
      method: "POST",
      auth: true,
      body: JSON.stringify(name ? { name } : {}),
    }
  );
}

export function fetchAdminQuestions(params: {
  search?: string;
  subject?: string;
  topic?: string;
  year?: string;
  difficulty?: string;
  shiftId?: string;
  page?: number;
  limit?: number;
}) {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (typeof v === "number" && Number.isFinite(v)) qs.set(k, String(v));
    else if (typeof v === "string" && v.trim()) qs.set(k, v.trim());
  });
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return apiRequest<{ questions: AdminQuestion[]; pagination?: PaginationMeta }>(
    `/api/admin/questions${suffix}`,
    { auth: true }
  );
}

export function createAdminQuestion(payload: {
  shiftId: string;
  questionText: string;
  subject: string;
  topic: string;
  difficulty: string;
  questionType: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  correctOption: string;
  explanation?: string;
  positiveMarks: number;
  negativeMarks: number;
  imageUrl?: string;
}) {
  return apiRequest<{ message: string; question: AdminQuestion }>(
    "/api/admin/questions",
    {
      method: "POST",
      auth: true,
      body: JSON.stringify(payload),
    }
  );
}

export function updateAdminQuestion(
  questionId: string,
  payload: Partial<{
    questionText: string;
    subject: string;
    topic: string;
    difficulty: string;
    questionType: string;
    optionA: string;
    optionB: string;
    optionC: string;
    optionD: string;
    correctOption: string;
    explanation: string;
    positiveMarks: number;
    negativeMarks: number;
    imageUrl: string;
  }>
) {
  return apiRequest<{ message: string; question: AdminQuestion }>(
    `/api/admin/questions/${encodeURIComponent(questionId)}`,
    {
      method: "PATCH",
      auth: true,
      body: JSON.stringify(payload),
    }
  );
}

export function deleteAdminQuestion(questionId: string) {
  return apiRequest<{ message: string }>(
    `/api/admin/questions/${encodeURIComponent(questionId)}`,
    {
      method: "DELETE",
      auth: true,
    }
  );
}

export async function downloadQuestionTemplateCsv() {
  const token = getAuthToken();
  const res = await fetch(`${API_BASE}/api/admin/questions/template`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    throw new Error("Failed to download template CSV.");
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "examhunt_question_template.csv";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function previewAdminQuestionImport(payload: {
  shiftId: string;
  csvText?: string;
  rows?: Record<string, unknown>[];
  fileName?: string;
}) {
  return apiRequest<ImportPreviewResponse>("/api/admin/questions/import/preview", {
    method: "POST",
    auth: true,
    body: JSON.stringify(payload),
  });
}

export function confirmAdminQuestionImport(payload: {
  shiftId: string;
  csvText?: string;
  rows?: Record<string, unknown>[];
  fileName?: string;
  allowPartial?: boolean;
}) {
  return apiRequest<ImportConfirmResponse>("/api/admin/questions/import/confirm", {
    method: "POST",
    auth: true,
    body: JSON.stringify(payload),
  });
}

export function fetchAdminStudents(search?: string, page?: number, limit?: number) {
  const qs = new URLSearchParams();
  if (search && search.trim()) qs.set("search", search.trim());
  if (page) qs.set("page", String(page));
  if (limit) qs.set("limit", String(limit));
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return apiRequest<{ students: AdminStudent[]; pagination?: PaginationMeta }>(
    `/api/admin/students${suffix}`,
    { auth: true }
  );
}

export function fetchAdminResults(params: {
  shiftId?: string;
  examName?: string;
  dateFrom?: string;
  dateTo?: string;
  search?: string;
  page?: number;
  limit?: number;
}) {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (typeof v === "number" && Number.isFinite(v)) qs.set(k, String(v));
    else if (typeof v === "string" && v.trim()) qs.set(k, v.trim());
  });
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return apiRequest<{ results: AdminResultRecord[]; pagination?: PaginationMeta }>(
    `/api/admin/results${suffix}`,
    { auth: true }
  );
}

export function fetchAdminAuditLogs(page?: number, limit?: number) {
  const qs = new URLSearchParams();
  if (page) qs.set("page", String(page));
  if (limit) qs.set("limit", String(limit));
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return apiRequest<{ logs: AdminAuditLog[]; pagination?: PaginationMeta }>(
    `/api/admin/audit-logs${suffix}`,
    { auth: true }
  );
}

export function fetchAdminSettings() {
  return apiRequest<{ settings: AdminSettings }>("/api/admin/settings", {
    auth: true,
  });
}

export function fetchAdminCategories() {
  return apiRequest<{ categories: AdminCategory[] }>("/api/admin/categories", {
    auth: true,
  });
}

export function createAdminCategory(payload: {
  name: string;
  description?: string;
  orderIndex?: number;
}) {
  return apiRequest<{ message: string; category: AdminCategory }>(
    "/api/admin/categories",
    {
      method: "POST",
      auth: true,
      body: JSON.stringify(payload),
    }
  );
}

export function updateAdminCategory(
  categoryId: string,
  payload: Partial<{
    name: string;
    description: string;
    orderIndex: number;
    isActive: boolean;
  }>
) {
  return apiRequest<{ message: string; category: AdminCategory }>(
    `/api/admin/categories/${encodeURIComponent(categoryId)}`,
    {
      method: "PATCH",
      auth: true,
      body: JSON.stringify(payload),
    }
  );
}

export function fetchAdminCatalogExams() {
  return apiRequest<{ catalogExams: AdminCatalogExam[] }>(
    "/api/admin/catalog-exams",
    { auth: true }
  );
}

export function createAdminCatalogExam(payload: {
  name: string;
  displayName?: string;
  categoryId: string;
  description?: string;
  defaultDurationMinutes: number;
  defaultPositiveMarks: number;
  defaultNegativeMarks: number;
  isActive?: boolean;
}) {
  return apiRequest<{ message: string; catalogExam: AdminCatalogExam }>(
    "/api/admin/catalog-exams",
    {
      method: "POST",
      auth: true,
      body: JSON.stringify(payload),
    }
  );
}

export function updateAdminCatalogExam(
  examId: string,
  payload: Partial<{
    name: string;
    displayName: string;
    categoryId: string;
    description: string;
    defaultDurationMinutes: number;
    defaultPositiveMarks: number;
    defaultNegativeMarks: number;
    isActive: boolean;
  }>
) {
  return apiRequest<{ message: string; catalogExam: AdminCatalogExam }>(
    `/api/admin/catalog-exams/${encodeURIComponent(examId)}`,
    {
      method: "PATCH",
      auth: true,
      body: JSON.stringify(payload),
    }
  );
}

export function createAdminExamSubject(examId: string, name: string) {
  return apiRequest<{ message: string; subject: AdminCatalogSubject }>(
    `/api/admin/catalog-exams/${encodeURIComponent(examId)}/subjects`,
    {
      method: "POST",
      auth: true,
      body: JSON.stringify({ name }),
    }
  );
}

export function updateAdminExamSubject(
  subjectId: string,
  payload: Partial<{ name: string; isActive: boolean }>
) {
  return apiRequest<{ message: string; subject: AdminCatalogSubject }>(
    `/api/admin/subjects/${encodeURIComponent(subjectId)}`,
    {
      method: "PATCH",
      auth: true,
      body: JSON.stringify(payload),
    }
  );
}

export function deleteAdminExamSubject(subjectId: string) {
  return apiRequest<{ message: string }>(
    `/api/admin/subjects/${encodeURIComponent(subjectId)}`,
    {
      method: "DELETE",
      auth: true,
    }
  );
}

export function createAdminExamChapter(subjectId: string, name: string) {
  return apiRequest<{ message: string; chapter: AdminCatalogChapter }>(
    `/api/admin/subjects/${encodeURIComponent(subjectId)}/chapters`,
    {
      method: "POST",
      auth: true,
      body: JSON.stringify({ name }),
    }
  );
}

export function updateAdminExamChapter(
  chapterId: string,
  payload: Partial<{ name: string; isActive: boolean }>
) {
  return apiRequest<{ message: string; chapter: AdminCatalogChapter }>(
    `/api/admin/chapters/${encodeURIComponent(chapterId)}`,
    {
      method: "PATCH",
      auth: true,
      body: JSON.stringify(payload),
    }
  );
}

export function deleteAdminExamChapter(chapterId: string) {
  return apiRequest<{ message: string }>(
    `/api/admin/chapters/${encodeURIComponent(chapterId)}`,
    {
      method: "DELETE",
      auth: true,
    }
  );
}

// ---------------- Super Admin User & Role Management ----------------
export function fetchSuperAdminList() {
  return apiRequest<{ counts: RoleCounts; admins: AdminManagedUser[] }>(
    "/api/admin/super/admins",
    {
      method: "GET",
      auth: true,
    }
  );
}

export function fetchSuperAdminUsers(params?: {
  search?: string;
  role?: "ALL" | UserRole;
  page?: number;
  limit?: number;
}) {
  const sp = new URLSearchParams();
  if (params?.search) sp.set("search", params.search);
  if (params?.role) sp.set("role", params.role);
  if (params?.page) sp.set("page", String(params.page));
  if (params?.limit) sp.set("limit", String(params.limit));
  const qs = sp.toString() ? `?${sp.toString()}` : "";
  return apiRequest<{
    counts: RoleCounts;
    users: AdminManagedUser[];
    pagination: PaginationMeta;
  }>(`/api/admin/super/users${qs}`, {
    method: "GET",
    auth: true,
  });
}

export function promoteUserToAdmin(userId: string) {
  return apiRequest<{ message: string; user: AdminManagedUser }>(
    `/api/admin/super/users/${encodeURIComponent(userId)}/promote`,
    {
      method: "POST",
      auth: true,
    }
  );
}

export function demoteAdminToStudent(userId: string) {
  return apiRequest<{ message: string; user: AdminManagedUser }>(
    `/api/admin/super/users/${encodeURIComponent(userId)}/demote`,
    {
      method: "POST",
      auth: true,
    }
  );
}

export function fetchRoleAuditLogs(page = 1, limit = 15) {
  return apiRequest<{
    logs: Array<Omit<AdminAuditLog, "details"> & { details: RoleAuditDetails | null }>;
    pagination: PaginationMeta;
  }>(`/api/admin/super/audit-logs?page=${page}&limit=${limit}`, {
    method: "GET",
    auth: true,
  });
}
