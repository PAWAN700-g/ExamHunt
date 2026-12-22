"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  Award,
  BarChart3,
  CheckCircle2,
  Clock,
  HelpCircle,
  Target,
  User,
  XCircle,
} from "lucide-react";
import { apiRequest, getAuthToken } from "../../../../../lib/apiClient";

type AttemptResultData = {
  attemptId: string;
  shiftId: string;
  examName: string;
  shiftName: string;
  totalMarks: number;
  marksObtained: number;
  correctCount: number;
  incorrectCount: number;
  unattemptedCount: number;
  totalQuestions: number;
  accuracyPercentage: number;
  timeTakenSeconds: number;
  submittedAt: string;
};

function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) return `${hrs}h ${mins}m ${secs}s`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

function ExamResultContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const attemptId = searchParams.get("attemptId") || "";
  const returnToParam = searchParams.get("returnTo") || "";
  const backUrl = returnToParam.startsWith("/pages/dashboard")
    ? returnToParam
    : "/pages/dashboard/jee-mains?type=mains";

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [result, setResult] = useState<AttemptResultData | null>(null);

  useEffect(() => {
    const token = getAuthToken();
    if (!token) {
      router.push("/login");
      return;
    }
    if (!attemptId) {
      setError("No examination attempt ID provided.");
      setLoading(false);
      return;
    }

    apiRequest<AttemptResultData>(
      `/api/test/attempt/${encodeURIComponent(attemptId)}`,
      { method: "GET", auth: true }
    )
      .then((data) => {
        setResult(data);
      })
      .catch((err: any) => {
        if (err?.status === 401) {
          router.push("/login");
          return;
        }
        setError(
          err instanceof Error
            ? err.message
            : "Failed to load examination result."
        );
      })
      .finally(() => setLoading(false));
  }, [attemptId, router]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#f7f9ff] flex flex-col items-center justify-center p-6">
        <div className="h-12 w-12 animate-spin rounded-full border-4 border-indigo-100 border-t-indigo-600 mb-3" />
        <p className="text-sm font-semibold text-slate-600">
          Loading Examination Scorecard...
        </p>
      </div>
    );
  }

  if (error || !result) {
    return (
      <div className="min-h-screen bg-[#f7f9ff] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-3xl border border-red-200 bg-white p-8 text-center shadow-sm space-y-4">
          <AlertCircle className="h-12 w-12 text-rose-500 mx-auto" />
          <h1 className="text-xl font-extrabold text-slate-900">
            Result Unavailable
          </h1>
          <p className="text-sm text-slate-600">
            {error || "Could not load this examination result."}
          </p>
          <button
            type="button"
            onClick={() => router.push("/pages/dashboard/jee-mains?type=mains")}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold px-5 py-2.5 text-sm transition cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to JEE Mains Workspace</span>
          </button>
        </div>
      </div>
    );
  }

  const submittedDate = new Date(result.submittedAt).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });

  return (
    <div className="min-h-screen bg-[#f7f9ff] text-slate-900">
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur-xl">
        <div className="mx-auto flex h-[72px] max-w-5xl items-center justify-between px-4 sm:px-6">
          <button
            type="button"
            onClick={() => router.push("/pages/dashboard/jee-mains?type=mains")}
            className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-indigo-600 transition cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to JEE Mains Papers</span>
          </button>

          <span className="text-sm font-extrabold tracking-tight text-slate-900">
            Exam<span className="text-blue-600">Hunt</span> Scorecard
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 space-y-6">
        {/* Hero Score Banner */}
        <section className="rounded-3xl border border-indigo-100 bg-white p-6 sm:p-8 shadow-sm">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-bold uppercase tracking-wider text-emerald-700 mb-3">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Examination Submitted</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-black text-slate-900">
                {result.examName} — {result.shiftName}
              </h1>
              <p className="mt-1 text-xs sm:text-sm text-slate-500">
                Submitted on {submittedDate} &bull; Attempt ID:{" "}
                <span className="font-mono">{result.attemptId}</span>
              </p>
            </div>

            <div className="rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white px-6 py-4 text-center shadow-lg shadow-blue-600/20 shrink-0">
              <span className="block text-[11px] font-bold uppercase tracking-wider text-blue-100">
                Marks Obtained
              </span>
              <span className="block text-3xl sm:text-4xl font-black mt-0.5">
                {result.marksObtained}{" "}
                <span className="text-lg font-semibold text-blue-200">
                  / {result.totalMarks}
                </span>
              </span>
            </div>
          </div>
        </section>

        {/* Detailed Metrics Grid */}
        <section className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase text-slate-400">
              <Award className="h-4 w-4 text-indigo-600" />
              <span>Total Marks</span>
            </div>
            <p className="mt-2 text-2xl font-black text-slate-900">
              {result.totalMarks}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase text-slate-400">
              <Target className="h-4 w-4 text-blue-600" />
              <span>Marks Obtained</span>
            </div>
            <p className="mt-2 text-2xl font-black text-blue-600">
              {result.marksObtained}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase text-slate-400">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              <span>Correct</span>
            </div>
            <p className="mt-2 text-2xl font-black text-emerald-600">
              {result.correctCount}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase text-slate-400">
              <XCircle className="h-4 w-4 text-rose-600" />
              <span>Incorrect</span>
            </div>
            <p className="mt-2 text-2xl font-black text-rose-600">
              {result.incorrectCount}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase text-slate-400">
              <HelpCircle className="h-4 w-4 text-slate-500" />
              <span>Unattempted</span>
            </div>
            <p className="mt-2 text-2xl font-black text-slate-700">
              {result.unattemptedCount}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase text-slate-400">
              <BarChart3 className="h-4 w-4 text-amber-600" />
              <span>Accuracy</span>
            </div>
            <p className="mt-2 text-2xl font-black text-amber-600">
              {result.accuracyPercentage}%
            </p>
          </div>
        </section>

        {/* Time Taken & Next Steps */}
        <section className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <div className="rounded-2xl bg-blue-50 p-3.5 text-blue-600">
              <Clock className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Total Time Taken
              </p>
              <p className="text-xl font-black text-slate-900">
                {formatDuration(result.timeTakenSeconds)}
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                Across {result.totalQuestions} question(s) in this attempt
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => router.push("/pages/dashboard/weak-questions")}
              className="inline-flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold px-4 py-3 text-sm transition cursor-pointer"
            >
              <span>Review Weak Questions</span>
            </button>
            <button
              type="button"
              onClick={() => router.push("/profile")}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 font-bold px-5 py-3 text-sm transition cursor-pointer"
            >
              <User className="h-4 w-4" />
              <span>View Profile Analytics</span>
            </button>
            <button
              type="button"
              onClick={() => router.push(backUrl)}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold px-5 py-3 text-sm shadow-sm transition cursor-pointer"
            >
              <span>{returnToParam ? "Back to Exam Dashboard" : "Back to JEE Mains Workspace"}</span>
            </button>
          </div>
        </section>
      </main>
    </div>
  );
}

export default function ExamResultPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#f7f9ff]">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-indigo-100 border-t-indigo-600" />
        </div>
      }
    >
      <ExamResultContent />
    </Suspense>
  );
}
