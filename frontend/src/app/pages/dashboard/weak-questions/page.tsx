"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Bookmark,
  BookmarkCheck,
  CalendarClock,
  CheckCircle2,
  Layers,
  Lock,
} from "lucide-react";
import { getAuthToken, type PaginationMeta } from "../../../../lib/apiClient";
import {
  bookmarkQuestion,
  fetchWeakQuestions,
  scheduleQuestionForRevision,
  unbookmarkQuestion,
  type WeakQuestionItem,
  type WeakSubjectGroup,
} from "../../../../lib/studentApi";
import { LatexRenderer } from "../../../components/LatexRenderer";
import { PaginationControls } from "../../../components/PaginationControls";

export default function WeakQuestionsPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [weakQuestions, setWeakQuestions] = useState<WeakQuestionItem[]>([]);
  const [groupedBySubject, setGroupedBySubject] = useState<WeakSubjectGroup[]>([]);
  const [allSubjectOptions, setAllSubjectOptions] = useState<string[]>([]);
  const [totalWeakCount, setTotalWeakCount] = useState(0);
  const [pagination, setPagination] = useState<PaginationMeta | null>(null);
  const [page, setPage] = useState(1);
  const [subjectFilter, setSubjectFilter] = useState("");
  const [viewMode, setViewMode] = useState<"grouped" | "all">("grouped");
  const [banner, setBanner] = useState("");

  const loadWeak = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchWeakQuestions({
        subject: subjectFilter || undefined,
        page,
        limit: 20,
      });
      setWeakQuestions(res.weakQuestions);
      setGroupedBySubject(res.groupedBySubject);
      if (!subjectFilter) {
        setAllSubjectOptions(res.groupedBySubject.map((g) => g.subject));
        setTotalWeakCount(res.totalWeakQuestions);
      }
      setPagination(res.pagination || null);
    } catch (err: any) {
      if (err?.status === 401) {
        router.push("/login");
        return;
      }
      setBanner(err instanceof Error ? err.message : "Failed to load weak questions.");
    } finally {
      setLoading(false);
    }
  }, [subjectFilter, page, router]);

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
    } catch (err) {
      setBanner(err instanceof Error ? err.message : "Bookmark update failed.");
    }
  };

  const handleAddToRevision = async (item: WeakQuestionItem) => {
    try {
      await scheduleQuestionForRevision(item.questionId, "WEAK_QUESTION");
      setWeakQuestions((prev) =>
        prev.map((q) =>
          q.questionId === item.questionId ? { ...q, inRevision: true } : q
        )
      );
      setBanner("Scheduled weak question for Today's Daily Revision.");
    } catch (err) {
      setBanner(err instanceof Error ? err.message : "Failed to schedule revision.");
    }
  };

  const displayedQuestions = weakQuestions;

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
            Exam<span className="text-blue-600">Hunt</span> • Weak Questions
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 flex items-center gap-2.5">
              <AlertTriangle className="h-7 w-7 text-rose-600" />
              Weak Questions Analysis
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Questions answered incorrectly in your submitted tests (unattempted questions are excluded).
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => setViewMode("grouped")}
              className={`rounded-xl px-4 py-2 text-xs font-bold cursor-pointer ${
                viewMode === "grouped"
                  ? "bg-slate-900 text-white"
                  : "border border-slate-200 bg-white text-slate-700"
              }`}
            >
              Grouped by Subject &amp; Chapter
            </button>
            <button
              onClick={() => setViewMode("all")}
              className={`rounded-xl px-4 py-2 text-xs font-bold cursor-pointer ${
                viewMode === "all"
                  ? "bg-slate-900 text-white"
                  : "border border-slate-200 bg-white text-slate-700"
              }`}
            >
              All Weak Questions ({totalWeakCount || pagination?.total || weakQuestions.length})
            </button>
          </div>
        </div>

        {banner && (
          <div className="flex items-center justify-between rounded-2xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-xs font-bold text-indigo-800">
            <span>{banner}</span>
            <button onClick={() => setBanner("")} className="underline">
              Dismiss
            </button>
          </div>
        )}

        {loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
            Analyzing your submitted test attempts...
          </div>
        ) : weakQuestions.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-12 text-center">
            <p className="text-base font-bold text-slate-800">
              No Weak Questions Recorded Yet
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Only questions where you submitted an incorrect answer appear here. Unattempted questions are never counted as wrong.
            </p>
          </div>
        ) : (
          <>
            {/* SUBJECT / CHAPTER BREAKDOWN */}
            {viewMode === "grouped" && (
              <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {groupedBySubject.map((grp) => (
                  <div
                    key={grp.subject}
                    className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <h2 className="flex items-center gap-2 text-base font-black text-slate-900">
                        <Layers className="h-4 w-4 text-rose-600" />
                        {grp.subject}
                      </h2>
                      <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-bold text-rose-700 border border-rose-200">
                        {grp.totalCount} missed
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      {grp.chapters.map((ch) => (
                        <div
                          key={ch.chapter}
                          className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs"
                        >
                          <span className="font-semibold text-slate-700">
                            {ch.chapter}
                          </span>
                          <span className="font-bold text-rose-600">{ch.count}</span>
                        </div>
                      ))}
                    </div>
                    <button
                      onClick={() => {
                        setSubjectFilter(
                          subjectFilter === grp.subject ? "" : grp.subject
                        );
                        setPage(1);
                      }}
                      className="w-full rounded-xl border border-slate-200 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      {subjectFilter === grp.subject
                        ? "Show All Subjects"
                        : `Filter ${grp.subject} Below`}
                    </button>
                  </div>
                ))}
              </section>
            )}

            {/* WEAK QUESTION CARDS */}
            <section className="space-y-4">
              {allSubjectOptions.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => {
                      setSubjectFilter("");
                      setPage(1);
                    }}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-bold cursor-pointer ${
                      subjectFilter === ""
                        ? "bg-indigo-600 text-white"
                        : "border border-slate-200 bg-white text-slate-600"
                    }`}
                  >
                    All Subjects ({totalWeakCount || pagination?.total || weakQuestions.length})
                  </button>
                  {allSubjectOptions.map((sub) => (
                    <button
                      key={sub}
                      onClick={() => {
                        setSubjectFilter(sub);
                        setPage(1);
                      }}
                      className={`rounded-full px-3.5 py-1.5 text-xs font-bold cursor-pointer ${
                        subjectFilter === sub
                          ? "bg-indigo-600 text-white"
                          : "border border-slate-200 bg-white text-slate-600"
                      }`}
                    >
                      {sub}
                    </button>
                  ))}
                </div>
              )}

              {subjectFilter && (
                <div className="flex items-center justify-between rounded-xl bg-slate-100 px-4 py-2 text-xs font-bold text-slate-700">
                  <span>Filtered by Subject: {subjectFilter}</span>
                  <button
                    onClick={() => {
                      setSubjectFilter("");
                      setPage(1);
                    }}
                    className="text-indigo-600 underline cursor-pointer"
                  >
                    Clear filter
                  </button>
                </div>
              )}

              {displayedQuestions.map((q) => (
                <article
                  key={q.questionId}
                  className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                      <span className="rounded-lg bg-rose-50 px-2.5 py-1 text-rose-700 border border-rose-200">
                        Missed {q.incorrectCount}x
                      </span>
                      <span className="rounded-lg bg-blue-50 px-2.5 py-1 text-blue-700">
                        {q.subject}
                      </span>
                      <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-slate-700">
                        {q.chapter}
                      </span>
                      <span className="text-slate-400">
                        • {q.examName} ({q.shiftName})
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        onClick={() => handleToggleBookmark(q)}
                        className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold cursor-pointer ${
                          q.isBookmarked
                            ? "border-amber-200 bg-amber-50 text-amber-800"
                            : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        {q.isBookmarked ? (
                          <BookmarkCheck className="h-3.5 w-3.5" />
                        ) : (
                          <Bookmark className="h-3.5 w-3.5" />
                        )}
                        <span>{q.isBookmarked ? "Saved" : "Save"}</span>
                      </button>

                      <button
                        onClick={() => handleAddToRevision(q)}
                        disabled={q.inRevision}
                        className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold ${
                          q.inRevision
                            ? "border-emerald-200 bg-emerald-50 text-emerald-700"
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

                  <div className="text-sm sm:text-base font-semibold text-slate-900">
                    <LatexRenderer text={q.questionText} />
                  </div>

                  <div className="grid gap-2 sm:grid-cols-2 text-xs">
                    <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 font-bold text-rose-800">
                      Your Selected Answer: {q.lastSelectedOption}
                    </div>
                    {q.answerLockedDuringActiveAttempt ? (
                      <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 font-bold text-amber-800">
                        <Lock className="h-3.5 w-3.5 shrink-0" />
                        <span>
                          Correct answer hidden during active retake
                        </span>
                      </div>
                    ) : (
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 font-bold text-emerald-800">
                        Correct Answer: {q.correctOption ?? "Unavailable"}
                      </div>
                    )}
                  </div>

                  {q.answerLockedDuringActiveAttempt ? (
                    <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-2.5 text-xs font-semibold text-amber-800">
                      <Lock className="h-4 w-4 shrink-0" />
                      <span>
                        Official answer and explanation are hidden while an active attempt for this paper is in progress.
                      </span>
                    </div>
                  ) : (
                    q.explanation && (
                      <div className="rounded-xl border border-slate-100 bg-slate-50 p-4 text-xs text-slate-700">
                        <p className="font-bold text-slate-900 mb-1">Explanation:</p>
                        <LatexRenderer text={q.explanation} />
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
              />
            </section>
          </>
        )}
      </main>
    </div>
  );
}
