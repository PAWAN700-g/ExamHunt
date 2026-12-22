"use client";

import React, { Suspense, useEffect, useState } from "react";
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
  FileText,
  HelpCircle,
  Layers,
  Lock,
  ShieldCheck,
  X,
} from "lucide-react";
import { apiRequest, getAuthToken } from "../../../../../lib/apiClient";

type ShiftInstructionsResponse = {
  shiftId: string;
  examName: string;
  shiftName: string;
  examDate: string;
  durationMinutes: number;
  totalQuestions: number;
  maxMarks: number;
  positiveMarks: number;
  negativeMarks: number;
  subjects: string[];
  isAvailable: boolean;
  hasActiveAttempt?: boolean;
  remainingSeconds?: number;
};

function formatDisplayDate(dateStr: string | null | undefined): string {
  if (!dateStr) return "Not specified";
  const parsed = new Date(dateStr);
  if (isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function ExamInstructionsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const examName = searchParams.get("examName") || "JEE Mains";
  const yearParam = searchParams.get("year") || "2026";
  const year = parseInt(yearParam, 10) || 2026;
  const session = searchParams.get("session") || "January Attempt";
  const examDateParam = searchParams.get("examDate") || "";
  const shiftName = searchParams.get("shift") || "";
  const shiftIdParam = searchParams.get("shiftId") || "";
  const returnToParam = searchParams.get("returnTo") || "";

  const isAdvanced = examName.toLowerCase().includes("advanced");
  const safeReturnTo =
    returnToParam.startsWith("/pages/dashboard") ? returnToParam : "";
  const backRoute =
    safeReturnTo ||
    `/pages/dashboard/jee-mains?type=${isAdvanced ? "advanced" : "mains"}`;

  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>("");
  const [instructions, setInstructions] =
    useState<ShiftInstructionsResponse | null>(null);
  const [agreed, setAgreed] = useState<boolean>(false);
  const [showConfirmModal, setShowConfirmModal] = useState<boolean>(false);
  const [starting, setStarting] = useState<boolean>(false);
  const [startError, setStartError] = useState<string>("");

  useEffect(() => {
    const token = getAuthToken();
    if (!token) {
      setIsAuthenticated(false);
      setLoading(false);
      return;
    }

    setIsAuthenticated(true);

    const loadPaperMetadata = async () => {
      setLoading(true);
      setError("");
      try {
        if (shiftIdParam) {
          const data = await apiRequest<ShiftInstructionsResponse>(
            `/api/exams/shifts/${encodeURIComponent(shiftIdParam)}/instructions`,
            { method: "GET", auth: true }
          );
          setInstructions(data);
          return;
        }

        // Check if backend has a matching shift by exam/year/shift name
        const exams = await apiRequest<any[]>("/api/exams", { method: "GET" });
        const normalizedTarget = shiftName.toLowerCase().replace(/\s+/g, " ").trim();
        let matchedShiftId: string | null = null;

        if (Array.isArray(exams)) {
          for (const exam of exams) {
            const examLower = (exam.name || "").toLowerCase();
            if (!examLower.includes("jee")) continue;
            const shifts = Array.isArray(exam.shifts) ? exam.shifts : [];
            for (const s of shifts) {
              const sYear = new Date(s.date).getUTCFullYear();
              const sName = (s.name || "").toLowerCase().replace(/\s+/g, " ").trim();
              if (sYear === year && sName === normalizedTarget) {
                matchedShiftId = s.id;
                break;
              }
            }
            if (matchedShiftId) break;
          }
        }

        if (matchedShiftId) {
          const data = await apiRequest<ShiftInstructionsResponse>(
            `/api/exams/shifts/${encodeURIComponent(matchedShiftId)}/instructions`,
            { method: "GET", auth: true }
          );
          setInstructions(data);
        } else {
          setInstructions(null);
        }
      } catch (err: any) {
        if (err?.status === 401) {
          setIsAuthenticated(false);
          return;
        }
        if (err?.status === 404) {
          setInstructions(null);
        } else {
          setError(
            err instanceof Error
              ? err.message
              : "Failed to load examination details from the server."
          );
        }
      } finally {
        setLoading(false);
      }
    };

    loadPaperMetadata();
  }, [shiftIdParam, shiftName, year]);

  const effectiveShiftId = instructions?.shiftId || shiftIdParam;
  const isAvailable = Boolean(
    instructions?.isAvailable && (instructions?.totalQuestions ?? 0) > 0
  );
  const totalQuestions = instructions?.totalQuestions ?? 0;
  const maxMarks = instructions?.maxMarks ?? 0;
  const durationMinutes = instructions?.durationMinutes ?? 180;
  const positiveMarks = instructions?.positiveMarks ?? 4;
  const negativeMarks = instructions?.negativeMarks ?? -1;
  const displayDate = formatDisplayDate(
    instructions?.examDate || examDateParam
  );

  const handleOpenConfirm = () => {
    setStartError("");
    if (!isAuthenticated) {
      router.push("/login");
      return;
    }
    if (!isAvailable || !effectiveShiftId) {
      setStartError("Paper not available yet.");
      return;
    }
    if (!agreed) {
      setStartError(
        "Please confirm that you have read the examination instructions before starting."
      );
      return;
    }
    setShowConfirmModal(true);
  };

  const handleConfirmStartExam = async () => {
    if (!effectiveShiftId || !isAvailable) {
      setStartError("Paper not available yet.");
      setShowConfirmModal(false);
      return;
    }

    setStarting(true);
    setStartError("");

    try {
      await apiRequest("/api/test/start", {
        method: "POST",
        auth: true,
        body: JSON.stringify({ shiftId: effectiveShiftId }),
      });

      const workspaceParams = new URLSearchParams({
        shiftId: effectiveShiftId,
        name: instructions?.shiftName || shiftName || `${examName} ${year}`,
        year: String(year),
      });
      if (safeReturnTo) {
        workspaceParams.set("returnTo", safeReturnTo);
      }
      router.push(`/pages/dashboard/jee-mains/workspace?${workspaceParams.toString()}`);
    } catch (err: any) {
      if (err?.status === 401) {
        setIsAuthenticated(false);
        setShowConfirmModal(false);
        router.push("/login");
        return;
      }
      setStartError(
        err instanceof Error
          ? err.message
          : "Unable to initialize examination. Please try again."
      );
      setShowConfirmModal(false);
    } finally {
      setStarting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f7f9ff] text-slate-900">
      {/* Header */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur-xl">
        <div className="mx-auto flex h-[72px] max-w-5xl items-center justify-between px-4 sm:px-6">
          <button
            type="button"
            onClick={() => router.push(backRoute)}
            className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-indigo-600 transition cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to {examName} Workspace</span>
          </button>

          <div className="flex items-center gap-2">
            <span className="text-sm font-extrabold tracking-tight text-slate-900">
              Exam<span className="text-blue-600">Hunt</span>
            </span>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 space-y-6">
        {/* Paper Hero Card */}
        <section className="rounded-3xl border border-indigo-100 bg-white p-6 sm:p-8 shadow-sm">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full bg-indigo-50 border border-indigo-100 px-3 py-1 text-xs font-bold uppercase tracking-wider text-indigo-700 mb-3">
                <FileText className="h-3.5 w-3.5" />
                <span>Examination Instructions</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900">
                {examName} — {shiftName || "Selected Paper"}
              </h1>
              <p className="mt-1.5 text-sm text-slate-500">
                Review the paper details, marking scheme, and examination guidelines before starting.
              </p>
            </div>

            {effectiveShiftId && (
              <div className="shrink-0 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs">
                <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Paper ID
                </span>
                <span className="font-mono font-semibold text-slate-700">
                  {effectiveShiftId}
                </span>
              </div>
            )}
          </div>

          {/* Paper Metadata Pills */}
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-400 uppercase">
                <BookOpen className="h-3.5 w-3.5 text-blue-600" />
                <span>Exam</span>
              </div>
              <p className="mt-1 text-sm font-bold text-slate-800">{examName}</p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-400 uppercase">
                <Layers className="h-3.5 w-3.5 text-indigo-600" />
                <span>Session / Year</span>
              </div>
              <p className="mt-1 text-sm font-bold text-slate-800">
                {session} ({year})
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-400 uppercase">
                <Calendar className="h-3.5 w-3.5 text-emerald-600" />
                <span>Exam Date</span>
              </div>
              <p className="mt-1 text-sm font-bold text-slate-800">{displayDate}</p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-400 uppercase">
                <Clock className="h-3.5 w-3.5 text-amber-600" />
                <span>Shift</span>
              </div>
              <p className="mt-1 text-sm font-bold text-slate-800 truncate">
                {shiftName || "—"}
              </p>
            </div>
          </div>
        </section>

        {/* Loading State */}
        {loading && (
          <section className="rounded-3xl border border-slate-200 bg-white p-10 text-center shadow-sm">
            <div className="mx-auto mb-3 h-10 w-10 animate-spin rounded-full border-4 border-indigo-100 border-t-indigo-600" />
            <p className="text-sm font-semibold text-slate-600">
              Checking paper availability and loading marking details...
            </p>
          </section>
        )}

        {/* Unauthenticated State */}
        {!loading && !isAuthenticated && (
          <section className="rounded-3xl border border-amber-200 bg-amber-50 p-6 sm:p-8 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <Lock className="h-6 w-6 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    Sign In Required to Start Examination
                  </h2>
                  <p className="mt-1 text-sm text-slate-600">
                    Only authenticated students can verify paper availability and begin a timed ExamHunt attempt.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => router.push("/login")}
                className="shrink-0 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold px-5 py-2.5 text-sm shadow-sm transition cursor-pointer"
              >
                Sign In to Continue
              </button>
            </div>
          </section>
        )}

        {/* API Error State */}
        {!loading && error && (
          <section className="rounded-2xl border border-red-200 bg-red-50 p-5 text-red-700 flex items-start gap-3">
            <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" />
            <div className="text-sm">
              <p className="font-bold">Unable to load paper details</p>
              <p className="mt-0.5">{error}</p>
            </div>
          </section>
        )}

        {/* Available vs Missing Paper State */}
        {!loading && isAuthenticated && !error && (
          <>
            {/* Structure & Marking Grid */}
            <section className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-center gap-2 text-xs font-bold uppercase text-slate-400">
                  <Clock className="h-4 w-4 text-blue-600" />
                  <span>Exam Duration</span>
                </div>
                <p className="mt-2 text-2xl font-black text-slate-900">
                  {durationMinutes} <span className="text-sm font-semibold text-slate-500">min</span>
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  ({Math.floor(durationMinutes / 60)} Hours)
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-center gap-2 text-xs font-bold uppercase text-slate-400">
                  <HelpCircle className="h-4 w-4 text-indigo-600" />
                  <span>Total Questions</span>
                </div>
                <p className="mt-2 text-2xl font-black text-slate-900">
                  {isAvailable ? totalQuestions : 0}
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  {isAvailable
                    ? instructions?.subjects?.join(", ") || "Database paper"
                    : "No questions uploaded"}
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-center gap-2 text-xs font-bold uppercase text-slate-400">
                  <Award className="h-4 w-4 text-emerald-600" />
                  <span>Maximum Marks</span>
                </div>
                <p className="mt-2 text-2xl font-black text-slate-900">
                  {isAvailable ? maxMarks : "—"}
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  {isAvailable ? "Auto-calculated from DB" : "Pending paper upload"}
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-center gap-2 text-xs font-bold uppercase text-slate-400">
                  <ShieldCheck className="h-4 w-4 text-purple-600" />
                  <span>Marking Scheme</span>
                </div>
                <p className="mt-2 text-2xl font-black text-slate-900">
                  <span className="text-emerald-600">+{positiveMarks}</span>
                  {" / "}
                  <span className="text-rose-600">{negativeMarks}</span>
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Correct / Incorrect answer
                </p>
              </div>
            </section>

            {/* Missing Paper Notice */}
            {!isAvailable ? (
              <section className="rounded-3xl border border-amber-200 bg-amber-50/90 p-6 sm:p-8 shadow-sm">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
                  <div className="flex items-start gap-3.5">
                    <div className="rounded-2xl bg-amber-100 p-3 text-amber-700 shrink-0">
                      <AlertCircle className="h-6 w-6" />
                    </div>
                    <div>
                      <h2 className="text-xl font-extrabold text-slate-900">
                        Paper not available yet.
                      </h2>
                      <p className="mt-1 text-sm text-slate-600 leading-relaxed max-w-2xl">
                        Actual questions for <strong>{examName} ({shiftName || year})</strong> have not been added to the ExamHunt database yet. To maintain authenticity, empty or synthetic placeholder exams are not generated.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => router.push(backRoute)}
                    className="shrink-0 inline-flex items-center gap-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold px-5 py-3 text-sm transition cursor-pointer"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    <span>Return to Papers</span>
                  </button>
                </div>
              </section>
            ) : (
              /* Instructions + Start Action when paper IS available */
              <section className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm space-y-6">
                {instructions?.hasActiveAttempt && (
                  <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 px-4 py-3 text-xs sm:text-sm text-emerald-800 flex items-center gap-2.5">
                    <Clock className="h-4 w-4 shrink-0 text-emerald-600" />
                    <span>
                      <strong>Active Attempt In Progress:</strong> Your previous session is saved in the database with{" "}
                      <strong>
                        {Math.floor((instructions.remainingSeconds || 0) / 60)}m{" "}
                        {(instructions.remainingSeconds || 0) % 60}s
                      </strong>{" "}
                      remaining. Clicking Resume Examination continues with the original timer.
                    </span>
                  </div>
                )}

                {totalQuestions < 75 && (
                  <div className="rounded-2xl border border-blue-200 bg-blue-50/70 px-4 py-3 text-xs sm:text-sm text-blue-800 flex items-center gap-2.5">
                    <AlertCircle className="h-4 w-4 shrink-0 text-blue-600" />
                    <span>
                      <strong>Database Practice Set:</strong> This shift currently contains{" "}
                      <strong>{totalQuestions}</strong> question(s) in the database (maximum{" "}
                      <strong>{maxMarks}</strong> marks).
                    </span>
                  </div>
                )}

                <div>
                  <h2 className="text-lg font-extrabold text-slate-900 mb-3">
                    General Examination Instructions
                  </h2>
                  <ol className="space-y-2.5 text-sm text-slate-600 list-decimal list-inside leading-relaxed">
                    <li>
                      Total duration of the examination is{" "}
                      <strong className="text-slate-800">{durationMinutes} minutes</strong>. The countdown timer will automatically submit your test when time expires.
                    </li>
                    <li>
                      Each correct answer awards{" "}
                      <strong className="text-emerald-700">+{positiveMarks} marks</strong>, while each incorrect response incurs{" "}
                      <strong className="text-rose-700">{negativeMarks} mark(s)</strong>. Unattempted questions carry 0 marks.
                    </li>
                    <li>
                      Use the Question Navigation Palette on the right to jump between subjects and track answered vs. unvisited questions.
                    </li>
                    <li>
                      Your answers and per-question timing are synchronized continuously with the ExamHunt server while the exam is active.
                    </li>
                    <li>
                      Fullscreen focus and proctoring checks are active during the examination. Repeated tab-switching or exiting fullscreen may trigger auto-submission.
                    </li>
                  </ol>
                </div>

                {startError && (
                  <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700 flex items-center gap-2">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>{startError}</span>
                  </div>
                )}

                <div className="border-t border-slate-100 pt-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <label className="flex items-start gap-3 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={agreed}
                      onChange={(e) => {
                        setAgreed(e.target.checked);
                        if (e.target.checked) setStartError("");
                      }}
                      className="mt-1 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span className="text-sm text-slate-700 font-medium">
                      I have read and understood all examination instructions and marking rules.
                    </span>
                  </label>

                  <button
                    type="button"
                    onClick={handleOpenConfirm}
                    disabled={starting}
                    className="shrink-0 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 disabled:opacity-60 text-white font-bold px-6 py-3.5 text-sm shadow-md shadow-blue-600/20 transition cursor-pointer"
                  >
                    <span>
                      {instructions?.hasActiveAttempt
                        ? "Resume Examination"
                        : "Start Examination"}
                    </span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </section>
            )}
          </>
        )}
      </main>

      {/* Inline Confirmation Modal (No window.confirm / window.alert) */}
      {showConfirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="rounded-xl bg-blue-50 p-2.5 text-blue-600">
                  <CheckCircle2 className="h-6 w-6" />
                </div>
                <div>
                  <h3 className="text-lg font-extrabold text-slate-900">
                    Confirm Examination Start
                  </h3>
                  <p className="text-xs text-slate-500">
                    {examName} &bull; {shiftName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => !starting && setShowConfirmModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="text-sm text-slate-600 leading-relaxed">
              Your timed examination session ({totalQuestions} question(s),{" "}
              {durationMinutes} minutes) will be initialized on the ExamHunt server now. Are you ready to begin?
            </p>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={starting}
                onClick={() => setShowConfirmModal(false)}
                className="rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-semibold px-4 py-2.5 text-sm transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={starting}
                onClick={handleConfirmStartExam}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-bold px-5 py-2.5 text-sm shadow-sm transition cursor-pointer"
              >
                {starting ? (
                  <>
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                    <span>Initializing...</span>
                  </>
                ) : (
                  <>
                    <span>Yes, Begin Examination</span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ExamInstructionsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#f7f9ff]">
          <div className="text-center">
            <div className="mx-auto mb-3 h-10 w-10 animate-spin rounded-full border-4 border-indigo-100 border-t-indigo-600" />
            <p className="text-sm font-semibold text-slate-500">
              Loading Examination Instructions...
            </p>
          </div>
        </div>
      }
    >
      <ExamInstructionsContent />
    </Suspense>
  );
}
