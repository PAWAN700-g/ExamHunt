"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  Eye,
  FileText,
  Filter,
  HelpCircle,
  Layers,
  ListChecks,
  Lock,
  PlayCircle,
  RotateCcw,
  Search,
  Sparkles,
  Target,
} from "lucide-react";
import {
  fetchExamBySlug,
  fetchExamCatalog,
  TEST_TYPE_LABELS,
  type CatalogCategoryGroup,
  type ExamDashboardDetail,
  type PaperAttemptStatus,
  type PaperTestType,
  type PublishedPaperSummary,
} from "../../../../lib/examCatalogApi";
import { getAuthToken } from "../../../../lib/apiClient";
import {
  fetchProfile,
  updateProfile,
  type TargetExamSummary,
} from "../../../../lib/profileApi";
import { useStudentTheme } from "../../../../lib/studentTheme";
import { HelpHint } from "../../../components/student/HelpHint";
import { PaginationControls } from "../../../components/PaginationControls";

const PRACTICE_MODES: Array<{
  key: PaperTestType;
  label: string;
  shortDesc: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    key: "FULL_LENGTH",
    label: "Full Mock Tests",
    shortDesc: "Complete timed simulations matching the official exam duration & blueprint.",
    icon: FileText,
  },
  {
    key: "PREVIOUS_YEAR",
    label: "Previous-Year Papers",
    shortDesc: "Actual past exam shift papers published cleanly from the database.",
    icon: Award,
  },
  {
    key: "SUBJECT_WISE",
    label: "Subject-Wise Tests",
    shortDesc: "Focused tests isolating one syllabus subject for targeted practice.",
    icon: BookOpen,
  },
  {
    key: "CHAPTER_WISE",
    label: "Chapter-Wise Tests",
    shortDesc: "Granular drills mapped to specific chapters within a chosen subject.",
    icon: ListChecks,
  },
  {
    key: "SECTIONAL",
    label: "Sectional Tests",
    shortDesc: "Timed section blocks designed to sharpen speed and question selection.",
    icon: Layers,
  },
];

