"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CalendarCheck2,
  CalendarClock,
  CheckCircle2,
  Eye,
  Lock,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { getAuthToken } from "../../../../lib/apiClient";
import {
  completeRevisionReview,
  fetchRevisionQueue,
  removeRevisionItem,
  type RevisionQueueItem,
} from "../../../../lib/studentApi";
import { LatexRenderer } from "../../../components/LatexRenderer";

export default function DailyRevisionPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [dueToday, setDueToday] = useState<RevisionQueueItem[]>([]);
  const [upcoming, setUpcoming] = useState<RevisionQueueItem[]>([]);
  const [reviewedTodayCount, setReviewedTodayCount] = useState(0);
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [banner, setBanner] = useState("");

  const loadQueue = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchRevisionQueue();
      setDueToday(res.dueToday);
      setUpcoming(res.upcoming);
      setReviewedTodayCount(res.reviewedTodayCount);
    } catch (err: any) {
      if (err?.status === 401) {
        router.push("/login");
        return;
      }
      setBanner(err instanceof Error ? err.message : "Failed to load revision schedule.");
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

  const handleComplete = async (
    questionId: string,
    outcome: "mastered" | "needs_work"
  ) => {
    try {
      const res = await completeRevisionReview(questionId, outcome);
      setBanner(res.message);
      await loadQueue();
    } catch (err) {
      setBanner(err instanceof Error ? err.message : "Failed to record review.");
    }
  };

  const handleRemove = async (questionId: string) => {
    try {
      await removeRevisionItem(questionId);
      setBanner("Removed from revision queue.");
      await loadQueue();
    } catch (err) {
      setBanner(err instanceof Error ? err.message : "Failed to remove item.");
    }
  };

  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-8">
          <button
            onClick={() => router.push("/pages/dashboard")}
            className="inline-flex items-center gap-2 text-sm font-bold text-slate-600 hover:text-indigo-600 cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Home Dashboard</span>
          </button>
          <span className="text-base font-black text-slate-900">
            Exam<span className="text-blue-600">Hunt</span> • Daily Revision
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-8 space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 flex items-center gap-2.5">
              <CalendarCheck2 className="h-7 w-7 text-emerald-600" />
              Daily Revision Queue
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Review scheduled questions due today and build spaced repetition mastery.
            </p>
          </div>

          <div className="flex gap-3 text-xs font-bold">
            <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-amber-800">
              Due Today: <span className="font-black">{dueToday.length}</span>
            </div>
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-emerald-800">
              Reviewed Today:{" "}
              <span className="font-black">{reviewedTodayCount}</span>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-slate-700">
              Upcoming: <span className="font-black">{upcoming.length}</span>
            </div>
          </div>
        </div>

        {banner && (
          <div className="flex items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-800">
            <span>{banner}</span>
            <button onClick={() => setBanner("")} className="underline">
              Dismiss
            </button>
          </div>
        )}

        {/* DUE TODAY SECTION */}
        <section className="space-y-4">
          <h2 className="text-lg font-black text-slate-900 flex items-center gap-2">
            <CalendarClock className="h-5 w-5 text-indigo-600" />
            Due Today ({dueToday.length})
          </h2>

          {loading ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
              Loading daily revision queue...
            </div>
          ) : dueToday.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center space-y-3">
              <p className="text-base font-bold text-slate-800">
                Nothing Due for Revision Today
              </p>
              <p className="text-xs text-slate-500">
                Schedule questions from your Saved Questions or Weak Questions pages to track daily revision here.
              </p>
              <div className="flex justify-center gap-3 pt-2">
                <button
                  onClick={() => router.push("/pages/dashboard/saved")}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  Open Saved Questions
                </button>
                <button
                  onClick={() => router.push("/pages/dashboard/weak-questions")}
                  className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700 cursor-pointer"
                >
                  Open Weak Questions
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {dueToday.map((item) => {
                const isRevealed = Boolean(revealedIds[item.questionId]);
                return (
                  <article
                    key={item.revisionId}
                    className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                        <span className="rounded-lg bg-amber-50 px-2.5 py-1 text-amber-800 border border-amber-200">
                          Due Today
                        </span>
                        <span className="rounded-lg bg-indigo-50 px-2.5 py-1 text-indigo-700">
                          {item.subject} • {item.chapter}
                        </span>
                        <span className="text-slate-400">
                          Reviews: {item.reviewCount} • Interval: {item.intervalDays}d
                        </span>
                      </div>

                      <button
                        onClick={() => handleRemove(item.questionId)}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Remove
                      </button>
                    </div>

                    <div className="text-sm sm:text-base font-semibold text-slate-900">
                      <LatexRenderer text={item.questionText} />
                    </div>

                    <div className="grid gap-2 sm:grid-cols-2">
                      {(["A", "B", "C", "D"] as const).map((optKey) => {
                        const val = item[`option${optKey}`];
                        if (!val) return null;
                        const isCorrect =
                          !item.answerLockedDuringActiveAttempt &&
                          isRevealed &&
                          item.correctOption === optKey;
                        return (
                          <div
                            key={optKey}
                            className={`rounded-xl border px-4 py-2.5 text-sm ${
                              isCorrect
                                ? "border-emerald-300 bg-emerald-50 font-bold text-emerald-900"
                                : "border-slate-200 bg-slate-50 text-slate-700"
                            }`}
                          >
                            <span className="mr-2 font-black">{optKey}.</span>
                            <LatexRenderer text={val} />
                          </div>
                        );
                      })}
                    </div>

                    {item.answerLockedDuringActiveAttempt ? (
                      <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-800">
                        <Lock className="h-4 w-4 shrink-0" />
                        <span>
                          Correct answer &amp; explanation are hidden until your active or unsubmitted attempt for this paper is submitted.
                        </span>
                      </div>
                    ) : !isRevealed ? (
                      <button
                        onClick={() =>
                          setRevealedIds((p) => ({ ...p, [item.questionId]: true }))
                        }
                        className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2 text-xs font-bold text-indigo-700 hover:bg-indigo-100 cursor-pointer"
                      >
                        <Eye className="h-4 w-4" />
                        Reveal Answer &amp; Explanation
                      </button>
                    ) : (
                      <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 text-xs">
                        <p className="font-bold text-emerald-900">
                          Correct Answer: {item.correctOption || "Unavailable"}
                        </p>
                        {item.explanation && (
                          <div className="text-slate-700">
                            <LatexRenderer text={item.explanation} />
                          </div>
                        )}
                      </div>
                    )}

                    <div className="flex flex-wrap gap-3 pt-2 border-t border-slate-100">
                      <button
                        onClick={() => handleComplete(item.questionId, "mastered")}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 cursor-pointer"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        Got It (Mark Reviewed &amp; Advance)
                      </button>
                      <button
                        onClick={() => handleComplete(item.questionId, "needs_work")}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 text-xs font-bold text-amber-800 hover:bg-amber-100 cursor-pointer"
                      >
                        <RotateCcw className="h-4 w-4" />
                        Review Again Tomorrow (1d)
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* UPCOMING SCHEDULE */}
        {upcoming.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-base font-black text-slate-900">
              Upcoming Scheduled Revisions ({upcoming.length})
            </h2>
            <div className="grid gap-3 md:grid-cols-2">
              {upcoming.map((item) => (
                <div
                  key={item.revisionId}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs flex items-start justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-indigo-700">
                      {item.subject} • {item.chapter}
                    </p>
                    <p className="mt-1 text-sm font-semibold text-slate-800 line-clamp-2">
                      {item.questionText}
                    </p>
                    <p className="mt-1.5 text-[11px] font-bold text-slate-500">
                      Next review:{" "}
                      {new Date(item.nextReviewDate).toLocaleDateString()} •
                      Reviewed {item.reviewCount}x
                    </p>
                  </div>
                  <button
                    onClick={() => handleRemove(item.questionId)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                    title="Remove from revision"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
