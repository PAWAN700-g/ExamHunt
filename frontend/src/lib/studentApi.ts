import { apiRequest, type PaginationMeta } from "./apiClient";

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
  inRevision: boolean;
  nextReviewDate: string | null;
  savedAt: string;
}

export interface WeakQuestionItem {
  questionId: string;
  shiftId: string;
  shiftName: string;
  examName: string;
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

export interface RevisionQueueItem {
  revisionId: string;
  questionId: string;
  source: string;
  intervalDays: number;
  reviewCount: number;
  lastReviewedAt: string | null;
  nextReviewDate: string;
  isDueToday: boolean;
  examName: string;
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
  search?: string;
  page?: number;
  limit?: number;
}) {
  const qs = new URLSearchParams();
  if (params?.exam) qs.set("exam", params.exam);
  if (params?.subject) qs.set("subject", params.subject);
  if (params?.chapter) qs.set("chapter", params.chapter);
  if (params?.search) qs.set("search", params.search);
  if (params?.page) qs.set("page", String(params.page));
  if (params?.limit) qs.set("limit", String(params.limit));
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return apiRequest<{
    savedQuestions: SavedQuestionItem[];
    savedQuestionIds: string[];
    filters: {
      exams: string[];
      subjects: string[];
      chapters: string[];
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
  subjectOrParams?: string | { subject?: string; page?: number; limit?: number }
) {
  const qs = new URLSearchParams();
  if (typeof subjectOrParams === "string") {
    if (subjectOrParams.trim()) qs.set("subject", subjectOrParams.trim());
  } else if (subjectOrParams) {
    if (subjectOrParams.subject?.trim()) qs.set("subject", subjectOrParams.subject.trim());
    if (subjectOrParams.page) qs.set("page", String(subjectOrParams.page));
    if (subjectOrParams.limit) qs.set("limit", String(subjectOrParams.limit));
  }
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return apiRequest<{
    weakQuestions: WeakQuestionItem[];
    totalWeakQuestions: number;
    groupedBySubject: WeakSubjectGroup[];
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
  timeTakenSeconds: number;
  avgSecondsPerQuestion: number;
}

export interface SubjectAnalysisRow {
  subject: string;
  totalQuestionsSeen: number;
  attemptedCount: number;
  correctCount: number;
  incorrectCount: number;
  unattemptedCount: number;
  accuracyPercentage: number;
  avgTimePerQuestionSeconds: number;
  averageMarks: number;
  classification: ClassificationStatus;
  practiceExamSlug: string | null;
  practiceShiftId: string | null;
  practiceShiftName: string | null;
}

export interface ChapterAnalysisRow {
  subject: string;
  chapter: string;
  attemptedCount: number;
  correctCount: number;
  incorrectCount: number;
  accuracyPercentage: number;
  avgTimePerQuestionSeconds: number;
  classification: ClassificationStatus;
  practiceExamSlug: string | null;
  practiceShiftId: string | null;
  practiceShiftName: string | null;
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
  accuracyPercentage: number;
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
  thresholds: {
    minSampleForClassification: number;
    strongAccuracyMin: number;
    weakAccuracyMaxExclusive: number;
    highTimePerQuestionSeconds: number;
  };
  summary: {
    totalTestsAttempted: number;
    averageScore: number;
    overallAccuracy: number;
    highestScore: {
      attemptId: string;
      score: number;
      maxMarks: number;
      shiftName: string;
      examName: string;
    } | null;
    latestScore: {
      attemptId: string;
      score: number;
      maxMarks: number;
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
  };
  trends: AnalysisTrendPoint[];
  subjectAnalysis: SubjectAnalysisRow[];
  chapterAnalysis: ChapterAnalysisRow[];
  testHistory: TestHistoryRow[];
  pagination?: PaginationMeta;
  recommendations: AnalysisRecommendation[];
  filterOptions: {
    targetExamName: string;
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
