"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Award,
  BookmarkCheck,
  CalendarCheck2,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  Layers,
  Lock,
  PlayCircle,
  RotateCcw,
  Sparkles,
  Trash2,
  XCircle,
} from "lucide-react";
import { getAuthToken, getSafeImageSrc } from "../../../../lib/apiClient";
import {
  completeRevisionReview,
  fetchRevisionQueue,
  removeRevisionItem,
  type RevisionQueueItem,
  type RevisionSubjectBreakdown,
} from "../../../../lib/studentApi";
import { useStudentTheme } from "../../../../lib/studentTheme";
import { HelpHint } from "../../../components/student/HelpHint";
import { LatexRenderer } from "../../../components/LatexRenderer";

const INTERVAL_STEPS = [1, 3, 7, 14, 30];

function previewNextIntervalDays(
  currentInterval: number,
  outcome: "mastered" | "needs_work"
): number {
  if (outcome === "needs_work") return 1;
  const idx = INTERVAL_STEPS.findIndex((step) => step > Number(currentInterval || 0));
  if (idx === -1) return INTERVAL_STEPS[INTERVAL_STEPS.length - 1];
  return INTERVAL_STEPS[idx];
}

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

export default function DailyRevisionPage() {
  const router = useRouter();
  const { darkMode } = useStudentTheme("light");

  const [loading, setLoading] = useState(true);
  const [dueToday, setDueToday] = useState<RevisionQueueItem[]>([]);
  const [upcoming, setUpcoming] = useState<RevisionQueueItem[]>([]);
  const [breakdownBySubject, setBreakdownBySubject] = useState<
    RevisionSubjectBreakdown[]
  >([]);
  const [reviewedTodayCount, setReviewedTodayCount] = useState(0);
  const [totalScheduledCount, setTotalScheduledCount] = useState(0);
  const [banner, setBanner] = useState<{ type: "info" | "error"; text: string } | null>(
    null
  );

  // Focused Revision Session State
  const [sessionActive, setSessionActive] = useState(false);
  const [sessionComplete, setSessionComplete] = useState(false);
  const [sessionItems, setSessionItems] = useState<RevisionQueueItem[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOptions, setSelectedOptions] = useState<Record<string, string>>({});
  const [checkedAnswers, setCheckedAnswers] = useState<Record<string, boolean>>({});
  const [completedOutcomes, setCompletedOutcomes] = useState<
    Record<string, "mastered" | "needs_work">
  >({});
  const [submittingId, setSubmittingId] = useState<string | null>(null);

  const loadQueue = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchRevisionQueue();
      setDueToday(res.dueToday);
      setUpcoming(res.upcoming);
      setReviewedTodayCount(res.reviewedTodayCount);
      setTotalScheduledCount(res.totalCount);
      setBreakdownBySubject(res.breakdownBySubject || []);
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
        text: err instanceof Error ? err.message : "Failed to load revision queue.",
      });
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    if (!getAuthToken()) {
      router.push("/login");
      return;
    }
    loadQueue();
  }, [loadQueue, router]);

  const handleStartFocusedSession = () => {
    if (dueToday.length === 0) return;
    setSessionItems(dueToday);
    setCurrentIndex(0);
    setSelectedOptions({});
    setCheckedAnswers({});
    setCompletedOutcomes({});
    setSessionComplete(false);
    setSessionActive(true);
    setBanner(null);
  };

  const handleExitFocusedSession = async () => {
    setSessionActive(false);
    setSessionComplete(false);
    await loadQueue();
  };

  const handleRemove = async (questionId: string) => {
    try {
      await removeRevisionItem(questionId);
      setBanner({ type: "info", text: "Removed question from revision queue." });
      await loadQueue();
    } catch (err) {
      setBanner({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to remove item.",
      });
    }
  };

  const handleCompleteInSession = async (
    item: RevisionQueueItem,
    outcome: "mastered" | "needs_work"
  ) => {
    if (submittingId || completedOutcomes[item.questionId]) return;
    setSubmittingId(item.questionId);
    try {
      const res = await completeRevisionReview(item.questionId, outcome);
      setCompletedOutcomes((prev) => ({ ...prev, [item.questionId]: outcome }));
      setBanner({ type: "info", text: res.message });

      // Advance to next unreviewed item or show summary when done
      const updatedOutcomes = { ...completedOutcomes, [item.questionId]: outcome };
      const allReviewed = sessionItems.every((s) => Boolean(updatedOutcomes[s.questionId]));
      if (allReviewed) {
        setSessionComplete(true);
        await loadQueue();
      } else if (currentIndex < sessionItems.length - 1) {
        setCurrentIndex((prev) => prev + 1);
      }
    } catch (err: unknown) {
      const status =
        typeof err === "object" && err !== null && "status" in err
          ? Number((err as { status?: unknown }).status)
          : 0;
      if (status === 409) {
        setCompletedOutcomes((prev) => ({ ...prev, [item.questionId]: outcome }));
        setBanner({
          type: "info",
          text: "Already reviewed for the current revision cycle.",
        });
      } else {
        setBanner({
          type: "error",
          text: err instanceof Error ? err.message : "Failed to record review.",
        });
      }
    } finally {
      setSubmittingId(null);
    }
  };

  const dailyTotalTarget = dueToday.length + reviewedTodayCount;
  const dailyProgressPct =
    dailyTotalTarget > 0 ? Math.round((reviewedTodayCount / dailyTotalTarget) * 100) : 0;

  const sessionStats = useMemo(() => {
    const reviewedList = Object.values(completedOutcomes);
    const masteredCount = reviewedList.filter((o) => o === "mastered").length;
    const needsWorkCount = reviewedList.filter((o) => o === "needs_work").length;

    let checkedTotal = 0;
    let checkedCorrect = 0;
    for (const s of sessionItems) {
      if (
        checkedAnswers[s.questionId] &&
        !s.answerLockedDuringActiveAttempt &&
        selectedOptions[s.questionId] &&
        s.correctOption
      ) {
        checkedTotal += 1;
        if (selectedOptions[s.questionId] === s.correctOption) {
          checkedCorrect += 1;
        }
      }
    }
    return {
      reviewedCount: reviewedList.length,
      masteredCount,
      needsWorkCount,
      checkedTotal,
      checkedCorrect,
    };
  }, [completedOutcomes, sessionItems, checkedAnswers, selectedOptions]);

  const cardSurface = darkMode
    ? "eh-student-card border-slate-800 bg-[#111833]"
    : "eh-student-card border-slate-200 bg-white";
  const subtleSurface = darkMode
    ? "eh-student-subtle border-slate-800 bg-[#0b1026]"
    : "eh-student-subtle border-slate-200 bg-slate-50";
  const headingColor = darkMode ? "text-white" : "text-slate-900";
  const mutedColor = darkMode ? "text-slate-400" : "text-slate-500";

  const activeItem = sessionItems[currentIndex] || null;
  const activeSelected = activeItem ? selectedOptions[activeItem.questionId] || "" : "";
  const activeChecked = activeItem ? Boolean(checkedAnswers[activeItem.questionId]) : false;
  const activeRecordedOutcome = activeItem
    ? completedOutcomes[activeItem.questionId] || null
    : null;

  return (
    <div
      className={`eh-student-shell min-h-screen transition-colors ${
        darkMode ? "bg-[#090d1f] text-slate-100" : "bg-[#f8fafc] text-slate-900"
      }`}
    >
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-8 space-y-6">
        {/* TOP NAVIGATION BAR */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          {sessionActive ? (
            <button
              type="button"
              onClick={handleExitFocusedSession}
              className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                darkMode
                  ? "border-slate-800 bg-[#111833] text-slate-300 hover:border-indigo-500/40 hover:text-white"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to Revision Centre</span>
            </button>
          ) : (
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
          )}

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

        {banner && (
          <div
            className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-4 py-3 text-xs font-bold ${
              banner.type === "error"
                ? darkMode
                  ? "border-rose-500/40 bg-rose-500/15 text-rose-200"
                  : "border-rose-200 bg-rose-50 text-rose-800"
                : darkMode
                ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-200"
                : "border-emerald-200 bg-emerald-50 text-emerald-800"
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

        {/* FOCUSED REVISION MODE */}
        {sessionActive ? (
          sessionComplete ? (
            <section
              className={`rounded-3xl border p-8 sm:p-10 text-center space-y-5 shadow-xs ${cardSurface}`}
            >
              <div
                className={`mx-auto flex h-14 w-14 items-center justify-center rounded-2xl ${
                  darkMode
                    ? "bg-emerald-500/15 text-emerald-300"
                    : "bg-emerald-50 text-emerald-600"
                }`}
              >
                <Award className="h-7 w-7" />
              </div>

              <div className="space-y-2">
                <h1 className={`text-2xl font-black ${headingColor}`}>
                  Revision Session Complete
                </h1>
                <p className={`mx-auto max-w-md text-xs sm:text-sm ${mutedColor}`}>
                  You completed every due item in this focused session. Spaced repetition intervals have been updated in PostgreSQL.
                </p>
              </div>

              <div className="mx-auto grid max-w-lg gap-3 sm:grid-cols-3 text-xs">
                <div className={`rounded-2xl border p-4 ${subtleSurface}`}>
                  <span className={`block uppercase text-[10px] font-bold ${mutedColor}`}>
                    Questions Reviewed
                  </span>
                  <strong className={`mt-1 block text-2xl font-black ${headingColor}`}>
                    {sessionStats.reviewedCount}
                  </strong>
                </div>
                <div className={`rounded-2xl border p-4 ${subtleSurface}`}>
                  <span className={`block uppercase text-[10px] font-bold ${mutedColor}`}>
                    Mastered
                  </span>
                  <strong className="mt-1 block text-2xl font-black text-emerald-400">
                    {sessionStats.masteredCount}
                  </strong>
                </div>
                <div className={`rounded-2xl border p-4 ${subtleSurface}`}>
                  <span className={`block uppercase text-[10px] font-bold ${mutedColor}`}>
                    Needs Work (1d)
                  </span>
                  <strong className="mt-1 block text-2xl font-black text-amber-400">
                    {sessionStats.needsWorkCount}
                  </strong>
                </div>
              </div>

              {sessionStats.checkedTotal > 0 && (
                <p className={`text-xs font-bold ${mutedColor}`}>
                  Self-check recall: {sessionStats.checkedCorrect} / {sessionStats.checkedTotal} checked answers matched correctly.
                </p>
              )}

              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleExitFocusedSession}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-2.5 text-xs font-bold text-white cursor-pointer"
                >
                  <span>Return to Revision Overview</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => router.push("/pages/dashboard/weak-questions")}
                  className={`rounded-xl border px-4 py-2.5 text-xs font-bold cursor-pointer ${
                    darkMode
                      ? "border-slate-700 bg-[#0b1026] text-slate-200"
                      : "border-slate-200 bg-slate-50 text-slate-700"
                  }`}
                >
                  Browse Weak Questions
                </button>
              </div>
            </section>
          ) : activeItem ? (
            <section className="space-y-5">
              {/* Session progress bar */}
              <div className={`rounded-2xl border p-4 space-y-2.5 ${cardSurface}`}>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
                  <span className={headingColor}>
                    Question {currentIndex + 1} of {sessionItems.length}
                  </span>
                  <span className={mutedColor}>
                    Completed in session: {sessionStats.reviewedCount} / {sessionItems.length}
                  </span>
                </div>
                <div
                  className={`h-2 w-full overflow-hidden rounded-full ${
                    darkMode ? "bg-slate-800" : "bg-slate-100"
                  }`}
                >
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-500 transition-all"
                    style={{
                      width: `${Math.round(
                        ((currentIndex + 1) / Math.max(1, sessionItems.length)) * 100
                      )}%`,
                    }}
                  />
                </div>
              </div>

              {/* Active Focused Card */}
              <article className={`rounded-3xl border p-6 sm:p-8 shadow-xs space-y-6 ${cardSurface}`}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                    <span
                      className={`rounded-lg border px-2.5 py-1 ${
                        darkMode
                          ? "border-indigo-500/35 bg-indigo-500/15 text-indigo-300"
                          : "border-indigo-200 bg-indigo-50 text-indigo-700"
                      }`}
                    >
                      {activeItem.subject} &bull; {activeItem.chapter}
                    </span>
                    <span
                      className={`rounded-lg border px-2.5 py-1 ${
                        darkMode
                          ? "border-slate-700 bg-[#0b1026] text-slate-300"
                          : "border-slate-200 bg-slate-100 text-slate-700"
                      }`}
                    >
                      {activeItem.examName}
                    </span>
                    <span
                      className={`rounded-lg border px-2.5 py-1 ${
                        darkMode
                          ? "border-slate-700 bg-[#0b1026] text-slate-300"
                          : "border-slate-200 bg-slate-100 text-slate-700"
                      }`}
                    >
                      {activeItem.difficulty}
                    </span>
                  </div>

                  <span className={`text-xs font-bold ${mutedColor}`}>
                    Reviewed {activeItem.reviewCount}x &bull; Current interval: {activeItem.intervalDays}d
                  </span>
                </div>

                <div className={`text-base sm:text-lg font-semibold leading-relaxed ${headingColor}`}>
                  <LatexRenderer text={activeItem.questionText} />
                </div>

                {getSafeImageSrc(activeItem.imageUrl, true) && (
                  <img
                    src={getSafeImageSrc(activeItem.imageUrl, true)!}
                    alt="Revision question diagram"
                    className={`max-h-64 rounded-xl border object-contain ${
                      darkMode ? "border-slate-700 bg-slate-900" : "border-slate-200 bg-white"
                    }`}
                  />
                )}

                {/* Answer selection */}
                <div className="space-y-2">
                  <p className={`text-xs font-bold ${mutedColor}`}>
                    Select your answer to test recall before checking:
                  </p>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {(["A", "B", "C", "D"] as const).map((optKey) => {
                      const val = activeItem[`option${optKey}`];
                      if (!val) return null;

                      const isSelected = activeSelected === optKey;
                      const isCorrect =
                        !activeItem.answerLockedDuringActiveAttempt &&
                        activeChecked &&
                        activeItem.correctOption === optKey;
                      const isWrongSelection =
                        !activeItem.answerLockedDuringActiveAttempt &&
                        activeChecked &&
                        isSelected &&
                        activeItem.correctOption !== optKey;

                      return (
                        <button
                          key={optKey}
                          type="button"
                          onClick={() =>
                            setSelectedOptions((prev) => ({
                              ...prev,
                              [activeItem.questionId]: optKey,
                            }))
                          }
                          className={`rounded-xl border px-4 py-3 text-left text-sm transition cursor-pointer ${
                            isCorrect
                              ? darkMode
                                ? "border-emerald-500/60 bg-emerald-500/15 text-emerald-200 font-bold"
                                : "border-emerald-400 bg-emerald-50 text-emerald-900 font-bold"
                              : isWrongSelection
                              ? darkMode
                                ? "border-rose-500/60 bg-rose-500/15 text-rose-200 font-bold"
                                : "border-rose-300 bg-rose-50 text-rose-900 font-bold"
                              : isSelected
                              ? darkMode
                                ? "border-indigo-400 bg-indigo-500/20 text-white font-bold"
                                : "border-indigo-500 bg-indigo-50 text-indigo-900 font-bold"
                              : darkMode
                              ? "border-slate-800 bg-[#0b1026] text-slate-200 hover:border-indigo-500/40"
                              : "border-slate-200 bg-slate-50 text-slate-800 hover:border-indigo-300"
                          }`}
                        >
                          <span className="mr-2 font-black">{optKey}.</span>
                          <LatexRenderer text={val} />
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Check Answer / Authorization Guard */}
                {activeItem.answerLockedDuringActiveAttempt ? (
                  <div
                    className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-xs font-semibold ${
                      darkMode
                        ? "border-amber-500/40 bg-amber-500/10 text-amber-200"
                        : "border-amber-200 bg-amber-50 text-amber-800"
                    }`}
                  >
                    <Lock className="h-4 w-4 shrink-0" />
                    <span>
                      Official answer and explanation are hidden while an active or unsubmitted test attempt for this paper is in progress.
                    </span>
                  </div>
                ) : !activeChecked ? (
                  <button
                    type="button"
                    onClick={() =>
                      setCheckedAnswers((prev) => ({
                        ...prev,
                        [activeItem.questionId]: true,
                      }))
                    }
                    className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-bold transition cursor-pointer ${
                      darkMode
                        ? "border-indigo-500/40 bg-indigo-500/15 text-indigo-200 hover:bg-indigo-500/25"
                        : "border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
                    }`}
                  >
                    <Eye className="h-4 w-4" />
                    <span>Check Answer &amp; Explanation</span>
                  </button>
                ) : (
                  <div
                    className={`space-y-2.5 rounded-2xl border p-4 text-xs ${
                      darkMode
                        ? "border-emerald-500/35 bg-emerald-500/10"
                        : "border-emerald-200 bg-emerald-50/70"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className={`font-black ${darkMode ? "text-emerald-300" : "text-emerald-900"}`}>
                        Official Correct Answer: {activeItem.correctOption || "Unavailable"}
                      </p>
                      {activeSelected && activeItem.correctOption && (
                        <span
                          className={`inline-flex items-center gap-1 font-bold ${
                            activeSelected === activeItem.correctOption
                              ? "text-emerald-400"
                              : "text-rose-400"
                          }`}
                        >
                          {activeSelected === activeItem.correctOption ? (
                            <>
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Your pick matched!
                            </>
                          ) : (
                            <>
                              <XCircle className="h-3.5 w-3.5" />
                              You picked {activeSelected}
                            </>
                          )}
                        </span>
                      )}
                    </div>
                    {activeItem.explanation && (
                      <div className={darkMode ? "text-slate-200" : "text-slate-700"}>
                        <LatexRenderer text={activeItem.explanation} />
                      </div>
                    )}
                  </div>
                )}

                {/* Confidence / Spaced Repetition Controls + Previous/Next */}
                <div
                  className={`flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-4 border-t ${
                    darkMode ? "border-slate-800" : "border-slate-200"
                  }`}
                >
                  <div className="flex flex-wrap gap-2.5">
                    <button
                      type="button"
                      disabled={
                        submittingId === activeItem.questionId ||
                        Boolean(activeRecordedOutcome)
                      }
                      onClick={() => handleCompleteInSession(activeItem, "mastered")}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      <span>
                        {activeRecordedOutcome === "mastered"
                          ? "Recorded: Mastered"
                          : `Mastered — Next in ${previewNextIntervalDays(
                              activeItem.intervalDays,
                              "mastered"
                            )}d`}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={
                        submittingId === activeItem.questionId ||
                        Boolean(activeRecordedOutcome)
                      }
                      onClick={() => handleCompleteInSession(activeItem, "needs_work")}
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-bold disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed ${
                        darkMode
                          ? "border-amber-500/40 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25"
                          : "border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100"
                      }`}
                    >
                      <RotateCcw className="h-4 w-4" />
                      <span>
                        {activeRecordedOutcome === "needs_work"
                          ? "Recorded: Needs Work"
                          : "Needs Work — Review in 1d"}
                      </span>
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={currentIndex <= 0}
                      onClick={() => setCurrentIndex((p) => Math.max(0, p - 1))}
                      className={`inline-flex items-center gap-1 rounded-xl border px-3 py-2 text-xs font-bold disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed ${
                        darkMode
                          ? "border-slate-700 bg-[#0b1026] text-slate-200"
                          : "border-slate-200 bg-white text-slate-700"
                      }`}
                    >
                      <ChevronLeft className="h-4 w-4" />
                      <span>Previous</span>
                    </button>

                    {currentIndex < sessionItems.length - 1 ? (
                      <button
                        type="button"
                        onClick={() =>
                          setCurrentIndex((p) => Math.min(sessionItems.length - 1, p + 1))
                        }
                        className="inline-flex items-center gap-1 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
                      >
                        <span>Next</span>
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setSessionComplete(true);
                          loadQueue();
                        }}
                        className="inline-flex items-center gap-1 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
                      >
                        <span>Finish Session</span>
                        <ArrowRight className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              </article>
            </section>
          ) : null
        ) : (
          /* REVISION CENTRE OVERVIEW */
          <>
            {/* Hero + Guidance */}
            <section
              className={`rounded-3xl border p-6 sm:p-8 ${
                darkMode
                  ? "border-indigo-500/25 bg-gradient-to-br from-[#111833] via-[#131b3a] to-[#1a1640]"
                  : "border-indigo-100 bg-gradient-to-br from-white via-indigo-50/40 to-violet-50/60 shadow-xs"
              }`}
            >
              <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
                <div className="space-y-2 max-w-2xl">
                  <div
                    className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-bold ${
                      darkMode
                        ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
                        : "border-emerald-200 bg-emerald-50 text-emerald-700"
                    }`}
                  >
                    <CalendarCheck2 className="h-3.5 w-3.5" />
                    <span>Smart Revision Centre</span>
                  </div>
                  <h1 className={`text-2xl sm:text-3xl font-black tracking-tight ${headingColor}`}>
                    Daily Spaced Repetition Queue
                  </h1>
                  <p className={`text-xs sm:text-sm leading-relaxed ${mutedColor}`}>
                    <strong>Revision</strong> is scheduled practice across spaced intervals (1, 3, 7, 14, and 30 days) to strengthen long-term retention of questions you bookmarked or missed.
                  </p>
                </div>

                {dueToday.length > 0 ? (
                  <button
                    type="button"
                    onClick={handleStartFocusedSession}
                    className="inline-flex shrink-0 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-indigo-600 to-violet-600 px-6 py-3.5 text-sm font-black text-white shadow-lg shadow-indigo-600/25 hover:opacity-95 cursor-pointer"
                  >
                    <PlayCircle className="h-5 w-5" />
                    <span>
                      {reviewedTodayCount > 0 ? "Continue Revision" : "Start Revision"} ({dueToday.length})
                    </span>
                  </button>
                ) : (
                  <div
                    className={`rounded-2xl border px-4 py-3 text-xs font-bold ${subtleSurface} ${mutedColor}`}
                  >
                    {reviewedTodayCount > 0
                      ? "Today's queue is complete!"
                      : "Schedule questions from Saved or Weak Questions"}
                  </div>
                )}
              </div>
            </section>

            {/* KPIs & Daily Progress */}
            <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className={`rounded-2xl border p-5 shadow-xs ${cardSurface}`}>
                <span className={`text-xs font-bold uppercase ${mutedColor}`}>Due Today</span>
                <p className={`mt-2 text-3xl font-black ${headingColor}`}>
                  {dueToday.length}
                </p>
                <p className={`mt-1 text-xs ${mutedColor}`}>Ready for review now</p>
              </div>

              <div className={`rounded-2xl border p-5 shadow-xs ${cardSurface}`}>
                <span className={`text-xs font-bold uppercase ${mutedColor}`}>
                  Reviewed Today
                </span>
                <p className="mt-2 text-3xl font-black text-emerald-400">
                  {reviewedTodayCount}
                </p>
                <p className={`mt-1 text-xs ${mutedColor}`}>Completed today</p>
              </div>

              <div className={`rounded-2xl border p-5 shadow-xs ${cardSurface}`}>
                <span className={`text-xs font-bold uppercase ${mutedColor}`}>
                  Remaining Questions
                </span>
                <p className="mt-2 text-3xl font-black text-amber-400">
                  {dueToday.length}
                </p>
                <p className={`mt-1 text-xs ${mutedColor}`}>
                  Total scheduled: {totalScheduledCount}
                </p>
              </div>

              <div className={`rounded-2xl border p-5 shadow-xs ${cardSurface}`}>
                <span className={`text-xs font-bold uppercase ${mutedColor}`}>Upcoming</span>
                <p className={`mt-2 text-3xl font-black ${headingColor}`}>
                  {upcoming.length}
                </p>
                <p className={`mt-1 text-xs ${mutedColor}`}>Scheduled for future dates</p>
              </div>
            </section>

            {/* Daily Revision Progress Bar */}
            <section className={`rounded-2xl border p-5 shadow-xs space-y-2.5 ${cardSurface}`}>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
                <span className={`inline-flex items-center gap-1.5 ${headingColor}`}>
                  <span>Daily Revision Progress</span>
                  <HelpHint
                    title="Spaced Revision Intervals"
                    explanation="Revision follows fixed intervals of 1, 3, 7, 14, and 30 days. Choosing Mastered moves to the next interval; Needs Work schedules a 1-day review."
                    darkMode={darkMode}
                    align="left"
                  />
                </span>
                <span className={mutedColor}>
                  {reviewedTodayCount} / {dailyTotalTarget} completed ({dailyProgressPct}%)
                </span>
              </div>
              <div
                className={`h-3 w-full overflow-hidden rounded-full ${
                  darkMode ? "bg-slate-800" : "bg-slate-100"
                }`}
              >
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-indigo-500 transition-all"
                  style={{ width: `${dailyProgressPct}%` }}
                />
              </div>
            </section>

            {/* Subject & Chapter Breakdown */}
            {breakdownBySubject.length > 0 && (
              <section className="space-y-3">
                <h2 className={`text-lg font-black flex items-center gap-2 ${headingColor}`}>
                  <Layers className="h-5 w-5 text-indigo-400" />
                  Subject &amp; Chapter Breakdown
                </h2>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {breakdownBySubject.map((grp) => (
                    <div
                      key={grp.subject}
                      className={`rounded-2xl border p-5 space-y-3 ${cardSurface}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <h3 className={`text-sm font-black ${headingColor}`}>
                          {grp.subject}
                        </h3>
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                            darkMode
                              ? "border-indigo-500/35 bg-indigo-500/15 text-indigo-300"
                              : "border-indigo-200 bg-indigo-50 text-indigo-700"
                          }`}
                        >
                          {grp.dueCount} due / {grp.totalCount} total
                        </span>
                      </div>
                      <div className="space-y-1.5">
                        {grp.chapters.map((ch) => (
                          <div
                            key={ch.chapter}
                            className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs ${subtleSurface}`}
                          >
                            <span className={`font-semibold truncate ${headingColor}`}>
                              {ch.chapter}
                            </span>
                            <span className={`font-bold shrink-0 ml-2 ${mutedColor}`}>
                              {ch.dueCount} due ({ch.upcomingCount} later)
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Loading / Empty / Due Today List */}
            {loading ? (
              <div className="space-y-4">
                <div className={`h-36 animate-pulse rounded-2xl border ${cardSurface}`} />
                <div className={`h-36 animate-pulse rounded-2xl border ${cardSurface}`} />
              </div>
            ) : dueToday.length === 0 ? (
              <section
                className={`rounded-3xl border border-dashed p-8 sm:p-10 text-center space-y-4 ${cardSurface}`}
              >
                <div
                  className={`mx-auto flex h-12 w-12 items-center justify-center rounded-2xl ${
                    darkMode
                      ? "bg-emerald-500/15 text-emerald-300"
                      : "bg-emerald-50 text-emerald-600"
                  }`}
                >
                  <Sparkles className="h-6 w-6" />
                </div>
                <h2 className={`text-lg font-black ${headingColor}`}>
                  {reviewedTodayCount > 0
                    ? "All Due Revisions Completed Today"
                    : "No Questions Due for Revision Today"}
                </h2>
                <p className={`mx-auto max-w-md text-xs sm:text-sm ${mutedColor}`}>
                  Add bookmarked items from Saved Questions or incorrect questions from Weak Questions to schedule focused daily practice.
                </p>
                <div className="flex flex-wrap justify-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => router.push("/pages/dashboard/saved")}
                    className={`rounded-xl border px-4 py-2 text-xs font-bold cursor-pointer ${
                      darkMode
                        ? "border-slate-700 bg-[#0b1026] text-slate-200"
                        : "border-slate-200 bg-slate-50 text-slate-700"
                    }`}
                  >
                    Open Saved Questions
                  </button>
                  <button
                    type="button"
                    onClick={() => router.push("/pages/dashboard/weak-questions")}
                    className="rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2 text-xs font-bold text-white cursor-pointer"
                  >
                    Open Weak Questions
                  </button>
                  <button
                    type="button"
                    onClick={() => router.push("/pages/dashboard#tests-section")}
                    className={`rounded-xl border px-4 py-2 text-xs font-bold cursor-pointer ${
                      darkMode
                        ? "border-indigo-500/35 bg-indigo-500/10 text-indigo-300"
                        : "border-indigo-200 bg-indigo-50 text-indigo-700"
                    }`}
                  >
                    Browse Practice Tests
                  </button>
                </div>
              </section>
            ) : (
              <section className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className={`text-lg font-black flex items-center gap-2 ${headingColor}`}>
                    <CalendarClock className="h-5 w-5 text-amber-400" />
                    Due Today ({dueToday.length})
                  </h2>
                  <button
                    type="button"
                    onClick={handleStartFocusedSession}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2 text-xs font-bold text-white cursor-pointer"
                  >
                    <PlayCircle className="h-4 w-4" />
                    <span>
                      {reviewedTodayCount > 0 ? "Continue Revision" : "Start Focused Session"}
                    </span>
                  </button>
                </div>

                <div className="grid gap-3 md:grid-cols-2">
                  {dueToday.map((item, idx) => (
                    <article
                      key={item.revisionId}
                      className={`flex flex-col justify-between rounded-2xl border p-5 shadow-xs space-y-3 ${cardSurface}`}
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                            <span
                              className={`rounded-lg border px-2 py-0.5 ${
                                darkMode
                                  ? "border-amber-500/35 bg-amber-500/15 text-amber-300"
                                  : "border-amber-200 bg-amber-50 text-amber-800"
                              }`}
                            >
                              #{idx + 1} Due Today
                            </span>
                            <span
                              className={`rounded-lg border px-2 py-0.5 ${
                                darkMode
                                  ? "border-indigo-500/35 bg-indigo-500/15 text-indigo-300"
                                  : "border-indigo-200 bg-indigo-50 text-indigo-700"
                              }`}
                            >
                              {item.subject} &bull; {item.chapter}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemove(item.questionId)}
                            className={`rounded-lg p-1.5 transition cursor-pointer ${
                              darkMode
                                ? "text-slate-400 hover:bg-rose-500/15 hover:text-rose-300"
                                : "text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            }`}
                            title="Remove from revision queue"
                            aria-label="Remove from revision queue"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>

                        <div className={`text-sm font-semibold line-clamp-3 ${headingColor}`}>
                          <LatexRenderer text={item.questionText} />
                        </div>
                      </div>

                      <div className={`flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold ${mutedColor}`}>
                        <span>
                          {item.examName} &bull; Interval {item.intervalDays}d
                        </span>
                        <span>Reviewed {item.reviewCount}x</span>
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            )}

            {/* Upcoming Scheduled Revisions */}
            {upcoming.length > 0 && (
              <section className="space-y-3">
                <h2 className={`text-base font-black ${headingColor}`}>
                  Upcoming Scheduled Revisions ({upcoming.length})
                </h2>
                <div className="grid gap-3 md:grid-cols-2">
                  {upcoming.map((item) => (
                    <div
                      key={item.revisionId}
                      className={`rounded-2xl border p-4 shadow-xs flex items-start justify-between gap-3 ${cardSurface}`}
                    >
                      <div className="min-w-0 space-y-1">
                        <p className="text-xs font-bold text-indigo-400">
                          {item.subject} &bull; {item.chapter}
                        </p>
                        <div className={`text-sm font-semibold line-clamp-2 ${headingColor}`}>
                          <LatexRenderer text={item.questionText} />
                        </div>
                        <p className={`text-[11px] font-bold ${mutedColor}`}>
                          Next review: {formatShortDate(item.nextReviewDate)} &bull; Interval {item.intervalDays}d &bull; Reviewed {item.reviewCount}x
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemove(item.questionId)}
                        className={`rounded-lg p-1.5 shrink-0 transition cursor-pointer ${
                          darkMode
                            ? "text-slate-400 hover:bg-rose-500/15 hover:text-rose-300"
                            : "text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        }`}
                        title="Remove from revision"
                        aria-label="Remove upcoming revision item"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
}
