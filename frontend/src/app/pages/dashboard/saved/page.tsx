"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookmarkCheck,
  CalendarClock,
  CheckCircle2,
  Eye,
  Filter,
  Lock,
  Pencil,
  RotateCcw,
  Save,
  Search,
  StickyNote,
  Trash2,
} from "lucide-react";
import {
  getAuthToken,
  getSafeImageSrc,
  type PaginationMeta,
} from "../../../../lib/apiClient";
import {
  bookmarkQuestion,
  fetchSavedQuestions,
  scheduleQuestionForRevision,
  unbookmarkQuestion,
  type SavedQuestionItem,
} from "../../../../lib/studentApi";
import { useStudentTheme } from "../../../../lib/studentTheme";
import { LatexRenderer } from "../../../components/LatexRenderer";
import { PaginationControls } from "../../../components/PaginationControls";

export default function SavedQuestionsPage() {
  const router = useRouter();
  const { darkMode } = useStudentTheme("light");

  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<SavedQuestionItem[]>([]);
  const [totalSavedCount, setTotalSavedCount] = useState(0);
  const [pagination, setPagination] = useState<PaginationMeta | null>(null);
  const [page, setPage] = useState(1);

  const [filters, setFilters] = useState({
    exams: [] as string[],
    subjects: [] as string[],
    chapters: [] as string[],
    difficulties: [] as string[],
  });
  const [selectedExam, setSelectedExam] = useState("");
  const [selectedSubject, setSelectedSubject] = useState("");
  const [selectedChapter, setSelectedChapter] = useState("");
  const [selectedDifficulty, setSelectedDifficulty] = useState("");
  const [searchQuery, setSearchQuery] = useState("");

  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState("");
  const [savingNoteId, setSavingNoteId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: "info" | "error"; text: string } | null>(
    null
  );

  const loadBookmarks = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchSavedQuestions({
        exam: selectedExam || undefined,
        subject: selectedSubject || undefined,
        chapter: selectedChapter || undefined,
        difficulty: selectedDifficulty || undefined,
        search: searchQuery || undefined,
        page,
        limit: 12,
      });
      setItems(res.savedQuestions);
      setTotalSavedCount(res.totalSavedCount ?? res.savedQuestionIds.length);
      setFilters({
        exams: res.filters.exams || [],
        subjects: res.filters.subjects || [],
        chapters: res.filters.chapters || [],
        difficulties: res.filters.difficulties || [],
      });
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
        text: err instanceof Error ? err.message : "Failed to load saved questions.",
      });
    } finally {
      setLoading(false);
    }
  }, [
    selectedExam,
    selectedSubject,
    selectedChapter,
    selectedDifficulty,
    searchQuery,
    page,
    router,
  ]);

  useEffect(() => {
    if (!getAuthToken()) {
      router.push("/login");
      return;
    }
    loadBookmarks();
  }, [loadBookmarks, router]);

  const handleUnbookmark = async (questionId: string) => {
    try {
      await unbookmarkQuestion(questionId);
      setItems((prev) => prev.filter((i) => i.questionId !== questionId));
      setTotalSavedCount((c) => Math.max(0, c - 1));
      setPagination((prev) =>
        prev ? { ...prev, total: Math.max(0, prev.total - 1) } : prev
      );
      setBanner({ type: "info", text: "Removed from Saved Questions." });
    } catch (err) {
      setBanner({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to remove bookmark.",
      });
    }
  };

  const handleScheduleRevision = async (questionId: string) => {
    try {
      const res = await scheduleQuestionForRevision(questionId, "BOOKMARK");
      setItems((prev) =>
        prev.map((i) =>
          i.questionId === questionId ? { ...i, inRevision: true } : i
        )
      );
      setBanner({
        type: "info",
        text: res.message || "Scheduled for Today's Daily Revision.",
      });
    } catch (err) {
      setBanner({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to schedule revision.",
      });
    }
  };

  const handleSaveNote = async (questionId: string) => {
    setSavingNoteId(questionId);
    try {
      const clean = noteDraft.trim();
      await bookmarkQuestion(questionId, clean);
      setItems((prev) =>
        prev.map((item) =>
          item.questionId === questionId ? { ...item, note: clean || null } : item
        )
      );
      setEditingNoteId(null);
      setBanner({
        type: "info",
        text: clean ? "Personal note saved." : "Personal note cleared.",
      });
    } catch (err) {
      setBanner({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to update note.",
      });
    } finally {
      setSavingNoteId(null);
    }
  };

  const handleResetFilters = () => {
    setSelectedExam("");
    setSelectedSubject("");
    setSelectedChapter("");
    setSelectedDifficulty("");
    setSearchQuery("");
    setPage(1);
  };

  const hasActiveFilters = Boolean(
    selectedExam || selectedSubject || selectedChapter || selectedDifficulty || searchQuery
  );

  const cardSurface = darkMode
    ? "eh-student-card border-slate-800 bg-[#111833]"
    : "eh-student-card border-slate-200 bg-white";
  const subtleSurface = darkMode
    ? "eh-student-subtle border-slate-800 bg-[#0b1026]"
    : "eh-student-subtle border-slate-200 bg-slate-50";
  const headingColor = darkMode ? "text-white" : "text-slate-900";
  const mutedColor = darkMode ? "text-slate-400" : "text-slate-500";
  const inputClasses = darkMode
    ? "rounded-xl border border-slate-700 bg-[#0b1026] px-3 py-2 text-xs sm:text-sm text-slate-100 placeholder:text-slate-500 outline-none focus:border-indigo-400"
    : "rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-indigo-500";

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
              onClick={() => router.push("/pages/dashboard/revision")}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                darkMode
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20"
                  : "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
              }`}
            >
              <CalendarClock className="h-3.5 w-3.5" />
              <span>Revision Centre</span>
            </button>

            <button
              type="button"
              onClick={() => router.push("/pages/dashboard/weak-questions")}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                darkMode
                  ? "border-rose-500/30 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20"
                  : "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
              }`}
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              <span>Weak Questions</span>
            </button>
          </div>
        </div>

        {/* HERO HEADER & GUIDANCE */}
        <section
          className={`rounded-3xl border p-6 sm:p-8 ${
            darkMode
              ? "border-indigo-500/25 bg-gradient-to-br from-[#111833] via-[#131b3a] to-[#1a1640]"
              : "border-indigo-100 bg-gradient-to-br from-white via-indigo-50/40 to-violet-50/60 shadow-xs"
          }`}
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-2 max-w-2xl">
              <div
                className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-bold ${
                  darkMode
                    ? "border-indigo-500/35 bg-indigo-500/15 text-indigo-300"
                    : "border-indigo-200 bg-indigo-50 text-indigo-700"
                }`}
              >
                <BookmarkCheck className="h-3.5 w-3.5" />
                <span>Saved Questions Library</span>
              </div>
              <h1 className={`text-2xl sm:text-3xl font-black tracking-tight ${headingColor}`}>
                Your Bookmarked Questions
              </h1>
              <p className={`text-xs sm:text-sm leading-relaxed ${mutedColor}`}>
                <strong>Saved Questions</strong> are questions you bookmarked for later practice, personal notes, and scheduled daily revision.
              </p>
            </div>

            <div
              className={`rounded-2xl border px-5 py-3.5 text-center shrink-0 ${
                darkMode
                  ? "border-indigo-500/30 bg-[#0b1026]/80"
                  : "border-indigo-100 bg-white/90"
              }`}
            >
              <span className={`block text-[10px] font-bold uppercase ${mutedColor}`}>
                Total Saved
              </span>
              <span className={`mt-0.5 block text-3xl font-black ${headingColor}`}>
                {totalSavedCount}
              </span>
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
              Search &amp; Filter Bookmarks
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1 text-xs font-bold text-indigo-400 hover:underline cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Reset Filters</span>
              </button>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Search question text..."
                aria-label="Search saved question text"
                className={`w-full pl-9 ${inputClasses}`}
              />
            </div>

            <select
              value={selectedExam}
              onChange={(e) => {
                setSelectedExam(e.target.value);
                setPage(1);
              }}
              aria-label="Filter saved questions by exam"
              className={inputClasses}
            >
              <option value="">All Examinations</option>
              {filters.exams.map((ex) => (
                <option key={ex} value={ex}>
                  {ex}
                </option>
              ))}
            </select>

            <select
              value={selectedSubject}
              onChange={(e) => {
                setSelectedSubject(e.target.value);
                setPage(1);
              }}
              aria-label="Filter saved questions by subject"
              className={inputClasses}
            >
              <option value="">All Subjects</option>
              {filters.subjects.map((sub) => (
                <option key={sub} value={sub}>
                  {sub}
                </option>
              ))}
            </select>

            <select
              value={selectedChapter}
              onChange={(e) => {
                setSelectedChapter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter saved questions by chapter"
              className={inputClasses}
            >
              <option value="">All Chapters</option>
              {filters.chapters.map((ch) => (
                <option key={ch} value={ch}>
                  {ch}
                </option>
              ))}
            </select>

            <select
              value={selectedDifficulty}
              onChange={(e) => {
                setSelectedDifficulty(e.target.value);
                setPage(1);
              }}
              aria-label="Filter saved questions by difficulty"
              className={inputClasses}
            >
              <option value="">All Difficulties</option>
              {filters.difficulties.map((diff) => (
                <option key={diff} value={diff}>
                  {diff}
                </option>
              ))}
            </select>
          </div>
        </section>

        {/* LIST / LOADING / EMPTY STATE */}
        {loading ? (
          <div className="space-y-4">
            <div className={`h-44 animate-pulse rounded-2xl border ${cardSurface}`} />
            <div className={`h-44 animate-pulse rounded-2xl border ${cardSurface}`} />
          </div>
        ) : items.length === 0 ? (
          <div
            className={`rounded-3xl border border-dashed p-8 sm:p-12 text-center space-y-4 ${cardSurface}`}
          >
            <div
              className={`mx-auto flex h-12 w-12 items-center justify-center rounded-2xl ${
                darkMode
                  ? "bg-indigo-500/15 text-indigo-300"
                  : "bg-indigo-50 text-indigo-600"
              }`}
            >
              <BookmarkCheck className="h-6 w-6" />
            </div>
            <h2 className={`text-lg font-black ${headingColor}`}>
              {hasActiveFilters
                ? "No Saved Questions Match These Filters"
                : "No Saved Questions Yet"}
            </h2>
            <p className={`mx-auto max-w-md text-xs sm:text-sm ${mutedColor}`}>
              {hasActiveFilters
                ? "Clear one or more filters to view all of your bookmarked questions."
                : "Bookmark questions while solving practice papers or reviewing your mistakes to keep them organized here."}
            </p>
            <div className="flex flex-wrap justify-center gap-3 pt-1">
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleResetFilters}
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
          <div className="space-y-4">
            {items.map((q) => {
              const isRevealed = Boolean(revealedIds[q.questionId]);
              const isEditingNote = editingNoteId === q.questionId;

              return (
                <article
                  key={q.bookmarkId}
                  className={`rounded-2xl border p-5 sm:p-6 shadow-xs space-y-4 ${cardSurface}`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                      <span
                        className={`rounded-lg border px-2.5 py-1 ${
                          darkMode
                            ? "border-indigo-500/35 bg-indigo-500/15 text-indigo-300"
                            : "border-indigo-200 bg-indigo-50 text-indigo-700"
                        }`}
                      >
                        {q.examName}
                      </span>
                      <span
                        className={`rounded-lg border px-2.5 py-1 ${
                          darkMode
                            ? "border-violet-500/35 bg-violet-500/15 text-violet-300"
                            : "border-blue-200 bg-blue-50 text-blue-700"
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
                      <span
                        className={`rounded-lg border px-2.5 py-1 ${
                          darkMode
                            ? "border-slate-700 bg-[#0b1026] text-slate-400"
                            : "border-slate-200 bg-slate-50 text-slate-600"
                        }`}
                      >
                        {q.difficulty}
                      </span>
                      <span className={`text-[11px] font-semibold ${mutedColor}`}>
                        &bull; {q.shiftName}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => handleScheduleRevision(q.questionId)}
                        disabled={q.inRevision}
                        className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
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

                      <button
                        type="button"
                        onClick={() => handleUnbookmark(q.questionId)}
                        className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                          darkMode
                            ? "border-rose-500/35 bg-rose-500/15 text-rose-300 hover:bg-rose-500/25"
                            : "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                        }`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Remove</span>
                      </button>
                    </div>
                  </div>

                  <div className={`text-sm sm:text-base font-semibold ${headingColor}`}>
                    <LatexRenderer text={q.questionText} />
                  </div>

                  {getSafeImageSrc(q.imageUrl, true) && (
                    <img
                      src={getSafeImageSrc(q.imageUrl, true)!}
                      alt="Question diagram"
                      className={`max-h-56 rounded-xl border object-contain ${
                        darkMode ? "border-slate-700 bg-slate-900" : "border-slate-200 bg-white"
                      }`}
                    />
                  )}

                  <div className="grid gap-2 sm:grid-cols-2">
                    {(["A", "B", "C", "D"] as const).map((optKey) => {
                      const optVal = q[`option${optKey}`];
                      if (!optVal) return null;
                      const isCorrect =
                        isRevealed &&
                        !q.answerLockedDuringActiveAttempt &&
                        q.correctOption === optKey;
                      return (
                        <div
                          key={optKey}
                          className={`rounded-xl border px-4 py-2.5 text-sm ${
                            isCorrect
                              ? darkMode
                                ? "border-emerald-500/50 bg-emerald-500/15 font-bold text-emerald-200"
                                : "border-emerald-300 bg-emerald-50 font-bold text-emerald-900"
                              : `${subtleSurface} ${headingColor}`
                          }`}
                        >
                          <span className="mr-2 font-black">{optKey}.</span>
                          <LatexRenderer text={optVal} />
                        </div>
                      );
                    })}
                  </div>

                  {/* Personal Note Section */}
                  <div className={`rounded-xl border p-3.5 space-y-2 ${subtleSurface}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className={`inline-flex items-center gap-1.5 text-xs font-bold ${mutedColor}`}>
                        <StickyNote className="h-3.5 w-3.5 text-amber-400" />
                        Personal Note
                      </span>
                      {!isEditingNote && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingNoteId(q.questionId);
                            setNoteDraft(q.note || "");
                          }}
                          className="inline-flex items-center gap-1 text-xs font-bold text-indigo-400 hover:underline cursor-pointer"
                        >
                          <Pencil className="h-3 w-3" />
                          <span>{q.note ? "Edit Note" : "Add Note"}</span>
                        </button>
                      )}
                    </div>

                    {isEditingNote ? (
                      <div className="space-y-2">
                        <textarea
                          rows={2}
                          maxLength={500}
                          value={noteDraft}
                          onChange={(e) => setNoteDraft(e.target.value)}
                          placeholder="Add formula hint, mistake reason, or reminder (max 500 chars)..."
                          className={`w-full ${inputClasses}`}
                        />
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={savingNoteId === q.questionId}
                            onClick={() => handleSaveNote(q.questionId)}
                            className="inline-flex items-center gap-1 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                          >
                            <Save className="h-3 w-3" />
                            <span>Save Note</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingNoteId(null)}
                            className={`rounded-xl border px-3 py-1.5 text-xs font-bold cursor-pointer ${
                              darkMode
                                ? "border-slate-700 bg-[#111833] text-slate-300"
                                : "border-slate-200 bg-white text-slate-600"
                            }`}
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className={`text-xs ${q.note ? headingColor : mutedColor}`}>
                        {q.note || "No personal note added yet."}
                      </p>
                    )}
                  </div>

                  {/* Answer & Explanation (Protected by existing backend disclosure rules) */}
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
                        Official answer &amp; explanation are hidden while an active test attempt is in progress or until this shift is submitted.
                      </span>
                    </div>
                  ) : !isRevealed ? (
                    <button
                      type="button"
                      onClick={() =>
                        setRevealedIds((p) => ({ ...p, [q.questionId]: true }))
                      }
                      className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold cursor-pointer ${
                        darkMode
                          ? "border-slate-700 bg-[#0b1026] text-slate-200 hover:border-indigo-400"
                          : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>Review Answer &amp; Explanation</span>
                    </button>
                  ) : (
                    <div
                      className={`rounded-xl border p-4 text-xs space-y-1.5 ${
                        darkMode
                          ? "border-emerald-500/35 bg-emerald-500/10"
                          : "border-emerald-200 bg-emerald-50/60"
                      }`}
                    >
                      <p className={`font-black ${darkMode ? "text-emerald-300" : "text-emerald-900"}`}>
                        Correct Answer: {q.correctOption || "Unavailable"}
                      </p>
                      {q.explanation && (
                        <div className={darkMode ? "text-slate-200" : "text-slate-700"}>
                          <LatexRenderer text={q.explanation} />
                        </div>
                      )}
                    </div>
                  )}
                </article>
              );
            })}

            <PaginationControls
              pagination={pagination}
              loading={loading}
              onPageChange={setPage}
              itemLabel="saved questions"
              darkMode={darkMode}
            />
          </div>
        )}
      </div>
    </div>
  );
}
