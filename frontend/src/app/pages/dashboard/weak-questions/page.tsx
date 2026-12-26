"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  CalendarCheck2,
  CalendarClock,
  CheckCircle2,
  Filter,
  Layers,
  Lock,
  PlayCircle,
  RotateCcw,
} from "lucide-react";
import {
  getAuthToken,
  getSafeImageSrc,
  type PaginationMeta,
} from "../../../../lib/apiClient";
import {
  bookmarkQuestion,
  fetchWeakQuestions,
  scheduleQuestionForRevision,
  unbookmarkQuestion,
  type WeakQuestionItem,
  type WeakSubjectGroup,
} from "../../../../lib/studentApi";
import { useStudentTheme } from "../../../../lib/studentTheme";
import { LatexRenderer } from "../../../components/LatexRenderer";
import { PaginationControls } from "../../../components/PaginationControls";

function formatShortDate(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function WeakQuestionsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { darkMode } = useStudentTheme("light");

  const initialExam = (searchParams.get("exam") || "").trim();
  const initialSubject = (searchParams.get("subject") || "").trim();
  const initialChapter = (searchParams.get("chapter") || "").trim();

  const [loading, setLoading] = useState(true);
  const [weakQuestions, setWeakQuestions] = useState<WeakQuestionItem[]>([]);
  const [groupedBySubject, setGroupedBySubject] = useState<WeakSubjectGroup[]>([]);
  const [filterOptions, setFilterOptions] = useState({
    exams: [] as string[],
    subjects: [] as string[],
    chapters: [] as string[],
  });
  const [totalWeakCount, setTotalWeakCount] = useState(0);
  const [pagination, setPagination] = useState<PaginationMeta | null>(null);
  const [page, setPage] = useState(1);

  const [examFilter, setExamFilter] = useState(initialExam);
  const [subjectFilter, setSubjectFilter] = useState(initialSubject);
  const [chapterFilter, setChapterFilter] = useState(initialChapter);
  const [viewMode, setViewMode] = useState<"grouped" | "all">(
    initialSubject || initialChapter ? "all" : "grouped"
  );
  const [banner, setBanner] = useState<{ type: "info" | "error"; text: string } | null>(
    null
  );

  // Sync URL query params if navigation pushes updated ?subject=...&chapter=...
  useEffect(() => {
    setExamFilter((searchParams.get("exam") || "").trim());
    setSubjectFilter((searchParams.get("subject") || "").trim());
    setChapterFilter((searchParams.get("chapter") || "").trim());
    setPage(1);
  }, [searchParams]);

  const loadWeak = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchWeakQuestions({
        exam: examFilter || undefined,
        subject: subjectFilter || undefined,
        chapter: chapterFilter || undefined,
        page,
        limit: 12,
      });
      setWeakQuestions(res.weakQuestions);
      setGroupedBySubject(res.groupedBySubject);
      setTotalWeakCount(res.totalWeakQuestions);
      if (res.filters) {
        setFilterOptions({
          exams: res.filters.exams || [],
          subjects: res.filters.subjects || [],
          chapters: res.filters.chapters || [],
        });
      }
      setPagination(res.pagination || null);
    } catch (err: unknown) {
      const status =
        typeof err === "object" && err !== null && "status" in err
          ? Number((err as { status?: unknown }).status)
          : 0;
      if (status === 401) {
        router.push("/login");
        return;
      }
      setBanner({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to load weak questions.",
      });
    } finally {
      setLoading(false);
    }
  }, [examFilter, subjectFilter, chapterFilter, page, router]);

  useEffect(() => {
    if (!getAuthToken()) {
      router.push("/login");
      return;
    }
    loadWeak();
  }, [loadWeak, router]);

  const handleToggleBookmark = async (item: WeakQuestionItem) => {
    try {
      if (item.isBookmarked) {
        await unbookmarkQuestion(item.questionId);
      } else {
        await bookmarkQuestion(item.questionId);
      }
      setWeakQuestions((prev) =>
        prev.map((q) =>
          q.questionId === item.questionId ? { ...q, isBookmarked: !q.isBookmarked } : q
        )
      );
      setBanner({
        type: "info",
        text: item.isBookmarked
          ? "Removed from Saved Questions."
          : "Saved question for later practice.",
      });
    } catch (err) {
      setBanner({
        type: "error",
        text: err instanceof Error ? err.message : "Bookmark update failed.",
      });
    }
  };

  const handleAddToRevision = async (item: WeakQuestionItem) => {
    try {
      const res = await scheduleQuestionForRevision(item.questionId, "WEAK_QUESTION");
      setWeakQuestions((prev) =>
        prev.map((q) =>
          q.questionId === item.questionId ? { ...q, inRevision: true } : q
        )
      );
      setBanner({
        type: "info",
        text: res.message || "Scheduled weak question for Today's Daily Revision.",
      });
    } catch (err) {
      setBanner({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to schedule revision.",
      });
    }
  };

  const handleClearFilters = () => {
    setExamFilter("");
    setSubjectFilter("");
    setChapterFilter("");
    setPage(1);
    if (typeof window !== "undefined" && window.location.search) {
      router.replace("/pages/dashboard/weak-questions");
    }
  };

  const hasActiveFilters = Boolean(examFilter || subjectFilter || chapterFilter);

  const cardSurface = darkMode
    ? "eh-student-card border-slate-800 bg-[#111833]"
    : "eh-student-card border-slate-200 bg-white";
  const subtleSurface = darkMode
    ? "eh-student-subtle border-slate-800 bg-[#0b1026]"
    : "eh-student-subtle border-slate-200 bg-slate-50";
  const headingColor = darkMode ? "text-white" : "text-slate-900";
  const mutedColor = darkMode ? "text-slate-400" : "text-slate-500";
  const selectClasses = darkMode
    ? "rounded-xl border border-slate-700 bg-[#0b1026] px-3 py-2 text-xs sm:text-sm font-semibold text-slate-100 outline-none focus:border-indigo-400"
    : "rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm font-semibold text-slate-900 outline-none focus:border-indigo-500";

  return (
    <div
      className={`eh-student-shell min-h-screen transition-colors ${
        darkMode ? "bg-[#090d1f] text-slate-100" : "bg-[#f8fafc] text-slate-900"
      }`}
    >
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-8 space-y-6">
        {/* TOP NAV BAR */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => router.push("/pages/dashboard")}
            className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
              darkMode
                ? "border-slate-800 bg-[#111833] text-slate-300 hover:border-indigo-500/40 hover:text-white"
                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Home</span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => router.push("/pages/dashboard/saved")}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                darkMode
                  ? "border-indigo-500/30 bg-indigo-500/10 text-indigo-300 hover:bg-indigo-500/20"
                  : "border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
              }`}
            >
              <BookmarkCheck className="h-3.5 w-3.5" />
              <span>Saved Questions</span>
            </button>

            <button
              type="button"
              onClick={() => router.push("/pages/dashboard/revision")}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                darkMode
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20"
                  : "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
              }`}
            >
              <CalendarCheck2 className="h-3.5 w-3.5" />
              <span>Revision Centre</span>
            </button>
          </div>
        </div>

        {/* HERO HEADER & GUIDANCE */}
        <section
          className={`rounded-3xl border p-6 sm:p-8 ${
            darkMode
              ? "border-indigo-500/25 bg-gradient-to-br from-[#111833] via-[#131b3a] to-[#1a1640]"
              : "border-indigo-100 bg-gradient-to-br from-white via-rose-50/30 to-indigo-50/60 shadow-xs"
          }`}
        >
          <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-2 max-w-2xl">
              <div
                className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-bold ${
                  darkMode
                    ? "border-rose-500/35 bg-rose-500/15 text-rose-300"
                    : "border-rose-200 bg-rose-50 text-rose-700"
                }`}
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                <span>Incorrect Attempt Tracker</span>
              </div>
              <h1 className={`text-2xl sm:text-3xl font-black tracking-tight ${headingColor}`}>
                Weak Questions Review ({totalWeakCount})
              </h1>
              <p className={`text-xs sm:text-sm leading-relaxed ${mutedColor}`}>
                <strong>Weak Questions</strong> are questions identified from your previous submitted tests where your selected answer was incorrect. Unattempted questions are never included here.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setViewMode("grouped")}
                className={`rounded-xl border px-4 py-2 text-xs font-bold cursor-pointer ${
                  viewMode === "grouped"
                    ? "border-indigo-500 bg-gradient-to-r from-indigo-600 to-violet-600 text-white"
                    : darkMode
                    ? "border-slate-700 bg-[#0b1026] text-slate-300"
                    : "border-slate-200 bg-white text-slate-700"
                }`}
              >
                Grouped by Subject &amp; Chapter
              </button>
              <button
                type="button"
                onClick={() => setViewMode("all")}
                className={`rounded-xl border px-4 py-2 text-xs font-bold cursor-pointer ${
                  viewMode === "all"
                    ? "border-indigo-500 bg-gradient-to-r from-indigo-600 to-violet-600 text-white"
                    : darkMode
                    ? "border-slate-700 bg-[#0b1026] text-slate-300"
                    : "border-slate-200 bg-white text-slate-700"
                }`}
              >
                All Questions
              </button>
            </div>
          </div>
        </section>

        {banner && (
          <div
            className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-4 py-3 text-xs font-bold ${
              banner.type === "error"
                ? darkMode
                  ? "border-rose-500/40 bg-rose-500/15 text-rose-200"
                  : "border-rose-200 bg-rose-50 text-rose-800"
                : darkMode
                ? "border-indigo-500/35 bg-indigo-500/15 text-indigo-200"
                : "border-indigo-200 bg-indigo-50 text-indigo-800"
            }`}
          >
            <span>{banner.text}</span>
            <button
              type="button"
              onClick={() => setBanner(null)}
              className="underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* FILTERS */}
        <section className={`rounded-2xl border p-4 sm:p-5 shadow-xs space-y-3 ${cardSurface}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className={`inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider ${mutedColor}`}>
              <Filter className="h-3.5 w-3.5 text-indigo-400" />
              Filter Weak Questions
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="inline-flex items-center gap-1 text-xs font-bold text-indigo-400 hover:underline cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Clear Filters</span>
              </button>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <select
              value={examFilter}
              onChange={(e) => {
                setExamFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter weak questions by examination"
              className={selectClasses}
            >
              <option value="">All Examinations</option>
              {filterOptions.exams.map((ex) => (
                <option key={ex} value={ex}>
                  {ex}
                </option>
              ))}
            </select>

            <select
              value={subjectFilter}
              onChange={(e) => {
                setSubjectFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter weak questions by subject"
              className={selectClasses}
            >
              <option value="">All Subjects</option>
              {filterOptions.subjects.map((sub) => (
                <option key={sub} value={sub}>
                  {sub}
                </option>
              ))}
            </select>

            <select
              value={chapterFilter}
              onChange={(e) => {
                setChapterFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter weak questions by chapter"
              className={selectClasses}
            >
              <option value="">All Chapters</option>
              {filterOptions.chapters.map((ch) => (
                <option key={ch} value={ch}>
                  {ch}
                </option>
              ))}
            </select>
          </div>
        </section>

        {/* CONTENT */}
        {loading ? (
          <div className="space-y-4">
            <div className={`h-40 animate-pulse rounded-2xl border ${cardSurface}`} />
            <div className={`h-40 animate-pulse rounded-2xl border ${cardSurface}`} />
          </div>
        ) : weakQuestions.length === 0 ? (
          <div
            className={`rounded-3xl border border-dashed p-8 sm:p-12 text-center space-y-4 ${cardSurface}`}
          >
            <div
              className={`mx-auto flex h-12 w-12 items-center justify-center rounded-2xl ${
                darkMode
                  ? "bg-rose-500/15 text-rose-300"
                  : "bg-rose-50 text-rose-600"
              }`}
            >
              <AlertTriangle className="h-6 w-6" />
            </div>
            <h2 className={`text-lg font-black ${headingColor}`}>
              {hasActiveFilters
                ? "No Weak Questions Match These Filters"
                : "No Weak Questions Recorded Yet"}
            </h2>
            <p className={`mx-auto max-w-md text-xs sm:text-sm ${mutedColor}`}>
              {hasActiveFilters
                ? "Try clearing your exam, subject, or chapter filter to inspect all incorrect questions."
                : "Questions answered incorrectly in submitted exams appear here automatically so you can turn mistakes into mastery."}
            </p>
            <div className="flex flex-wrap justify-center gap-3 pt-1">
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className={`rounded-xl border px-4 py-2 text-xs font-bold cursor-pointer ${
                    darkMode
                      ? "border-slate-700 bg-[#0b1026] text-slate-200"
                      : "border-slate-200 bg-slate-50 text-slate-700"
                  }`}
                >
                  Clear Filters
                </button>
              )}
              <button
                type="button"
                onClick={() => router.push("/pages/dashboard#tests-section")}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-2.5 text-xs font-bold text-white cursor-pointer"
              >
                <span>Browse Practice Tests</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        ) : (
          <>
            {viewMode === "grouped" && groupedBySubject.length > 0 && (
              <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {groupedBySubject.map((grp) => (
                  <div
                    key={grp.subject}
                    className={`rounded-2xl border p-5 shadow-xs space-y-3 ${cardSurface}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h2 className={`flex items-center gap-2 text-base font-black ${headingColor}`}>
                        <Layers className="h-4 w-4 text-rose-400" />
                        <span>{grp.subject}</span>
                      </h2>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${
                          darkMode
                            ? "border-rose-500/35 bg-rose-500/15 text-rose-300"
                            : "border-rose-200 bg-rose-50 text-rose-700"
                        }`}
                      >
                        {grp.totalCount} missed
                      </span>
                    </div>

                    <div className="space-y-1.5">
                      {grp.chapters.map((ch) => (
                        <button
                          key={ch.chapter}
                          type="button"
                          onClick={() => {
                            setSubjectFilter(grp.subject);
                            setChapterFilter(
                              chapterFilter.toLowerCase() === ch.chapter.toLowerCase()
                                ? ""
                                : ch.chapter
                            );
                            setPage(1);
                          }}
                          className={`w-full flex items-center justify-between rounded-xl border px-3 py-2 text-xs transition cursor-pointer ${
                            chapterFilter.toLowerCase() === ch.chapter.toLowerCase()
                              ? darkMode
                                ? "border-indigo-500 bg-indigo-500/20 text-white"
                                : "border-indigo-400 bg-indigo-50 text-indigo-900"
                              : `${subtleSurface} ${headingColor} hover:border-indigo-400`
                          }`}
                        >
                          <span className="font-semibold truncate">{ch.chapter}</span>
                          <span className="font-bold text-rose-400 shrink-0 ml-2">
                            {ch.count}
                          </span>
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setSubjectFilter(
                          subjectFilter.toLowerCase() === grp.subject.toLowerCase()
                            ? ""
                            : grp.subject
                        );
                        setChapterFilter("");
                        setPage(1);
                      }}
                      className={`w-full rounded-xl border py-2 text-xs font-bold transition cursor-pointer ${
                        darkMode
                          ? "border-slate-700 bg-[#0b1026] text-slate-200 hover:border-indigo-400"
                          : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      {subjectFilter.toLowerCase() === grp.subject.toLowerCase()
                        ? "Show All Subjects"
                        : `Filter ${grp.subject}`}
                    </button>
                  </div>
                ))}
              </section>
            )}

            <section className="space-y-4">
              {weakQuestions.map((q) => (
                <article
                  key={q.questionId}
                  className={`rounded-2xl border p-5 sm:p-6 shadow-xs space-y-4 ${cardSurface}`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                      <span
                        className={`rounded-lg border px-2.5 py-1 ${
                          darkMode
                            ? "border-rose-500/35 bg-rose-500/15 text-rose-300"
                            : "border-rose-200 bg-rose-50 text-rose-700"
                        }`}
                      >
                        Missed {q.incorrectCount}x
                      </span>
                      <span
                        className={`rounded-lg border px-2.5 py-1 ${
                          darkMode
                            ? "border-indigo-500/35 bg-indigo-500/15 text-indigo-300"
                            : "border-indigo-200 bg-indigo-50 text-indigo-700"
                        }`}
                      >
                        {q.subject}
                      </span>
                      <span
                        className={`rounded-lg border px-2.5 py-1 ${
                          darkMode
                            ? "border-slate-700 bg-[#0b1026] text-slate-300"
                            : "border-slate-200 bg-slate-100 text-slate-700"
                        }`}
                      >
                        {q.chapter}
                      </span>
                      <span className={`text-[11px] font-semibold ${mutedColor}`}>
                        &bull; {q.examName} ({q.shiftName}) &bull; Attempted{" "}
                        {formatShortDate(q.lastAttemptedAt)}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {q.shiftId && (
                        <button
                          type="button"
                          onClick={() =>
                            router.push(
                              `/pages/dashboard/jee-mains/instructions?shiftId=${encodeURIComponent(
                                q.shiftId
                              )}&returnTo=${encodeURIComponent("/pages/dashboard/weak-questions")}`
                            )
                          }
                          className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                        >
                          <PlayCircle className="h-3.5 w-3.5" />
                          <span>Practice Again</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleToggleBookmark(q)}
                        className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold cursor-pointer ${
                          q.isBookmarked
                            ? darkMode
                              ? "border-amber-500/40 bg-amber-500/15 text-amber-300"
                              : "border-amber-200 bg-amber-50 text-amber-800"
                            : darkMode
                            ? "border-slate-700 bg-[#0b1026] text-slate-200 hover:border-indigo-400"
                            : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        {q.isBookmarked ? (
                          <BookmarkCheck className="h-3.5 w-3.5" />
                        ) : (
                          <Bookmark className="h-3.5 w-3.5" />
                        )}
                        <span>{q.isBookmarked ? "Saved" : "Save Question"}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleAddToRevision(q)}
                        disabled={q.inRevision}
                        className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold ${
                          q.inRevision
                            ? darkMode
                              ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
                              : "border-emerald-200 bg-emerald-50 text-emerald-700"
                            : darkMode
                            ? "border-indigo-500/35 bg-indigo-500/15 text-indigo-200 hover:bg-indigo-500/25 cursor-pointer"
                            : "border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 cursor-pointer"
                        }`}
                      >
                        {q.inRevision ? (
                          <>
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>In Revision</span>
                          </>
                        ) : (
                          <>
                            <CalendarClock className="h-3.5 w-3.5" />
                            <span>Add to Revision</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  <div className={`text-sm sm:text-base font-semibold ${headingColor}`}>
                    <LatexRenderer text={q.questionText} />
                  </div>

                  {getSafeImageSrc(q.imageUrl, true) && (
                    <img
                      src={getSafeImageSrc(q.imageUrl, true)!}
                      alt="Weak question diagram"
                      className={`max-h-56 rounded-xl border object-contain ${
                        darkMode ? "border-slate-700 bg-slate-900" : "border-slate-200 bg-white"
                      }`}
                    />
                  )}

                  <div className="grid gap-2 sm:grid-cols-2">
                    {(["A", "B", "C", "D"] as const).map((optKey) => {
                      const val = q[`option${optKey}`];
                      if (!val) return null;
                      const isCorrect =
                        !q.answerLockedDuringActiveAttempt && q.correctOption === optKey;
                      const isWrongSelected = q.lastSelectedOption === optKey;
                      return (
                        <div
                          key={optKey}
                          className={`rounded-xl border px-4 py-2.5 text-sm ${
                            isCorrect
                              ? darkMode
                                ? "border-emerald-500/50 bg-emerald-500/15 font-bold text-emerald-200"
                                : "border-emerald-300 bg-emerald-50 font-bold text-emerald-900"
                              : isWrongSelected
                              ? darkMode
                                ? "border-rose-500/45 bg-rose-500/15 font-bold text-rose-200"
                                : "border-rose-200 bg-rose-50 font-bold text-rose-800"
                              : `${subtleSurface} ${headingColor}`
                          }`}
                        >
                          <span className="mr-2 font-black">{optKey}.</span>
                          <LatexRenderer text={val} />
                        </div>
                      );
                    })}
                  </div>

                  <div className="grid gap-2 sm:grid-cols-2 text-xs">
                    <div
                      className={`rounded-xl border px-4 py-2.5 font-bold ${
                        darkMode
                          ? "border-rose-500/35 bg-rose-500/15 text-rose-200"
                          : "border-rose-200 bg-rose-50 text-rose-800"
                      }`}
                    >
                      Your Last Answer: {q.lastSelectedOption}
                    </div>
                    {q.answerLockedDuringActiveAttempt ? (
                      <div
                        className={`flex items-center gap-2 rounded-xl border px-4 py-2.5 font-bold ${
                          darkMode
                            ? "border-amber-500/40 bg-amber-500/10 text-amber-200"
                            : "border-amber-200 bg-amber-50 text-amber-800"
                        }`}
                      >
                        <Lock className="h-3.5 w-3.5 shrink-0" />
                        <span>Correct answer hidden during active retake</span>
                      </div>
                    ) : (
                      <div
                        className={`rounded-xl border px-4 py-2.5 font-bold ${
                          darkMode
                            ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-200"
                            : "border-emerald-200 bg-emerald-50 text-emerald-800"
                        }`}
                      >
                        Correct Answer: {q.correctOption ?? "Unavailable"}
                      </div>
                    )}
                  </div>

                  {q.answerLockedDuringActiveAttempt ? (
                    <div
                      className={`flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-semibold ${
                        darkMode
                          ? "border-amber-500/40 bg-amber-500/10 text-amber-200"
                          : "border-amber-200 bg-amber-50 text-amber-800"
                      }`}
                    >
                      <Lock className="h-4 w-4 shrink-0" />
                      <span>
                        Official answer and explanation are hidden while an active attempt for this paper is in progress.
                      </span>
                    </div>
                  ) : (
                    q.explanation && (
                      <div className={`rounded-xl border p-4 text-xs ${subtleSurface}`}>
                        <p className={`font-bold mb-1 ${headingColor}`}>Explanation:</p>
                        <div className={mutedColor}>
                          <LatexRenderer text={q.explanation} />
                        </div>
                      </div>
                    )
                  )}
                </article>
              ))}

              <PaginationControls
                pagination={pagination}
                loading={loading}
                onPageChange={setPage}
                itemLabel="weak questions"
                darkMode={darkMode}
              />
            </section>
          </>
        )}
      </div>
    </div>
  );
}

export default function WeakQuestionsPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center text-sm text-slate-400">
          Loading weak questions...
        </div>
      }
    >
      <WeakQuestionsContent />
    </Suspense>
  );
}
