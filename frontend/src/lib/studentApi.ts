import { apiRequest, type PaginationMeta } from "./apiClient";
import type {
  PreferredLanguage,
  PreparationLevel,
  TargetExamSummary,
} from "./profileApi";

export interface ActiveAttemptSummary {
  attemptId: string;
  shiftId: string;
  shiftName: string;
  examName: string;
  examSlug: string | null;
  year: number;
  remainingSeconds: number;
}

export interface StudentDashboardOverviewResponse {
  welcome: {
    fullName: string;
    targetExam: string;
    targetExamDate: string | null;
    daysRemaining: number | null;
    activeAttempt: ActiveAttemptSummary | null;
    targetExamSlug: string | null;
    targetExamSlugs?: string[];
    targetExams?: TargetExamSummary[];
    preparationLevel?: PreparationLevel | null;
    dailyStudyMinutes?: number | null;
    preferredLanguage?: PreferredLanguage;
    onboardingCompleted?: boolean;
    onboardingStep?: number;
  };
  overview: {
    totalTestsAttempted: number;
    recentAttempt: {
      attemptId: string;
      shiftId: string;
      examName: string;
      shiftName: string;
      score: number;
      maxMarks: number;
      accuracyPercentage: number;
      submittedAt: string;
    } | null;
    overallAccuracy: number;
    currentStreak: number;
    longestStreak: number;
    targetExamProgress: {
      targetExamName: string;
      targetExamSlug: string | null;
      totalPublishedPapers: number;
      attemptedPapersCount: number;
      completionPercentage: number;
    };
  };
  counts: {
    savedQuestionsCount: number;
    weakQuestionsCount: number;
    dueRevisionCount: number;
    totalRevisionCount: number;
    reviewedTodayCount: number;
  };
}

export interface SavedQuestionItem {
  bookmarkId: string;
  questionId: string;
  shiftId: string;
  shiftName: string;
  examName: string;
  examSlug: string | null;
  subject: string;
  chapter: string;
  difficulty: string;
  questionType: string;
  questionText: string;
  imageUrl: string | null;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  correctOption: string | null;
  explanation: string | null;
  answerLockedDuringActiveAttempt: boolean;
  note?: string | null;
  inRevision: boolean;
  nextReviewDate: string | null;
  savedAt: string;
}

export interface WeakQuestionItem {
  questionId: string;
  shiftId: string;
  shiftName: string;
  examName: string;
  examSlug?: string | null;
  subject: string;
  chapter: string;
  difficulty: string;
  questionType: string;
  questionText: string;
  imageUrl: string | null;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  correctOption: string | null;
  explanation: string | null;
  answerLockedDuringActiveAttempt: boolean;
  lastSelectedOption: string;
  incorrectCount: number;
  lastAttemptedAt: string;
  isBookmarked: boolean;
  inRevision: boolean;
}

export interface WeakSubjectGroup {
  subject: string;
  totalCount: number;
  chapters: Array<{
    chapter: string;
    count: number;
    questionIds: string[];
  }>;
}

export interface RevisionSubjectBreakdown {
  subject: string;
  dueCount: number;
  upcomingCount: number;
  totalCount: number;
  chapters: Array<{
    chapter: string;
    dueCount: number;
    upcomingCount: number;
    totalCount: number;
  }>;
}

export interface RevisionQueueItem {
  revisionId: string;
  questionId: string;
  shiftId?: string | null;
  source: string;
  intervalDays: number;
  reviewCount: number;
  lastReviewedAt: string | null;
  nextReviewDate: string;
  isDueToday: boolean;
  examName: string;
  examSlug?: string | null;
  shiftName: string;
  subject: string;
  chapter: string;
  difficulty: string;
  questionType: string;
  questionText: string;
  imageUrl: string | null;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  correctOption: string | null;
  explanation: string | null;
  answerLockedDuringActiveAttempt: boolean;
}

export function fetchStudentDashboardOverview() {
  return apiRequest<StudentDashboardOverviewResponse>("/api/student/dashboard", {
    auth: true,
  });
}

export function fetchSavedQuestions(params?: {
  exam?: string;
  subject?: string;
  chapter?: string;
  difficulty?: string;
  search?: string;
  page?: number;
  limit?: number;
}) {
  const qs = new URLSearchParams();
  if (params?.exam) qs.set("exam", params.exam);
  if (params?.subject) qs.set("subject", params.subject);
  if (params?.chapter) qs.set("chapter", params.chapter);
  if (params?.difficulty) qs.set("difficulty", params.difficulty);
  if (params?.search) qs.set("search", params.search);
  if (params?.page) qs.set("page", String(params.page));
  if (params?.limit) qs.set("limit", String(params.limit));
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return apiRequest<{
    savedQuestions: SavedQuestionItem[];
    savedQuestionIds: string[];
    totalSavedCount?: number;
    filters: {
      exams: string[];
      subjects: string[];
      chapters: string[];
      difficulties?: string[];
    };
    pagination?: PaginationMeta;
  }>(`/api/student/saved-questions${suffix}`, { auth: true });
}

