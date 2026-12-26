"use client";

import React, { useState, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { getApiBaseUrl } from "../../../../lib/apiConfig";
import { useStudentTheme } from "../../../../lib/studentTheme";

function CalendarIcon({ className = "" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    >
      <rect x="3" y="4" width="18" height="17" rx="3" />
      <path d="M16 2v4M8 2v4M3 10h18" />
      <path d="M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01" />
    </svg>
  );
}

function DocumentIcon({ className = "" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    >
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <path d="M14 2v6h6" />
      <path d="M8 13h8M8 17h6" />
    </svg>
  );
}

function ArrowIcon() {
  return (
    <svg
      className="w-4 h-4"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
    >
      <path d="M5 12h14" />
      <path d="m13 6 6 6-6 6" />
    </svg>
  );
}

function JeeExamPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { darkMode } = useStudentTheme("light");

  const rawExamType = searchParams.get("type");
  const examType = rawExamType || "mains";

  const isAdvanced = examType === "advanced";
  const displayName = isAdvanced ? "JEE Advanced" : "JEE Mains";
  const examHubSlug = isAdvanced ? "jee-advanced" : "jee-mains";

  const [expandedYear, setExpandedYear] = useState<number | null>(2026);
  const [dbShifts, setDbShifts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const baseYears = [2026, 2025, 2024, 2023, 2022];
  const dbYears = dbShifts
    .map((s: any) => s.year || new Date(s.date).getUTCFullYear())
    .filter((y: number) => Number.isFinite(y));
  const years = Array.from(new Set([...dbYears, ...baseYears])).sort((a, b) => b - a);

  useEffect(() => {
    setLoading(true);
    const fetchDbShifts = async () => {
      try {
        const response = await fetch(`${getApiBaseUrl()}/api/exams`);
        if (!response.ok) {
          throw new Error("Failed to fetch exams");
        }
        const data = await response.json();
        const targetExam = Array.isArray(data)
          ? data.find((e: any) => {
              const lower = (e.name || "").toLowerCase();
              return isAdvanced
                ? lower === "jee advanced"
                : lower === "jee main" || lower === "jee mains";
            })
          : null;

        const shifts = Array.isArray(targetExam?.shifts) ? targetExam.shifts : [];
        setDbShifts(shifts);
        if (shifts.length > 0) {
          const firstYr =
            shifts[0].year || new Date(shifts[0].date).getUTCFullYear();
          if (Number.isFinite(firstYr)) setExpandedYear(firstYr);
        }
      } catch (error) {
        console.error("Error fetching exams from backend:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchDbShifts();
  }, [isAdvanced]);

  const deriveExamDate = (
    shiftName: string,
    year: number,
    dbDate?: string
  ): string => {
    if (dbDate) {
      const parsed = new Date(dbDate);
      if (!isNaN(parsed.getTime())) {
        return parsed.toISOString().split("T")[0];
      }
    }
    const match = shiftName.match(/(\d+)\s+([A-Za-z]+)/);
    if (match) {
      const day = match[1].padStart(2, "0");
      const monthKey = match[2].toLowerCase().slice(0, 3);
      const monthMap: Record<string, string> = {
        jan: "01",
        feb: "02",
        mar: "03",
        apr: "04",
        may: "05",
        jun: "06",
        jul: "07",
        aug: "08",
        sep: "09",
        oct: "10",
        nov: "11",
        dec: "12",
      };
      const month = monthMap[monthKey];
      if (month) return `${year}-${month}-${day}`;
    }
    return `${year}-01-01`;
  };

  const handleStartExam = (
    name: string,
    year: number,
    session: string,
    shiftId: string,
    dbDate?: string
  ) => {
    const examDate = deriveExamDate(name, year, dbDate);
    const params = new URLSearchParams({
      shiftId,
      examName: displayName,
      year: String(year),
      session,
      examDate,
      shift: name,
      returnTo: `/pages/dashboard/jee-mains?type=${examType}`,
    });
    router.push(`/pages/dashboard/jee-mains/instructions?${params.toString()}`);
  };

  const getShiftsForYear = (year: number) =>
    dbShifts
      .filter((shift: any) => {
        const shiftYear = shift.year || new Date(shift.date).getUTCFullYear();
        return shiftYear === year;
      })
      .map((shift: any) => ({
        id: shift.id,
        name: shift.name,
        session: shift.session || (isAdvanced ? "JEE Advanced" : "Session Paper"),
        date: shift.date,
        durationMinutes: shift.durationMinutes || 180,
        maxMarks: shift.maxMarks || 300,
        questionCount: shift._count?.questions ?? 0,
      }));

  const cardSurface = darkMode
    ? "border-indigo-500/20 bg-[#111833] text-slate-100"
    : "border-slate-200 bg-white text-slate-900";

  return (
    <div
      className={`eh-student-shell min-h-screen w-full transition-colors ${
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

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                router.push(
                  `/pages/dashboard/jee-mains?type=${isAdvanced ? "mains" : "advanced"}`
                )
              }
              className={`rounded-xl border px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
                darkMode
                  ? "border-slate-700 bg-[#111833] text-slate-200 hover:border-indigo-400"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              Switch to {isAdvanced ? "JEE Mains" : "JEE Advanced"}
            </button>

            <button
              type="button"
              onClick={() =>
                router.push(`/pages/dashboard/exam?slug=${encodeURIComponent(examHubSlug)}`)
              }
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 px-4 py-2 text-xs font-bold text-white transition cursor-pointer"
            >
              <span>Open Dynamic {displayName} Hub</span>
              <ArrowIcon />
            </button>
          </div>
        </div>

        {/* HERO */}
        <section
          className={`relative overflow-hidden rounded-[24px] border px-6 py-7 shadow-sm sm:px-9 ${
            darkMode
              ? "border-indigo-500/25 bg-[#111833]"
              : "border-indigo-100 bg-gradient-to-r from-indigo-50 via-white to-purple-50"
          }`}
        >
          <div className="relative flex items-start gap-5">
            <div
              className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl shadow-md ${
                darkMode
                  ? "bg-indigo-500/20 text-indigo-300 border border-indigo-500/30"
                  : "bg-white text-indigo-600 ring-1 ring-indigo-100"
              }`}
            >
              <DocumentIcon className="h-7 w-7" />
            </div>
            <div>
              <p className="mb-1 text-xs font-bold uppercase tracking-[0.2em] text-indigo-400">
                Year-Wise Archive
              </p>
              <h1 className="text-2xl font-black tracking-tight sm:text-3xl">
                {displayName} Published Papers
              </h1>
              <p
                className={`mt-2 max-w-2xl text-sm leading-6 ${
                  darkMode ? "text-slate-300" : "text-slate-600"
                }`}
              >
                Explore published {displayName} shift papers stored in PostgreSQL. Only verified papers with active questions are displayed.
              </p>
            </div>
          </div>
        </section>

        {/* YEAR LIST */}
        <div className="space-y-4">
          {years.map((year) => {
            const isExpanded = expandedYear === year;
            const yearShifts = getShiftsForYear(year);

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
                            ? "bg-indigo-500/20 text-indigo-300"
                            : "bg-indigo-100 text-indigo-600"
                          : darkMode
                          ? "bg-[#0d142c] text-slate-400"
                          : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      <CalendarIcon className="h-6 w-6" />
                    </div>
                    <div>
                      <h2 className="text-lg font-black sm:text-xl">
                        {year} Papers
                      </h2>
                      <p
                        className={`mt-1 text-xs font-medium sm:text-sm ${
                          darkMode ? "text-slate-400" : "text-slate-500"
                        }`}
                      >
                        {yearShifts.length} Live Paper{yearShifts.length === 1 ? "" : "s"}
                      </p>
                    </div>
                  </div>

                  <span
                    className={`rounded-xl px-4 py-2 text-xs font-bold ${
                      isExpanded
                        ? "bg-indigo-600 text-white"
                        : darkMode
                        ? "bg-[#0d142c] text-indigo-300 border border-slate-700"
                        : "bg-indigo-50 text-indigo-600"
                    }`}
                  >
                    {isExpanded ? "Hide Papers" : `View ${yearShifts.length} Papers`}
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
                        Loading {displayName} papers...
                      </p>
                    ) : yearShifts.length === 0 ? (
                      <div className="text-center py-6 space-y-2">
                        <p className="text-sm font-semibold text-slate-400">
                          No published {displayName} papers available for {year} yet.
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            router.push(
                              `/pages/dashboard/exam?slug=${encodeURIComponent(
                                examHubSlug
                              )}`
                            )
                          }
                          className="text-xs font-bold text-indigo-400 hover:underline cursor-pointer"
                        >
                          Open Dynamic {displayName} Hub &rarr;
                        </button>
                      </div>
                    ) : (
                      <div className="grid gap-4 lg:grid-cols-2">
                        {yearShifts.map((shift) => (
                          <div
                            key={shift.id}
                            onClick={() =>
                              handleStartExam(
                                shift.name,
                                year,
                                shift.session,
                                shift.id,
                                shift.date
                              )
                            }
                            className={`group flex cursor-pointer flex-col gap-4 rounded-2xl border p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-indigo-400 sm:flex-row sm:items-center sm:justify-between ${
                              darkMode
                                ? "border-slate-800 bg-[#111833]"
                                : "border-slate-200 bg-white"
                            }`}
                          >
                            <div className="flex min-w-0 items-center gap-4">
                              <div
                                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                                  darkMode
                                    ? "bg-indigo-500/20 text-indigo-300"
                                    : "bg-indigo-50 text-indigo-600"
                                }`}
                              >
                                <DocumentIcon className="h-5 w-5" />
                              </div>
                              <div className="min-w-0">
                                <p className="truncate font-bold">{shift.name}</p>
                                <p className="mt-1 text-xs text-slate-400">
                                  {shift.session} &bull; {shift.questionCount} Questions &bull;{" "}
                                  {shift.durationMinutes} mins &bull; Max {shift.maxMarks}
                                </p>
                              </div>
                            </div>

                            <span className="flex shrink-0 items-center gap-1 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-3.5 py-2 text-xs font-bold text-white">
                              Start Test
                              <ArrowIcon />
                            </span>
                          </div>
                        ))}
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

export default function JeeExamPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#090d1f] text-slate-200">
          Loading JEE Workspace...
        </div>
      }
    >
      <JeeExamPageContent />
    </Suspense>
  );
}
