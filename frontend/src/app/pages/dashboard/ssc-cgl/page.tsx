"use client";

import React, { useState, useEffect, Suspense } from "react";
import { useRouter } from "next/navigation";
import { getApiBaseUrl } from "../../../../lib/apiConfig";
import { useStudentTheme } from "../../../../lib/studentTheme";

function CalendarIcon({ className = "" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="3" y="4" width="18" height="17" rx="3" />
      <path d="M16 2v4M8 2v4M3 10h18" />
      <path d="M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01" />
    </svg>
  );
}

function DocumentIcon({ className = "" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <path d="M14 2v6h6" />
      <path d="M8 13h8M8 17h6" />
    </svg>
  );
}

function ArrowIcon() {
  return (
    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
      <path d="M5 12h14" />
      <path d="m13 6 6 6-6 6" />
    </svg>
  );
}

function SscCglDashboardContent() {
  const router = useRouter();
  const { darkMode } = useStudentTheme("light");
  const [expandedYear, setExpandedYear] = useState<number | null>(2026);
  const [dbShifts, setDbShifts] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  const years = Array.from(
    new Set([
      ...dbShifts.map((s: any) => s.year || new Date(s.date).getUTCFullYear()),
      2026,
      2025,
      2024,
      2023,
      2022,
    ])
  ).sort((a, b) => b - a);

  useEffect(() => {
    const fetchDbShifts = async () => {
      try {
        const response = await fetch(`${getApiBaseUrl()}/api/exams`);
        if (!response.ok) throw new Error("Failed to fetch exams");
        const data = await response.json();

        const sscExam = data.find((e: any) => e.name === "SSC CGL");
        if (sscExam && sscExam.shifts) {
          setDbShifts(sscExam.shifts);
          if (sscExam.shifts.length > 0) {
            const firstYear =
              sscExam.shifts[0].year ||
              new Date(sscExam.shifts[0].date).getUTCFullYear();
            setExpandedYear(firstYear);
          }
        }
      } catch (error) {
        console.error("Error fetching SSC CGL exams from backend:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchDbShifts();
  }, []);

  const handleStartExam = (shiftId: string) => {
    router.push(
      `/pages/dashboard/jee-mains/instructions?shiftId=${encodeURIComponent(
        shiftId
      )}&returnTo=${encodeURIComponent("/pages/dashboard/exam?slug=ssc-cgl")}`
    );
  };

  const getShiftsForYear = (year: number) => {
    const matchingDbShifts = dbShifts.filter((shift: any) => {
      const shiftDate = new Date(shift.date);
      const shiftYear = shift.year || shiftDate.getUTCFullYear();
      return shiftYear === year;
    });

    return matchingDbShifts.map((shift: any) => ({
      name: shift.name,
      id: shift.id,
      durationMinutes: shift.durationMinutes || 60,
      maxMarks: shift.maxMarks || 200,
      positiveMarks: shift.positiveMarks ?? 2,
      negativeMarks: shift.negativeMarks ?? -0.5,
      questionCount: shift._count?.questions ?? 0,
    }));
  };

  const cardSurface = darkMode
    ? "border-indigo-500/20 bg-[#111833] text-slate-100"
    : "border-slate-200 bg-white text-slate-900";

  return (
    <div
      className={`min-h-screen w-full transition-colors ${
        darkMode ? "bg-[#090d1f] text-slate-100" : "bg-[#f8fafc] text-slate-900"
      }`}
    >
      <main className="mx-auto w-full max-w-[1400px] px-4 py-6 sm:px-8 sm:py-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => router.push("/pages/dashboard")}
            className={`inline-flex items-center gap-2 text-sm font-bold transition cursor-pointer ${
              darkMode
                ? "text-slate-300 hover:text-indigo-400"
                : "text-slate-600 hover:text-indigo-600"
            }`}
          >
            <span>&larr;</span>
            <span>Back to Exam Hub</span>
          </button>

          <button
            type="button"
            onClick={() => router.push("/pages/dashboard/exam?slug=ssc-cgl")}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 px-4 py-2 text-xs font-bold text-white transition cursor-pointer"
          >
            <span>Open Dynamic SSC CGL Hub</span>
            <ArrowIcon />
          </button>
        </div>

        {/* Hero Section */}
        <section
          className={`relative overflow-hidden rounded-[24px] border px-6 py-7 shadow-sm sm:px-9 ${
            darkMode
              ? "border-indigo-500/25 bg-[#111833]"
              : "border-emerald-100 bg-gradient-to-r from-emerald-50 via-white to-teal-50"
          }`}
        >
          <div className="relative flex flex-col justify-between gap-6 md:flex-row md:items-center">
            <div className="flex items-start gap-5">
              <div
                className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl shadow-md ${
                  darkMode
                    ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                    : "bg-white text-emerald-600 ring-1 ring-emerald-100"
                }`}
              >
                <DocumentIcon className="h-7 w-7" />
              </div>
              <div>
                <p className="mb-1 text-xs font-bold uppercase tracking-[0.2em] text-emerald-500">
                  Staff Selection Commission
                </p>
                <h1 className="text-2xl font-black tracking-tight sm:text-3xl">
                  SSC CGL Year-Wise Archive
                </h1>
                <p
                  className={`mt-2 max-w-2xl text-sm leading-6 ${
                    darkMode ? "text-slate-300" : "text-slate-600"
                  }`}
                >
                  Practice published SSC CGL question papers stored in PostgreSQL with exact timing, negative marking, and instant analysis.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Year Papers List */}
        <div className="space-y-4">
          {years.map((year) => {
            const isExpanded = expandedYear === year;
            const shifts = getShiftsForYear(year);

            return (
              <section
                key={year}
                className={`overflow-hidden rounded-[22px] border transition-all duration-200 ${cardSurface}`}
              >
                <button
                  type="button"
                  onClick={() => setExpandedYear(isExpanded ? null : year)}
                  className={`flex w-full items-center justify-between px-5 py-5 text-left transition sm:px-7 cursor-pointer ${
                    darkMode ? "hover:bg-[#151e3e]" : "hover:bg-slate-50/70"
                  }`}
                >
                  <div className="flex items-center gap-4">
                    <div
                      className={`flex h-12 w-12 items-center justify-center rounded-2xl transition ${
                        isExpanded
                          ? darkMode
                            ? "bg-emerald-500/20 text-emerald-300"
                            : "bg-emerald-100 text-emerald-600"
                          : darkMode
                          ? "bg-[#0d142c] text-slate-400"
                          : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      <CalendarIcon className="h-6 w-6" />
                    </div>
                    <div>
                      <h2 className="text-lg font-black sm:text-xl">
                        SSC CGL {year} Papers
                      </h2>
                      <div
                        className={`mt-1 flex items-center gap-2 text-xs font-medium sm:text-sm ${
                          darkMode ? "text-slate-400" : "text-slate-500"
                        }`}
                      >
                        <span>
                          {shifts.length} Live Paper{shifts.length === 1 ? "" : "s"}
                        </span>
                      </div>
                    </div>
                  </div>

                  <span
                    className={`rounded-xl px-4 py-2 text-xs font-bold ${
                      isExpanded
                        ? "bg-emerald-600 text-white"
                        : darkMode
                        ? "bg-[#0d142c] text-emerald-300 border border-slate-700"
                        : "bg-emerald-50 text-emerald-700"
                    }`}
                  >
                    {isExpanded ? "Hide Papers" : `View ${shifts.length} Papers`}
                  </span>
                </button>

                {isExpanded && (
                  <div
                    className={`border-t p-4 sm:p-6 ${
                      darkMode
                        ? "border-slate-800 bg-[#0d142c]"
                        : "border-slate-100 bg-slate-50/60"
                    }`}
                  >
                    {loading ? (
                      <p className="text-center text-sm text-slate-400 py-4">
                        Loading SSC CGL papers...
                      </p>
                    ) : shifts.length > 0 ? (
                      <div className="grid gap-4 lg:grid-cols-2">
                        {shifts.map((shift) => (
                          <div
                            key={shift.id}
                            onClick={() => handleStartExam(shift.id)}
                            className={`group cursor-pointer rounded-2xl border p-5 shadow-sm transition-all hover:-translate-y-0.5 hover:border-emerald-400 ${
                              darkMode
                                ? "border-slate-800 bg-[#111833]"
                                : "border-slate-200 bg-white"
                            }`}
                          >
                            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                              <div className="flex items-center gap-4">
                                <div
                                  className={`flex h-11 w-11 items-center justify-center rounded-xl ${
                                    darkMode
                                      ? "bg-emerald-500/20 text-emerald-300"
                                      : "bg-emerald-50 text-emerald-600"
                                  }`}
                                >
                                  <DocumentIcon className="h-5 w-5" />
                                </div>
                                <div>
                                  <p className="font-bold">{shift.name}</p>
                                  <p className="mt-1 text-xs text-slate-400">
                                    {shift.questionCount} Questions &bull; {shift.durationMinutes} Mins &bull;{" "}
                                    {shift.maxMarks} Marks (+{shift.positiveMarks}, {shift.negativeMarks})
                                  </p>
                                </div>
                              </div>

                              <span className="flex shrink-0 items-center gap-1 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white">
                                Start Test
                                <ArrowIcon />
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-center py-6 space-y-2">
                        <p className="text-sm font-semibold text-slate-400">
                          No published SSC CGL papers available for {year} yet.
                        </p>
                        <button
                          type="button"
                          onClick={() => router.push("/pages/dashboard/exam?slug=ssc-cgl")}
                          className="text-xs font-bold text-indigo-400 hover:underline cursor-pointer"
                        >
                          Check Dynamic SSC CGL Exam Hub &rarr;
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      </main>
    </div>
  );
}

export default function SscCglDashboard() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#090d1f] text-slate-200 flex items-center justify-center">
          Loading SSC CGL Archive...
        </div>
      }
    >
      <SscCglDashboardContent />
    </Suspense>
  );
}
