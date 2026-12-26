import { apiRequest, getAuthToken, type PaginationMeta } from "./apiClient";

export type PaperTestType =
  | "FULL_LENGTH"
  | "SECTIONAL"
  | "SUBJECT_WISE"
  | "CHAPTER_WISE"
  | "PREVIOUS_YEAR";

export type PaperAttemptStatus = "NOT_ATTEMPTED" | "IN_PROGRESS" | "SUBMITTED";

export const TEST_TYPE_LABELS: Record<PaperTestType, string> = {
  FULL_LENGTH: "Full-Length Mock Tests",
  SECTIONAL: "Sectional Tests",
  SUBJECT_WISE: "Subject-Wise Tests",
  CHAPTER_WISE: "Chapter-Wise Tests",
  PREVIOUS_YEAR: "Previous-Year Papers",
};

export interface CatalogExamSummary {
  id: string;
  name: string;
  displayName: string;
  slug: string;
  description: string;
  categoryId: string;
  categoryName: string;
  categorySlug: string;
  defaultDurationMinutes: number;
  defaultPositiveMarks: number;
  defaultNegativeMarks: number;
  subjectCount: number;
  publishedPapersCount: number;
  totalPublishedQuestions: number;
  testTypeCounts: Record<PaperTestType, number>;
  isAvailable: boolean;
}

export interface CatalogCategoryGroup {
  id: string;
  name: string;
  slug: string;
  description: string;
  examCount: number;
  availableExamsCount: number;
  exams: CatalogExamSummary[];
}

export interface ExamChapterDetail {
  id: string;
  examId: string;
  subjectId: string;
  name: string;
  orderIndex: number;
  isActive: boolean;
}

export interface ExamSubjectDetail {
  id: string;
  examId: string;
  name: string;
  orderIndex: number;
  isActive: boolean;
  chapters: ExamChapterDetail[];
}

export interface PublishedPaperSummary {
  id: string;
  name: string;
  date: string;
  year: number;
  session: string;
  testType: PaperTestType;
  subjectId: string | null;
  subjectName: string | null;
  chapterId: string | null;
  chapterName: string | null;
  durationMinutes: number;
  maxMarks: number;
  positiveMarks: number;
  negativeMarks: number;
  source: string;
  questionCount: number;
  attemptStatus?: PaperAttemptStatus | null;
  activeAttemptId?: string | null;
  remainingSeconds?: number | null;
  latestSubmittedAttemptId?: string | null;
  latestScore?: number | null;
  submittedCount?: number;
}

export interface ExamDashboardDetail {
  id: string;
  name: string;
  displayName: string;
  slug: string;
  description: string;
  category: {
    id: string;
    name: string;
    slug: string;
  } | null;
  defaultDurationMinutes: number;
  defaultPositiveMarks: number;
  defaultNegativeMarks: number;
  subjects: ExamSubjectDetail[];
  publishedPapers: PublishedPaperSummary[];
  totalPublishedPapers?: number;
  countsByMode?: Record<PaperTestType, number>;
  availableYears?: number[];
  availableSessions?: string[];
  completionStats?: {
    totalPublishedPapers: number;
    completedPapersCount: number;
    completionPercentage: number;
  };
  pagination?: PaginationMeta | null;
  isAvailable: boolean;
}

export function fetchExamCatalog(params?: {
  search?: string;
  category?: string;
  onlyAvailable?: boolean;
}) {
  const qs = new URLSearchParams();
  if (params?.search?.trim()) qs.set("search", params.search.trim());
  if (params?.category && params.category !== "all") {
    qs.set("category", params.category);
  }
  if (params?.onlyAvailable) qs.set("onlyAvailable", "true");
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return apiRequest<{
    categories: CatalogCategoryGroup[];
    totalCategories: number;
    totalExams: number;
    availableExamsCount: number;
  }>(`/api/exams/catalog${suffix}`);
}

export function fetchExamBySlug(
  slug: string,
  params?: {
    search?: string;
    testType?: PaperTestType | "";
    year?: number | "";
    session?: string;
    subjectId?: string;
    chapterId?: string;
    attemptStatus?: PaperAttemptStatus | "";
    page?: number;
    limit?: number;
  }
) {
  const qs = new URLSearchParams();
  if (params?.search?.trim()) qs.set("search", params.search.trim());
  if (params?.testType) qs.set("testType", params.testType);
  if (params?.year) qs.set("year", String(params.year));
  if (params?.session) qs.set("session", params.session);
  if (params?.subjectId) qs.set("subjectId", params.subjectId);
  if (params?.chapterId) qs.set("chapterId", params.chapterId);
  if (params?.attemptStatus) qs.set("attemptStatus", params.attemptStatus);
  if (params?.page) qs.set("page", String(params.page));
  if (params?.limit) qs.set("limit", String(params.limit));
  const suffix = qs.toString() ? `?${qs.toString()}` : "";

  return apiRequest<{ exam: ExamDashboardDetail }>(
    `/api/exams/by-slug/${encodeURIComponent(slug)}${suffix}`,
    {
      auth: Boolean(getAuthToken()),
    }
  );
}