function formatPaperDate(dateStr?: string | null): string {
  if (!dateStr) return "";
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function ExamDashboardContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const slug = (searchParams.get("slug") || "").trim();
  const requestedTabRaw = (
    searchParams.get("tab") ||
    searchParams.get("testType") ||
    ""
  )
    .trim()
    .toUpperCase();

  const { darkMode } = useStudentTheme("light");

  const [initialLoading, setInitialLoading] = useState(true);
  const [papersLoading, setPapersLoading] = useState(false);
  const [error, setError] = useState("");
  const [exam, setExam] = useState<ExamDashboardDetail | null>(null);
  const [catalogCategories, setCatalogCategories] = useState<CatalogCategoryGroup[]>([]);
  const [studentTargetExams, setStudentTargetExams] = useState<TargetExamSummary[]>([]);
  const [currentTargetExam, setCurrentTargetExam] = useState<string>("");
  const [savingTarget, setSavingTarget] = useState(false);

  // Active mode and server-side filters
  const [activeTab, setActiveTab] = useState<PaperTestType | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedYear, setSelectedYear] = useState<number | "">("");
  const [selectedSession, setSelectedSession] = useState<string>("");
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>("");
  const [selectedChapterId, setSelectedChapterId] = useState<string>("");
  const [selectedAttemptStatus, setSelectedAttemptStatus] = useState<
    PaperAttemptStatus | ""
  >("");
  const [page, setPage] = useState(1);

  // Initial load for a given slug + profile + catalog switcher
  useEffect(() => {
    const token = getAuthToken();
    if (!token) {
      router.push("/login");
      return;
    }

    if (!slug) {
      setError("No examination selected.");
      setInitialLoading(false);
      return;
    }

    setInitialLoading(true);
    setError("");
    setSelectedYear("");
    setSelectedSession("");
    setSelectedSubjectId("");
    setSelectedChapterId("");
    setSelectedAttemptStatus("");
    setSearchQuery("");
    setPage(1);

    const matchedRequested = PRACTICE_MODES.find((m) => m.key === requestedTabRaw);

    Promise.all([
      fetchExamBySlug(slug, {
        testType: matchedRequested ? matchedRequested.key : undefined,
        page: 1,
        limit: 12,
      }),
      fetchProfile().catch(() => null),
      fetchExamCatalog().catch(() => null),
    ])
      .then(([res, prof, catalog]) => {
        setExam(res.exam);
        if (prof?.targetExam) setCurrentTargetExam(prof.targetExam);
        if (Array.isArray(prof?.targetExams)) {
          setStudentTargetExams(prof.targetExams);
        }
        if (catalog?.categories) {
          setCatalogCategories(catalog.categories);
        }

        if (matchedRequested) {
          setActiveTab(matchedRequested.key);
        } else {
          const counts = res.exam.countsByMode;
          const firstLive = PRACTICE_MODES.find((m) =>
            counts
              ? (counts[m.key] || 0) > 0
              : res.exam.publishedPapers.some((p) => p.testType === m.key)
          );
          setActiveTab(firstLive ? firstLive.key : "FULL_LENGTH");
        }
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : "Failed to load examination.");
      })
      .finally(() => setInitialLoading(false));
  }, [slug, requestedTabRaw, router]);

  // Refetch filtered & paginated papers when user adjusts filters/mode/page
  const reloadFilteredPapers = useCallback(
    async (
      nextMode: PaperTestType,
      nextPage: number,
      filters: {
        search: string;
        year: number | "";
        session: string;
        subjectId: string;
        chapterId: string;
        attemptStatus: PaperAttemptStatus | "";
      }
    ) => {
      if (!slug) return;
      setPapersLoading(true);
      try {
        const res = await fetchExamBySlug(slug, {
          testType: nextMode,
          search: filters.search,
          year: filters.year,
          session: filters.session,
          subjectId: filters.subjectId,
          chapterId: filters.chapterId,
          attemptStatus: filters.attemptStatus,
          page: nextPage,
          limit: 12,
        });
        setExam(res.exam);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to filter papers.");
      } finally {
        setPapersLoading(false);
      }
    },
    [slug]
  );

  // If auto-selected initial mode wasn't requested via URL, sync list to that tab once initialLoading finishes
  useEffect(() => {
    if (initialLoading || !activeTab || !exam) return;
    if (!requestedTabRaw && exam.publishedPapers.some((p) => p.testType !== activeTab)) {
      reloadFilteredPapers(activeTab, 1, {
        search: "",
        year: "",
        session: "",
        subjectId: "",
        chapterId: "",
        attemptStatus: "",
      });
    }
    // Only run right when auto-resolved activeTab mismatches unrequested initial set
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialLoading]);

  const currentFilters = useMemo(
    () => ({
      search: searchQuery,
      year: selectedYear,
      session: selectedSession,
      subjectId: selectedSubjectId,
      chapterId: selectedChapterId,
      attemptStatus: selectedAttemptStatus,
    }),
    [
      searchQuery,
      selectedYear,
      selectedSession,
      selectedSubjectId,
      selectedChapterId,
      selectedAttemptStatus,
    ]
  );

  const handleModeChange = (mode: PaperTestType) => {
    setActiveTab(mode);
    setSelectedSubjectId("");
    setSelectedChapterId("");
    setPage(1);
    reloadFilteredPapers(mode, 1, {
      ...currentFilters,
      subjectId: "",
      chapterId: "",
    });
  };

  const applyFilterUpdate = (partial: Partial<typeof currentFilters>, nextPage = 1) => {
    const merged = { ...currentFilters, ...partial };
    setSearchQuery(merged.search);
    setSelectedYear(merged.year);
    setSelectedSession(merged.session);
    setSelectedSubjectId(merged.subjectId);
    setSelectedChapterId(merged.chapterId);
    setSelectedAttemptStatus(merged.attemptStatus);
    setPage(nextPage);
    if (activeTab) {
      reloadFilteredPapers(activeTab, nextPage, merged);
    }
  };

  const resetAllFilters = () => {
    applyFilterUpdate(
      {
        search: "",
        year: "",
        session: "",
        subjectId: "",
        chapterId: "",
        attemptStatus: "",
      },
      1
    );
  };

  const handleSetTargetExam = async () => {
    if (!exam) return;
    setSavingTarget(true);
    try {
      const updated = await updateProfile({ targetExam: exam.displayName });
      setCurrentTargetExam(updated.targetExam);
      if (Array.isArray(updated.targetExams)) {
        setStudentTargetExams(updated.targetExams);
      }
    } catch (err) {
      console.error("Failed to set target exam:", err);
    } finally {
      setSavingTarget(false);
    }
  };

  const buildInstructionsHref = (paper: PublishedPaperSummary) => {
    if (!exam) return "/pages/dashboard";
    const returnTo = `/pages/dashboard/exam?slug=${encodeURIComponent(exam.slug)}&tab=${paper.testType}`;
    const params = new URLSearchParams({
      shiftId: paper.id,
      examName: exam.displayName,
      year: String(paper.year || 2026),
      session: paper.session || TEST_TYPE_LABELS[paper.testType],
      examDate: paper.date ? new Date(paper.date).toISOString().split("T")[0] : "",
      shift: paper.name,
      returnTo,
    });
    return `/pages/dashboard/jee-mains/instructions?${params.toString()}`;
  };

  const handleStartPaper = (paper: PublishedPaperSummary) => {
    router.push(buildInstructionsHref(paper));
  };

  const handleContinuePaper = (paper: PublishedPaperSummary) => {
    if (!exam) return;
    const returnTo = `/pages/dashboard/exam?slug=${encodeURIComponent(exam.slug)}&tab=${paper.testType}`;
    const params = new URLSearchParams({
      shiftId: paper.id,
      name: paper.name,
      year: String(paper.year || 2026),
      returnTo,
    });
    router.push(`/pages/dashboard/jee-mains/workspace?${params.toString()}`);
  };

  const handleViewResult = (paper: PublishedPaperSummary) => {
    if (!paper.latestSubmittedAttemptId) return;
    router.push(
      `/pages/dashboard/jee-mains/result?attemptId=${encodeURIComponent(
        paper.latestSubmittedAttemptId
      )}`
    );
  };

  const countsByMode = useMemo(() => {
    if (exam?.countsByMode) return exam.countsByMode;
    const fallback: Record<PaperTestType, number> = {
      FULL_LENGTH: 0,
      SECTIONAL: 0,
      SUBJECT_WISE: 0,
      CHAPTER_WISE: 0,
      PREVIOUS_YEAR: 0,
    };
    (exam?.publishedPapers || []).forEach((p) => {
      fallback[p.testType] = (fallback[p.testType] || 0) + 1;
    });
    return fallback;
  }, [exam]);

  const availableChapters = useMemo(() => {
    if (!exam) return [];
    const subjects = selectedSubjectId
      ? exam.subjects.filter((s) => s.id === selectedSubjectId)
      : exam.subjects;
    return subjects.flatMap((s) =>
      s.chapters.map((ch) => ({ ...ch, subjectName: s.name }))
    );
  }, [exam, selectedSubjectId]);

  const legacyArchiveHref = useMemo(() => {
    if (!exam) return null;
    if (exam.slug === "jee-mains") return "/pages/dashboard/jee-mains?type=mains";
    if (exam.slug === "jee-advanced") return "/pages/dashboard/jee-mains?type=advanced";
    if (exam.slug === "ssc-cgl") return "/pages/dashboard/ssc-cgl";
    return null;
  }, [exam]);

  const cardSurface = darkMode
    ? "eh-student-card border-indigo-500/20 bg-[#111833] text-slate-100"
    : "eh-student-card border-slate-200 bg-white text-slate-900";
  const subSurface = darkMode
    ? "eh-student-subtle border-slate-800 bg-[#0d142c] text-slate-200"
    : "eh-student-subtle border-slate-200/80 bg-slate-50/80 text-slate-800";

  if (initialLoading) {
    return (
      <div
        className={`eh-student-shell min-h-screen px-4 py-8 sm:px-8 ${
          darkMode ? "bg-[#090d1f] text-slate-100" : "bg-[#f8fafc] text-slate-900"
        }`}
      >
        <div className="mx-auto max-w-7xl space-y-6 animate-pulse">
          <div className={`h-48 rounded-3xl border ${cardSurface}`} />
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className={`h-28 rounded-2xl border ${cardSurface}`} />
            ))}
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className={`h-56 rounded-2xl border ${cardSurface}`} />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (error || !exam) {
    return (
      <div
        className={`flex min-h-screen items-center justify-center p-6 ${
          darkMode ? "bg-[#090d1f] text-slate-100" : "bg-[#f8fafc] text-slate-900"
        }`}
      >
        <div
          className={`max-w-md w-full rounded-3xl border p-8 text-center shadow-sm space-y-4 ${cardSurface}`}
        >
          <AlertCircle className="h-10 w-10 text-amber-400 mx-auto" />
          <h1 className="text-xl font-black">Exam Not Found</h1>
          <p className={`text-sm ${darkMode ? "text-slate-400" : "text-slate-500"}`}>
            {error || "This examination is not available right now."}
          </p>
          <button
            type="button"
            onClick={() => router.push("/pages/dashboard")}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-2.5 text-sm font-bold text-white cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Exam Hub</span>
          </button>
        </div>
      </div>
    );
  }

  const effectiveActiveTab: PaperTestType = activeTab || "FULL_LENGTH";
  const activeModeMeta =
    PRACTICE_MODES.find((m) => m.key === effectiveActiveTab) || PRACTICE_MODES[0];
  const isTarget =
    Boolean(currentTargetExam) &&
    (currentTargetExam.toLowerCase() === exam.displayName.toLowerCase() ||
      currentTargetExam.toLowerCase() === exam.name.toLowerCase());

  const totalPapers = exam.totalPublishedPapers ?? exam.publishedPapers.length;
  const completedCount = exam.completionStats?.completedPapersCount ?? 0;
  const completionPct = exam.completionStats?.completionPercentage ?? 0;
  const yearsList = exam.availableYears || [];
  const sessionsList = exam.availableSessions || [];
  const hasActiveFilters = Boolean(
    searchQuery.trim() ||
      selectedYear !== "" ||
      selectedSession ||
      selectedSubjectId ||
      selectedChapterId ||
      selectedAttemptStatus
  );
  const firstAlternativeMode = PRACTICE_MODES.find(
    (m) => m.key !== effectiveActiveTab && (countsByMode[m.key] || 0) > 0
  );

  return (
    <div
      className={`min-h-screen transition-colors duration-200 ${
        darkMode ? "bg-[#090d1f] text-slate-100" : "bg-[#f8fafc] text-slate-900"
      }`}
    >
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-8 sm:py-8 space-y-7">
        {/* TOP BREADCRUMB + QUICK CATALOG EXAM SWITCHER */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => router.push("/pages/dashboard")}
            className={`inline-flex items-center gap-2 text-xs sm:text-sm font-bold transition cursor-pointer ${
              darkMode
                ? "text-slate-300 hover:text-indigo-400"
                : "text-slate-600 hover:text-indigo-600"
            }`}
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Exam Hub</span>
          </button>

          {catalogCategories.length > 0 && (
            <div className="flex items-center gap-2">
              <label
                htmlFor="exam-hub-switcher"
                className={`text-xs font-bold ${
                  darkMode ? "text-slate-400" : "text-slate-500"
                }`}
              >
                Switch Exam:
              </label>
              <select
                id="exam-hub-switcher"
                value={exam.slug}
                onChange={(e) => {
                  const nextSlug = e.target.value;
                  if (nextSlug && nextSlug !== exam.slug) {
                    router.push(
                      `/pages/dashboard/exam?slug=${encodeURIComponent(nextSlug)}`
                    );
                  }
                }}
                className={`rounded-xl border px-3 py-2 text-xs font-bold outline-none focus:border-indigo-500 ${
                  darkMode
                    ? "border-slate-700 bg-[#111833] text-slate-100"
                    : "border-slate-200 bg-white text-slate-800"
                }`}
              >
                {catalogCategories.map((cat) => (
                  <optgroup key={cat.id} label={cat.name}>
                    {cat.exams.map((ex) => (
                      <option key={ex.id} value={ex.slug}>
                        {ex.displayName} ({ex.publishedPapersCount} live)
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* EXAM HERO SUMMARY + COMPLETION PROGRESS */}
        <section className={`rounded-3xl border p-6 sm:p-8 shadow-xs ${cardSurface}`}>
          <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
            <div className="space-y-3.5 flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                {exam.category && (
                  <span
                    className={`rounded-full border px-3 py-1 text-xs font-bold uppercase tracking-wider ${
                      darkMode
                        ? "border-indigo-500/35 bg-indigo-500/15 text-indigo-300"
                        : "border-indigo-200 bg-indigo-50 text-indigo-700"
                    }`}
                  >
                    {exam.category.name}
                  </span>
                )}
                {exam.isAvailable ? (
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-bold ${
                      darkMode
                        ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
                        : "border-emerald-200 bg-emerald-50 text-emerald-700"
                    }`}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {totalPapers} Published Test{totalPapers === 1 ? "" : "s"}
                  </span>
                ) : (
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-bold ${subSurface}`}
                  >
                    <Lock className="h-3.5 w-3.5" />
                    No Published Tests Yet
                  </span>
                )}
                {isTarget && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 px-3 py-1 text-xs font-bold text-white">
                    <Sparkles className="h-3 w-3" />
                    Primary Target
                  </span>
                )}
              </div>

              <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
                {exam.displayName} Exam Hub
              </h1>
              {exam.description && (
                <p
                  className={`max-w-2xl text-sm ${
                    darkMode ? "text-slate-300" : "text-slate-600"
                  }`}
                >
                  {exam.description}
                </p>
              )}

              {/* Quick Switcher between student's saved target exams */}
              {studentTargetExams.length > 1 && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Your Target Exams:
                  </span>
                  {studentTargetExams.map((ex) => {
                    const activeSlug = ex.slug === exam.slug;
                    return (
                      <button
                        key={ex.slug}
                        type="button"
                        onClick={() =>
                          !activeSlug &&
                          router.push(
                            `/pages/dashboard/exam?slug=${encodeURIComponent(ex.slug)}`
                          )
                        }
                        className={`rounded-xl border px-3 py-1 text-xs font-bold transition cursor-pointer ${
                          activeSlug
                            ? "border-violet-500 bg-gradient-to-r from-indigo-600 to-violet-600 text-white"
                            : darkMode
                            ? "border-slate-700 bg-[#0d142c] text-slate-300 hover:border-indigo-400"
                            : "border-slate-200 bg-white text-slate-700 hover:border-indigo-300"
                        }`}
                      >
                        {ex.displayName}
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="flex flex-wrap gap-2.5 pt-1 text-xs font-bold">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 ${subSurface}`}
                >
                  <Clock className="h-3.5 w-3.5 text-indigo-400" />
                  Default Duration: {exam.defaultDurationMinutes} mins
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 ${subSurface}`}
                >
                  <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
                  Marking: +{exam.defaultPositiveMarks} / {exam.defaultNegativeMarks}
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 ${subSurface}`}
                >
                  <BookOpen className="h-3.5 w-3.5 text-violet-400" />
                  {exam.subjects.length} Syllabus Subject
                  {exam.subjects.length === 1 ? "" : "s"}
                </span>
              </div>
            </div>

            {/* Right Column: Progress & Target Actions */}
            <div className={`w-full lg:w-80 shrink-0 rounded-2xl border p-5 space-y-4 ${subSurface}`}>
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-400">
                  Completion Progress
                </span>
                <span className="text-sm font-black text-indigo-400">
                  {completionPct}%
                </span>
              </div>
              <div
                className={`h-2 w-full overflow-hidden rounded-full ${
                  darkMode ? "bg-slate-800" : "bg-slate-200"
                }`}
              >
                <div
                  className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-500 transition-all"
                  style={{ width: `${completionPct}%` }}
                />
              </div>
              <p className={`text-xs ${darkMode ? "text-slate-400" : "text-slate-500"}`}>
                {completedCount} of {totalPapers} published paper{totalPapers === 1 ? "" : "s"}{" "}
                completed
              </p>

              <div className="flex flex-col gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleSetTargetExam}
                  disabled={savingTarget || isTarget}
                  className={`w-full inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition ${
                    isTarget
                      ? darkMode
                        ? "border border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
                        : "border border-emerald-200 bg-emerald-50 text-emerald-700"
                      : "bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white cursor-pointer"
                  }`}
                >
                  <Target className="h-4 w-4" />
                  <span>
                    {isTarget
                      ? "Your Primary Target Exam"
                      : savingTarget
                      ? "Saving..."
                      : "Set as Primary Target"}
                  </span>
                </button>

                {legacyArchiveHref && (
                  <button
                    type="button"
                    onClick={() => router.push(legacyArchiveHref)}
                    className={`w-full inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-bold transition cursor-pointer ${
                      darkMode
                        ? "border-slate-700 bg-[#111833] text-slate-200 hover:border-indigo-400"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <span>Open Year-wise PYQ Archive</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* PRACTICE MODE SELECTOR CARDS + BEGINNER DESCRIPTIONS */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg sm:text-xl font-black tracking-tight flex items-center gap-2">
                <span>Choose Practice Mode</span>
                <HelpHint
                  title="Test Type Differences"
                  explanation="Full Mocks match official duration & blueprint; Previous Year Papers contain real archived shifts; Subject-wise, Chapter-wise, and Sectional tests isolate targeted syllabus areas."
                  darkMode={darkMode}
                  align="left"
                />
              </h2>
              <p className={`text-xs ${darkMode ? "text-slate-400" : "text-slate-500"}`}>
                Select a format to explore available {exam.displayName} tests and descriptions.
              </p>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {PRACTICE_MODES.map((tab) => {
              const Icon = tab.icon;
              const count = countsByMode[tab.key] || 0;
              const active = effectiveActiveTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleModeChange(tab.key)}
                  className={`flex flex-col justify-between rounded-2xl border p-4 text-left transition cursor-pointer ${
                    active
                      ? "border-violet-400 bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-md shadow-indigo-600/20"
                      : darkMode
                      ? "border-indigo-500/20 bg-[#111833] text-slate-200 hover:border-indigo-400/60"
                      : "border-slate-200 bg-white text-slate-800 hover:border-indigo-300"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div
                      className={`rounded-xl p-2 ${
                        active
                          ? "bg-white/15 text-white"
                          : darkMode
                          ? "bg-indigo-500/15 text-indigo-300"
                          : "bg-indigo-50 text-indigo-600"
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        active
                          ? "bg-white text-indigo-700"
                          : count > 0
                          ? darkMode
                            ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                            : "bg-emerald-50 text-emerald-700"
                          : darkMode
                          ? "bg-slate-800 text-slate-400"
                          : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      {count} {count === 1 ? "Test" : "Tests"}
                    </span>
                  </div>
                  <div className="mt-3">
                    <p className="text-sm font-black">{tab.label}</p>
                    <p
                      className={`mt-1 text-[11px] leading-relaxed ${
                        active
                          ? "text-indigo-100"
                          : darkMode
                          ? "text-slate-400"
                          : "text-slate-500"
                      }`}
                    >
                      {tab.shortDesc}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* DYNAMIC METADATA FILTERS BAR */}
        <section className={`rounded-2xl border p-4 sm:p-5 space-y-4 ${cardSurface}`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-indigo-400">
              <Filter className="h-4 w-4" />
              <span>Filter {activeModeMeta.label}</span>
            </div>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="inline-flex items-center gap-1 text-xs font-bold text-indigo-400 hover:underline cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset Filters</span>
              </button>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {/* Search */}
            <div className="relative sm:col-span-2">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => applyFilterUpdate({ search: e.target.value })}
                placeholder={`Search ${activeModeMeta.label.toLowerCase()}...`}
                aria-label="Search examination papers"
                className={`w-full rounded-xl border py-2.5 pl-10 pr-3 text-xs sm:text-sm outline-none focus:border-indigo-500 ${
                  darkMode
                    ? "border-slate-700 bg-[#0d142c] text-white placeholder:text-slate-500"
                    : "border-slate-200 bg-slate-50 text-slate-900 placeholder:text-slate-400 focus:bg-white"
                }`}
              />
            </div>

            {/* Applicable Year Filter */}
            {yearsList.length > 0 && (
              <select
                value={selectedYear}
                onChange={(e) =>
                  applyFilterUpdate({
                    year: e.target.value ? parseInt(e.target.value, 10) : "",
                  })
                }
                aria-label="Filter by Year"
                className={`rounded-xl border px-3 py-2.5 text-xs sm:text-sm font-semibold outline-none focus:border-indigo-500 ${
                  darkMode
                    ? "border-slate-700 bg-[#0d142c] text-white"
                    : "border-slate-200 bg-slate-50 text-slate-800"
                }`}
              >
                <option value="">All Years</option>
                {yearsList.map((yr) => (
                  <option key={yr} value={yr}>
                    Year {yr}
                  </option>
                ))}
              </select>
            )}

            {/* Applicable Session / Shift Filter */}
            {sessionsList.length > 1 && (
              <select
                value={selectedSession}
                onChange={(e) => applyFilterUpdate({ session: e.target.value })}
                aria-label="Filter by Session"
                className={`rounded-xl border px-3 py-2.5 text-xs sm:text-sm font-semibold outline-none focus:border-indigo-500 ${
                  darkMode
                    ? "border-slate-700 bg-[#0d142c] text-white"
                    : "border-slate-200 bg-slate-50 text-slate-800"
                }`}
              >
                <option value="">All Sessions</option>
                {sessionsList.map((sess) => (
                  <option key={sess} value={sess}>
                    {sess}
                  </option>
                ))}
              </select>
            )}

            {/* Attempt Status Filter */}
            <select
              value={selectedAttemptStatus}
              onChange={(e) =>
                applyFilterUpdate({
                  attemptStatus: e.target.value as PaperAttemptStatus | "",
                })
              }
              aria-label="Filter by Attempt Status"
              className={`rounded-xl border px-3 py-2.5 text-xs sm:text-sm font-semibold outline-none focus:border-indigo-500 ${
                darkMode
                  ? "border-slate-700 bg-[#0d142c] text-white"
                  : "border-slate-200 bg-slate-50 text-slate-800"
              }`}
            >
              <option value="">All Statuses</option>
              <option value="NOT_ATTEMPTED">Not Attempted</option>
              <option value="IN_PROGRESS">In Progress</option>
              <option value="SUBMITTED">Completed</option>
            </select>
          </div>

          {/* Dependent Subject & Chapter Filters (only when applicable to exam/mode) */}
          {(effectiveActiveTab === "SUBJECT_WISE" ||
            effectiveActiveTab === "CHAPTER_WISE") &&
            exam.subjects.length > 0 && (
              <div
                className={`space-y-3 border-t pt-3 ${
                  darkMode ? "border-slate-800" : "border-slate-100"
                }`}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold text-slate-400 mr-1">
                    Subject:
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      applyFilterUpdate({ subjectId: "", chapterId: "" })
                    }
                    className={`rounded-xl px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                      !selectedSubjectId
                        ? "bg-indigo-600 text-white"
                        : darkMode
                        ? "bg-[#0d142c] text-slate-300 hover:bg-slate-800"
                        : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                    }`}
                  >
                    All Subjects
                  </button>
                  {exam.subjects.map((sub) => (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() =>
                        applyFilterUpdate({ subjectId: sub.id, chapterId: "" })
                      }
                      className={`rounded-xl px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                        selectedSubjectId === sub.id
                          ? "bg-indigo-600 text-white"
                          : darkMode
                          ? "bg-[#0d142c] text-slate-300 hover:bg-slate-800"
                          : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                      }`}
                    >
                      {sub.name}
                    </button>
                  ))}
                </div>

                {effectiveActiveTab === "CHAPTER_WISE" &&
                  availableChapters.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2">
                      <label
                        htmlFor="chapter-filter-select"
                        className="text-xs font-bold text-slate-400 mr-1"
                      >
                        Chapter:
                      </label>
                      <select
                        id="chapter-filter-select"
                        value={selectedChapterId}
                        onChange={(e) =>
                          applyFilterUpdate({ chapterId: e.target.value })
                        }
                        className={`rounded-xl border px-3 py-1.5 text-xs font-semibold outline-none focus:border-indigo-500 ${
                          darkMode
                            ? "border-slate-700 bg-[#0d142c] text-white"
                            : "border-slate-200 bg-slate-50 text-slate-800"
                        }`}
                      >
                        <option value="">All Chapters</option>
                        {availableChapters.map((ch) => (
                          <option key={ch.id} value={ch.id}>
                            {ch.subjectName} — {ch.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
              </div>
            )}
        </section>

        {/* PUBLISHED TESTS LIST */}
        <section className="space-y-4">
          {papersLoading ? (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 animate-pulse">
              {[1, 2, 3].map((n) => (
                <div key={n} className={`h-52 rounded-2xl border ${cardSurface}`} />
              ))}
            </div>
          ) : exam.publishedPapers.length === 0 ? (
            <div
              className={`rounded-3xl border border-dashed p-10 text-center space-y-3 ${cardSurface}`}
            >
              <div
                className={`mx-auto flex h-12 w-12 items-center justify-center rounded-2xl ${subSurface}`}
              >
                {hasActiveFilters ? (
                  <Search className="h-5 w-5 text-indigo-400" />
                ) : (
                  <Lock className="h-5 w-5 text-slate-400" />
                )}
              </div>
              <h2 className="text-base font-black">
                {hasActiveFilters
                  ? `No ${activeModeMeta.label} Match Your Filters`
                  : totalPapers === 0
                  ? `No Published Papers for ${exam.displayName} Yet`
                  : `No Published ${activeModeMeta.label} Yet`}
              </h2>
              <p
                className={`mx-auto max-w-md text-xs leading-relaxed ${
                  darkMode ? "text-slate-400" : "text-slate-500"
                }`}
              >
                {hasActiveFilters
                  ? "No papers matched your search, subject, chapter, year, or status filter. Reset filters to view all available papers in this mode."
                  : "ExamHunt only displays real published papers that have verified questions in PostgreSQL. We never fabricate mock tests."}
              </p>

              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2 text-xs font-bold text-white cursor-pointer"
                  >
                    Reset Filters
                  </button>
                )}
                {firstAlternativeMode && !hasActiveFilters && (
                  <button
                    type="button"
                    onClick={() => handleModeChange(firstAlternativeMode.key)}
                    className="rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2 text-xs font-bold text-white cursor-pointer"
                  >
                    View {firstAlternativeMode.label} (
                    {countsByMode[firstAlternativeMode.key]})
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => router.push("/pages/dashboard#exam-catalog-grid")}
                  className={`rounded-xl border px-4 py-2 text-xs font-bold cursor-pointer ${subSurface}`}
                >
                  Browse Other Exams
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {exam.publishedPapers.map((paper) => {
                  const formattedDate = formatPaperDate(paper.date);
                  const isInProgress = paper.attemptStatus === "IN_PROGRESS";
                  const isSubmitted = paper.attemptStatus === "SUBMITTED";

                  return (
                    <article
                      key={paper.id}
                      className={`flex flex-col justify-between rounded-2xl border p-5 shadow-xs transition hover:-translate-y-0.5 hover:border-indigo-400/70 hover:shadow-md ${cardSurface}`}
                    >
                      <div>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold">
                          <span
                            className={`rounded-lg border px-2.5 py-0.5 ${
                              isInProgress
                                ? darkMode
                                  ? "border-amber-500/40 bg-amber-500/15 text-amber-300"
                                  : "border-amber-200 bg-amber-50 text-amber-800"
                                : isSubmitted
                                ? darkMode
                                  ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                                  : "border-emerald-200 bg-emerald-50 text-emerald-700"
                                : darkMode
                                ? "border-slate-700 bg-[#0d142c] text-slate-300"
                                : "border-slate-200 bg-slate-100 text-slate-600"
                            }`}
                          >
                            {isInProgress
                              ? `In Progress (${Math.max(
                                  1,
                                  Math.ceil((paper.remainingSeconds || 0) / 60)
                                )}m left)`
                              : isSubmitted
                              ? `Completed (${paper.latestScore ?? 0}/${paper.maxMarks})`
                              : "Not Attempted"}
                          </span>

                          <span
                            className={`rounded-lg px-2.5 py-0.5 ${
                              darkMode
                                ? "bg-indigo-500/20 text-indigo-300"
                                : "bg-indigo-50 text-indigo-700"
                            }`}
                          >
                            {TEST_TYPE_LABELS[paper.testType]}
                          </span>
                        </div>

                        <h3 className="mt-3 text-base font-black leading-snug">
                          {paper.name}
                        </h3>

                        <p
                          className={`mt-1 text-xs font-medium ${
                            darkMode ? "text-slate-400" : "text-slate-500"
                          }`}
                        >
                          {paper.year} &bull; {paper.session}
                          {formattedDate ? ` • ${formattedDate}` : ""}
                        </p>

                        {(paper.subjectName || paper.chapterName) && (
                          <div className="mt-2.5 flex flex-wrap gap-1.5 text-[11px] font-bold">
                            {paper.subjectName && (
                              <span
                                className={`rounded-lg border px-2 py-0.5 ${subSurface}`}
                              >
                                {paper.subjectName}
                              </span>
                            )}
                            {paper.chapterName && (
                              <span
                                className={`rounded-lg border px-2 py-0.5 ${
                                  darkMode
                                    ? "border-violet-500/35 bg-violet-500/15 text-violet-300"
                                    : "border-purple-200 bg-purple-50 text-purple-700"
                                }`}
                              >
                                {paper.chapterName}
                              </span>
                            )}
                          </div>
                        )}

                        <div
                          className={`mt-4 grid grid-cols-2 gap-2 rounded-xl border p-3 text-xs ${subSurface}`}
                        >
                          <div className="flex items-center gap-1.5">
                            <Clock className="h-3.5 w-3.5 text-indigo-400 shrink-0" />
                            <span>{paper.durationMinutes} mins</span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <HelpCircle className="h-3.5 w-3.5 text-violet-400 shrink-0" />
                            <span>{paper.questionCount} Questions</span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <Award className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                            <span>Max: {paper.maxMarks}</span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <Calendar className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                            <span>
                              +{paper.positiveMarks} / {paper.negativeMarks}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="mt-4 pt-1 flex items-center gap-2">
                        {isInProgress ? (
                          <button
                            type="button"
                            onClick={() => handleContinuePaper(paper)}
                            className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-4 py-2.5 text-xs font-extrabold text-white shadow-xs transition hover:from-amber-600 hover:to-orange-600 cursor-pointer"
                          >
                            <PlayCircle className="h-4 w-4" />
                            <span>Continue Test</span>
                          </button>
                        ) : isSubmitted ? (
                          <>
                            <button
                              type="button"
                              onClick={() => handleViewResult(paper)}
                              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-3 py-2.5 text-xs font-bold text-white hover:from-emerald-500 hover:to-teal-500 transition cursor-pointer"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              <span>View Result</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleStartPaper(paper)}
                              className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-bold transition cursor-pointer ${subSurface}`}
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              <span>Retake</span>
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleStartPaper(paper)}
                            className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:from-indigo-500 hover:to-violet-500 cursor-pointer"
                          >
                            <span>Start Test</span>
                            <ArrowRight className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>

              {exam.pagination && exam.pagination.totalPages > 1 && (
                <PaginationControls
                  pagination={exam.pagination}
                  loading={papersLoading}
                  onPageChange={(nextPage) => applyFilterUpdate({}, nextPage)}
                  itemLabel="papers"
                />
              )}
            </>
          )}
        </section>

        {/* SYLLABUS OVERVIEW */}
        {exam.subjects.length > 0 && (
          <section className={`rounded-3xl border p-6 shadow-xs ${cardSurface}`}>
            <h2 className="text-base font-black">
              Configured Syllabus Subjects &amp; Chapters
            </h2>
            <p className={`mt-1 text-xs ${darkMode ? "text-slate-400" : "text-slate-500"}`}>
              Subjects and chapters configured for {exam.displayName}.
            </p>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {exam.subjects.map((sub) => (
                <div key={sub.id} className={`rounded-2xl border p-4 ${subSurface}`}>
                  <h3 className="text-sm font-extrabold">{sub.name}</h3>
                  {sub.chapters.length === 0 ? (
                    <p className="mt-1.5 text-xs text-slate-400">
                      General subject-level syllabus configured
                    </p>
                  ) : (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {sub.chapters.map((ch) => (
                        <span
                          key={ch.id}
                          className={`rounded-lg border px-2 py-0.5 text-[11px] font-medium ${
                            darkMode
                              ? "border-slate-700 bg-[#111833] text-slate-300"
                              : "border-slate-200 bg-white text-slate-600"
                          }`}
                        >
                          {ch.name}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}

export default function ExamDetailDashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#090d1f] text-slate-200">
          Loading Examination Workspace...
        </div>
      }
    >
      <ExamDashboardContent />
    </Suspense>
  );
}