export function bookmarkQuestion(questionId: string, note?: string) {
  return apiRequest<{ message: string }>(
    `/api/student/saved-questions/${encodeURIComponent(questionId)}`,
    {
      method: "POST",
      auth: true,
      body: JSON.stringify(note ? { note } : {}),
    }
  );
}

export function unbookmarkQuestion(questionId: string) {
  return apiRequest<{ message: string }>(
    `/api/student/saved-questions/${encodeURIComponent(questionId)}`,
    {
      method: "DELETE",
      auth: true,
    }
  );
}

export function fetchWeakQuestions(
  subjectOrParams?:
    | string
    | { exam?: string; subject?: string; chapter?: string; page?: number; limit?: number }
) {
  const qs = new URLSearchParams();
  if (typeof subjectOrParams === "string") {
    if (subjectOrParams.trim()) qs.set("subject", subjectOrParams.trim());
  } else if (subjectOrParams) {
    if (subjectOrParams.exam?.trim()) qs.set("exam", subjectOrParams.exam.trim());
    if (subjectOrParams.subject?.trim()) qs.set("subject", subjectOrParams.subject.trim());
    if (subjectOrParams.chapter?.trim()) qs.set("chapter", subjectOrParams.chapter.trim());
    if (subjectOrParams.page) qs.set("page", String(subjectOrParams.page));
    if (subjectOrParams.limit) qs.set("limit", String(subjectOrParams.limit));
  }
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return apiRequest<{
    weakQuestions: WeakQuestionItem[];
    totalWeakQuestions: number;
    filteredWeakQuestions?: number;
    groupedBySubject: WeakSubjectGroup[];
    filters?: {
      exams: string[];
      subjects: string[];
      chapters: string[];
    };
    pagination?: PaginationMeta;
  }>(`/api/student/weak-questions${suffix}`, { auth: true });
}

export function fetchRevisionQueue() {
  return apiRequest<{
    dueToday: RevisionQueueItem[];
    upcoming: RevisionQueueItem[];
    dueTodayCount: number;
    upcomingCount: number;
    reviewedTodayCount: number;
    totalCount: number;
    breakdownBySubject?: RevisionSubjectBreakdown[];
    intervalScheduleDays?: number[];
  }>("/api/student/revision", { auth: true });
}

export function scheduleQuestionForRevision(
  questionId: string,
  source: "BOOKMARK" | "WEAK_QUESTION" | "MANUAL" = "MANUAL"
) {
  return apiRequest<{ message: string }>(
    `/api/student/revision/schedule/${encodeURIComponent(questionId)}`,
    {
      method: "POST",
      auth: true,
      body: JSON.stringify({ source }),
    }
  );
}

export function completeRevisionReview(
  questionId: string,
  outcome: "mastered" | "needs_work"
) {
  return apiRequest<{ message: string }>(
    `/api/student/revision/${encodeURIComponent(questionId)}/complete`,
    {
      method: "POST",
      auth: true,
      body: JSON.stringify({ outcome }),
    }
  );
}

export function removeRevisionItem(questionId: string) {
  return apiRequest<{ message: string }>(
    `/api/student/revision/${encodeURIComponent(questionId)}`,
    {
      method: "DELETE",
      auth: true,
    }
  );
}

export type ClassificationStatus =
  | "STRONG"
  | "AVERAGE"
  | "WEAK"
  | "INSUFFICIENT_DATA";

export type TrendDirection = "IMPROVING" | "DECLINING" | "STABLE";

export interface AnalysisTrendPoint {
  attemptId: string;
  date: string;
  label: string;
  examName: string;
  shiftName: string;
  testType: string;
  score: number;
  maxMarks: number;
  scorePercentage: number;
  accuracyPercentage: number;
  hasMeasuredAccuracy?: boolean;
  attemptedCount?: number;
  timeTakenSeconds: number;
  avgSecondsPerQuestion: number;
  benchmarkSecondsPerQuestion?: number | null;
}

