"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  BookmarkCheck,
  CalendarClock,
  CheckCircle2,
  Lock,
  Search,
  Trash2,
} from "lucide-react";
import { getAuthToken, getSafeImageSrc, type PaginationMeta } from "../../../../lib/apiClient";
import {
  fetchSavedQuestions,
  scheduleQuestionForRevision,
  unbookmarkQuestion,
  type SavedQuestionItem,
} from "../../../../lib/studentApi";
import { LatexRenderer } from "../../../components/LatexRenderer";
import { PaginationControls } from "../../../components/PaginationControls";

export default function SavedQuestionsPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<SavedQuestionItem[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta | null>(null);
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState({
    exams: [] as string[],
    subjects: [] as string[],
    chapters: [] as string[],
  });
  const [selectedExam, setSelectedExam] = useState("");
  const [selectedSubject, setSelectedSubject] = useState("");
  const [selectedChapter, setSelectedChapter] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [banner, setBanner] = useState<string>("");

  const loadBookmarks = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchSavedQuestions({
        exam: selectedExam || undefined,
        subject: selectedSubject || undefined,
        chapter: selectedChapter || undefined,
        search: searchQuery || undefined,
        page,
        limit: 20,
      });
      setItems(res.savedQuestions);
      setFilters(res.filters);
      setPagination(res.pagination || null);
    } catch (err: any) {
      if (err?.status === 401) {
        router.push("/login");
        return;
      }
      setBanner(err instanceof Error ? err.message : "Failed to load saved questions.");
    } finally {
      setLoading(false);
    }
  }, [selectedExam, selectedSubject, selectedChapter, searchQuery, page, router]);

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
      setPagination((prev) =>
        prev ? { ...prev, total: Math.max(0, prev.total - 1) } : prev
      );
      setBanner("Removed from Saved Questions.");
    } catch (err) {
      setBanner(err instanceof Error ? err.message : "Failed to remove bookmark.");
    }
  };

  const handleScheduleRevision = async (questionId: string) => {
    try {
      await scheduleQuestionForRevision(questionId, "BOOKMARK");
      setItems((prev) =>
        prev.map((i) =>
          i.questionId === questionId ? { ...i, inRevision: true } : i
        )
      );
      setBanner("Scheduled for Today's Daily Revision.");
    } catch (err) {
      setBanner(err instanceof Error ? err.message : "Failed to schedule revision.");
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
            Exam<span className="text-blue-600">Hunt</span> • Saved Questions
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 flex items-center gap-2.5">
              <BookmarkCheck className="h-7 w-7 text-indigo-600" />
              Saved Questions
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Review questions you bookmarked during practice and schedule them for revision.
            </p>
          </div>
          <button
            onClick={() => router.push("/pages/dashboard/revision")}
            className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2 text-xs font-bold text-indigo-700 hover:bg-indigo-100 cursor-pointer"
          >
            <CalendarClock className="h-4 w-4" />
            Open Daily Revision
          </button>
        </div>

        {banner && (
          <div className="flex items-center justify-between rounded-2xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-xs font-bold text-indigo-800">
            <span>{banner}</span>
            <button onClick={() => setBanner("")} className="underline">
              Dismiss
            </button>
          </div>
        )}

        {/* FILTERS */}
        <section className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search saved question text..."
              className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-indigo-500"
            />
          </div>
          <select
            value={selectedExam}
            onChange={(e) => {
              setSelectedExam(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
          >
            <option value="">All Exams</option>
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
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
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
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
          >
            <option value="">All Chapters</option>
            {filters.chapters.map((ch) => (
              <option key={ch} value={ch}>
                {ch}
              </option>
            ))}
          </select>
        </section>

        {loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
            Loading saved questions...
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-12 text-center">
            <p className="text-base font-bold text-slate-800">No Saved Questions Found</p>
            <p className="mt-1 text-xs text-slate-500">
              Bookmark questions directly inside any exam workspace to collect them here.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {items.map((q) => (
              <article
                key={q.bookmarkId}
                className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                    <span className="rounded-lg bg-indigo-50 px-2.5 py-1 text-indigo-700">
                      {q.examName}
                    </span>
                    <span className="rounded-lg bg-blue-50 px-2.5 py-1 text-blue-700">
                      {q.subject}
                    </span>
                    <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-slate-700">
                      {q.chapter}
                    </span>
                    <span className="text-slate-400">• {q.shiftName}</span>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() => handleScheduleRevision(q.questionId)}
                      disabled={q.inRevision}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                        q.inRevision
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          : "bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 cursor-pointer"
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
                      onClick={() => handleUnbookmark(q.questionId)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Remove</span>
                    </button>
                  </div>
                </div>

                <div className="text-sm sm:text-base font-semibold text-slate-900">
                  <LatexRenderer text={q.questionText} />
                </div>

                {getSafeImageSrc(q.imageUrl, true) && (
                  <img
                    src={getSafeImageSrc(q.imageUrl, true)!}
                    alt="Question diagram"
                    className="max-h-56 rounded-xl border border-slate-200 object-contain"
                  />
                )}

                <div className="grid gap-2 sm:grid-cols-2">
                  {(["A", "B", "C", "D"] as const).map((optKey) => {
                    const optVal = q[`option${optKey}`];
                    if (!optVal) return null;
                    const isCorrect =
                      !q.answerLockedDuringActiveAttempt && q.correctOption === optKey;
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
                        <LatexRenderer text={optVal} />
                      </div>
                    );
                  })}
                </div>

                {q.answerLockedDuringActiveAttempt ? (
                  <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-800">
                    <Lock className="h-4 w-4 shrink-0" />
                    <span>
                      Correct answer &amp; explanation are hidden while an active test attempt for this paper is in progress.
                    </span>
                  </div>
                ) : (
                  <div className="rounded-xl border border-emerald-100 bg-emerald-50/50 p-4 text-xs space-y-1">
                    <p className="font-bold text-emerald-800">
                      Correct Answer: {q.correctOption}
                    </p>
                    {q.explanation && (
                      <div className="text-slate-700">
                        <LatexRenderer text={q.explanation} />
                      </div>
                    )}
                  </div>
                )}
              </article>
            ))}

            <PaginationControls
              pagination={pagination}
              loading={loading}
              onPageChange={setPage}
              itemLabel="saved questions"
            />
          </div>
        )}
      </main>
    </div>
  );
}
