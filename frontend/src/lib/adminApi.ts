import { API_BASE, apiRequest, getAuthToken } from "./apiClient";

export type ExamStatus = "DRAFT" | "PUBLISHED" | "ARCHIVED";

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
  name: string;
  date: string;
  year: number;
  session: string;
  durationMinutes: number;
  maxMarks: number;
  positiveMarks: number;
  negativeMarks: number;
  status: ExamStatus;
  source: string;
  questionCount: number;
  attemptCount: number;
  createdAt: string;
  updatedAt: string;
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
  shift?: {
    id: string;
    name: string;
    year: number;
    status?: ExamStatus;
    exam?: { name: string };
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

export function fetchAdminExams() {
  return apiRequest<{ exams: AdminExam[] }>("/api/admin/exams", { auth: true });
}

export function createAdminExam(payload: {
  category: string;
  name: string;
  date: string;
  year: number;
  session: string;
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
    category: string;
    name: string;
    date: string;
    year: number;
    session: string;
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

export function fetchAdminQuestions(params: {
  search?: string;
  subject?: string;
  topic?: string;
  year?: string;
  difficulty?: string;
  shiftId?: string;
}) {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v && v.trim()) qs.set(k, v.trim());
  });
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return apiRequest<{ questions: AdminQuestion[] }>(`/api/admin/questions${suffix}`, {
    auth: true,
  });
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
}) {
  return apiRequest<ImportConfirmResponse>("/api/admin/questions/import/confirm", {
    method: "POST",
    auth: true,
    body: JSON.stringify(payload),
  });
}

export function fetchAdminStudents(search?: string) {
  const qs = search && search.trim() ? `?search=${encodeURIComponent(search.trim())}` : "";
  return apiRequest<{ students: AdminStudent[] }>(`/api/admin/students${qs}`, {
    auth: true,
  });
}

export function fetchAdminResults(params: {
  shiftId?: string;
  examName?: string;
  dateFrom?: string;
  dateTo?: string;
  search?: string;
}) {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v && v.trim()) qs.set(k, v.trim());
  });
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return apiRequest<{ results: AdminResultRecord[] }>(`/api/admin/results${suffix}`, {
    auth: true,
  });
}

export function fetchAdminAuditLogs() {
  return apiRequest<{ logs: AdminAuditLog[] }>("/api/admin/audit-logs", {
    auth: true,
  });
}

export function fetchAdminSettings() {
  return apiRequest<{ settings: AdminSettings }>("/api/admin/settings", {
    auth: true,
  });
}