export interface SubjectAnalysisRow {
  subject: string;
  totalQuestionsSeen: number;
  attemptedCount: number;
  correctCount: number;
  incorrectCount: number;
  unattemptedCount: number;
  accuracyPercentage: number;
  hasMeasuredAccuracy?: boolean;
  avgTimePerQuestionSeconds: number;
  averageMarks: number;
  classification: ClassificationStatus;
  trendDelta?: number | null;
  trendDirection?: TrendDirection | null;
  recentAccuracyPercentage?: number | null;
  practiceExamSlug: string | null;
  practiceShiftId: string | null;
  practiceShiftName: string | null;
  practiceTestType?: string | null;
}

export interface ChapterAnalysisRow {
  subject: string;
  chapter: string;
  attemptedCount: number;
  correctCount: number;
  incorrectCount: number;
  accuracyPercentage: number;
  hasMeasuredAccuracy?: boolean;
  avgTimePerQuestionSeconds: number;
  classification: ClassificationStatus;
  trendDelta?: number | null;
  trendDirection?: TrendDirection | null;
  recentAccuracyPercentage?: number | null;
  practiceExamSlug: string | null;
  practiceShiftId: string | null;
  practiceShiftName: string | null;
  practiceTestType?: string | null;
}

export interface TestHistoryRow {
  attemptId: string;
  shiftId: string;
  examName: string;
  examSlug: string | null;
  shiftName: string;
  testType: string;
  submittedAt: string;
  score: number;
  maxMarks: number;
  scorePercentage?: number;
  accuracyPercentage: number;
  hasMeasuredAccuracy?: boolean;
  attemptedCount?: number;
  timeTakenSeconds: number;
  correctCount: number;
  incorrectCount: number;
  unattemptedCount: number;
}

export interface AnalysisRecommendation {
  type: string;
  priority: "high" | "medium" | "low";
  title: string;
  reason: string;
  actionLabel: string;
  actionHref: string;
}

export interface StudentAnalysisResponse {
  isFiltered?: boolean;
  thresholds: {
    minSampleForClassification: number;
    strongAccuracyMin: number;
    weakAccuracyMaxExclusive: number;
    highTimePerQuestionSeconds: number | null;
  };
  summary: {
    totalTestsAttempted: number;
    averageScore: number;
    averageScorePercentage?: number;
    overallAccuracy: number;
    hasMeasuredAccuracy?: boolean;
    totalQuestionsAttempted?: number;
    highestScore: {
      attemptId: string;
      score: number;
      maxMarks: number;
      scorePercentage?: number;
      shiftName: string;
      examName: string;
    } | null;
    latestScore: {
      attemptId: string;
      score: number;
      maxMarks: number;
      scorePercentage?: number;
      shiftName: string;
      examName: string;
      submittedAt: string;
    } | null;
    totalCorrect: number;
    totalIncorrect: number;
    totalUnattempted: number;
    totalQuestionsSeen: number;
    totalTimeSpentSeconds: number;
    averageTimePerQuestionSeconds: number;
    currentStreak?: number | null;
    longestStreak?: number | null;
    savedQuestionsCount?: number;
    dueRevisionCount?: number;
    weakSubjectsCount?: number;
    weakChaptersCount?: number;
  };
  lifetimeSummary?: {
    totalSubmittedTests: number;
    currentStreak: number | null;
    longestStreak: number | null;
    savedQuestionsCount: number;
    dueRevisionCount: number;
  };
  trends: AnalysisTrendPoint[];
  subjectAnalysis: SubjectAnalysisRow[];
  chapterAnalysis: ChapterAnalysisRow[];
  testHistory: TestHistoryRow[];
  pagination?: PaginationMeta;
  recommendations: AnalysisRecommendation[];
  filterOptions: {
    targetExamName: string;
    targetExamSlug?: string | null;
    availableExams: Array<{ id: string; name: string; slug: string | null }>;
    testTypes: string[];
  };
}

export function fetchStudentAnalysis(params?: {
  targetOnly?: boolean;
  examId?: string;
  testType?: string;
  dateFrom?: string;
  dateTo?: string;
  page?: number;
  limit?: number;
}) {
  const qs = new URLSearchParams();
  if (params?.targetOnly) qs.set("targetOnly", "true");
  if (params?.examId) qs.set("examId", params.examId);
  if (params?.testType) qs.set("testType", params.testType);
  if (params?.dateFrom) qs.set("dateFrom", params.dateFrom);
  if (params?.dateTo) qs.set("dateTo", params.dateTo);
  if (params?.page) qs.set("page", String(params.page));
  if (params?.limit) qs.set("limit", String(params.limit));
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return apiRequest<StudentAnalysisResponse>(`/api/student/analysis${suffix}`, {
    auth: true,
  });
}
