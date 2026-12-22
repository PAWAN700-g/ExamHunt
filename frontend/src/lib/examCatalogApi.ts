import { apiRequest } from "./apiClient";

export type PaperTestType =
  | "FULL_LENGTH"
  | "SECTIONAL"
  | "SUBJECT_WISE"
  | "CHAPTER_WISE"
  | "PREVIOUS_YEAR";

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

export function fetchExamBySlug(slug: string) {
  return apiRequest<{ exam: ExamDashboardDetail }>(
    `/api/exams/by-slug/${encodeURIComponent(slug)}`
  );
}
