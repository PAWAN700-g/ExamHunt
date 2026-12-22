"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BarChart3,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  Filter,
  HelpCircle,
  Info,
  Layers,
  Lightbulb,
  Target,
  TrendingUp,
  Trophy,
  XCircle,
} from "lucide-react";
import { getAuthToken } from "../../../../lib/apiClient";
import {
  fetchStudentAnalysis,
  type AnalysisTrendPoint,
  type ClassificationStatus,
  type StudentAnalysisResponse,
} from "../../../../lib/studentApi";
import { TEST_TYPE_LABELS, type PaperTestType } from "../../../../lib/examCatalogApi";
import { PaginationControls } from "../../../components/PaginationControls";

function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) return `${hrs}h ${mins}m`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

function ClassificationBadge({
  status,
  minSample,
}: {
  status: ClassificationStatus;
  minSample: number;
}) {
  if (status === "STRONG") {
    return (
      <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
        Strong
      </span>
    );
  }
  if (status === "WEAK") {
    return (
      <span className="rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-rose-700">
        Weak
      </span>
    );
  }
  if (status === "AVERAGE") {
    return (
      <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
        Developing
      </span>
    );
  }
  return (
    <span className="rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
      Needs &ge;{minSample} Qs
    </span>
  );
}

function ResponsiveLineTrendChart({
  title,
  subtitle,
  points,
  valueAccessor,
  strokeColor,
  fillColor,
  unitSuffix = "%",
  minValue = 0,
  maxValue = 100,
}: {
  title: string;
  subtitle: string;
  points: AnalysisTrendPoint[];
  valueAccessor: (p: AnalysisTrendPoint) => number;
  strokeColor: string;
  fillColor: string;
  unitSuffix?: string;
  minValue?: number;
  maxValue?: number;
}) {
  const [activeIdx, setActiveIdx] = useState<number | null>(null);

  if (points.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <h3 className="text-sm font-black text-slate-900">{title}</h3>
        <p className="mt-1 text-xs text-slate-500">{subtitle}</p>
        <div className="mt-6 rounded-xl bg-slate-50 py-10 text-center text-xs text-slate-400">
          No chronological data yet.
        </div>
      </div>
    );
  }

  const width = 560;
  const height = 200;
  const padX = 42;
  const padY = 24;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;
  const span = Math.max(1, maxValue - minValue);

  const coords = points.map((p, idx) => {
    const val = valueAccessor(p);
    const clamped = Math.max(minValue, Math.min(maxValue, val));
    const x =
      points.length === 1
        ? padX + innerW / 2
        : padX + (idx / (points.length - 1)) * innerW;
    const y = padY + innerH - ((clamped - minValue) / span) * innerH;
    return { x, y, val, point: p };
  });

  const linePath = coords
    .map((c, idx) => `${idx === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(" ");

  const areaPath =
    coords.length >= 2
      ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(
          padY + innerH
        ).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padY + innerH).toFixed(1)} Z`
      : "";

  const highlighted =
    activeIdx !== null && coords[activeIdx]
      ? coords[activeIdx]
      : coords[coords.length - 1];

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-black text-slate-900">{title}</h3>
          <p className="text-xs text-slate-500">{subtitle}</p>
        </div>
        <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-1.5 text-right">
          <p className="text-[10px] font-bold uppercase text-slate-400">
            {highlighted.point.shiftName}
          </p>
          <p className="text-xs font-black text-slate-900">
            {highlighted.val}
            {unitSuffix}
          </p>
        </div>
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-48 w-full min-w-[300px]"
          role="img"
          aria-label={title}
        >
          {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
            const y = padY + innerH - frac * innerH;
            const labelVal = Math.round(minValue + frac * span);
            return (
              <g key={frac}>
                <line
                  x1={padX}
                  x2={width - padX}
                  y1={y}
                  y2={y}
                  stroke="#e2e8f0"
                  strokeDasharray="3 3"
                />
                <text
                  x={padX - 8}
                  y={y + 3}
                  textAnchor="end"
                  className="fill-slate-400 text-[10px]"
                >
                  {labelVal}
                </text>
              </g>
            );
          })}

          {areaPath && <path d={areaPath} fill={fillColor} opacity={0.18} />}
          {coords.length >= 2 && (
            <path
              d={linePath}
              fill="none"
              stroke={strokeColor}
              strokeWidth={3}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {coords.map((c, idx) => (
            <g key={c.point.attemptId}>
              <circle
                cx={c.x}
                cy={c.y}
                r={activeIdx === idx ? 7 : 5}
                fill="#ffffff"
                stroke={strokeColor}
                strokeWidth={3}
                className="cursor-pointer transition-all"
                onMouseEnter={() => setActiveIdx(idx)}
                onClick={() => setActiveIdx(idx)}
              />
              <text
                x={c.x}
                y={height - 4}
                textAnchor="middle"
                className="fill-slate-500 text-[9px] font-semibold"
              >
                #{idx + 1}
              </text>
            </g>
          ))}
        </svg>
      </div>
    </div>
  );
}

export default function PerformanceAnalysisPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [data, setData] = useState<StudentAnalysisResponse | null>(null);

  const [targetOnly, setTargetOnly] = useState(false);
  const [examId, setExamId] = useState("");
  const [testType, setTestType] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [historyPage, setHistoryPage] = useState(1);

  const loadAnalysis = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetchStudentAnalysis({
        targetOnly,
        examId: examId || undefined,
        testType: testType || undefined,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
        page: historyPage,
        limit: 20,
      });
      setData(res);
    } catch (err: any) {
      if (err?.status === 401) {
        router.push("/login");
        return;
      }
      setError(
        err instanceof Error ? err.message : "Failed to load performance analysis."
      );
    } finally {
      setLoading(false);
    }
  }, [targetOnly, examId, testType, dateFrom, dateTo, historyPage, router]);

  useEffect(() => {
    if (!getAuthToken()) {
      router.push("/login");
      return;
    }
    loadAnalysis();
  }, [loadAnalysis, router]);

  const handleResetFilters = () => {
    setTargetOnly(false);
    setExamId("");
    setTestType("");
    setDateFrom("");
    setDateTo("");
    setHistoryPage(1);
  };

  const summary = data?.summary;
  const minSample = data?.thresholds.minSampleForClassification ?? 3;
  const maxTrendAvgTime = Math.max(
    60,
    ...(data?.trends || []).map((t) => t.avgSecondsPerQuestion)
  );

  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-900">
      {/* HEADER */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-8">
          <button
            onClick={() => router.push("/pages/dashboard")}
            className="inline-flex items-center gap-2 text-sm font-bold text-slate-600 hover:text-indigo-600 cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Home Dashboard</span>
          </button>

          <span className="text-base font-black tracking-tight text-slate-900">
            Exam<span className="text-blue-600">Hunt</span> • Performance Analysis
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-8 space-y-8">
        {/* PAGE HEADER */}
        <section className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700 mb-2">
              <BarChart3 className="h-3.5 w-3.5" />
              <span>Real PostgreSQL Attempt Analytics</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900">
              Student Performance Analysis
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Aggregated strictly from your submitted tests — inspect accuracy, subject &amp; chapter mastery, pacing, and recommendations.
            </p>
          </div>
        </section>

        {/* FILTERS */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
              <Filter className="h-3.5 w-3.5 text-indigo-600" />
              Filter Submitted Tests
            </span>

            <button
              type="button"
              onClick={handleResetFilters}
              className="text-xs font-bold text-indigo-600 hover:underline cursor-pointer"
            >
              Reset Filters
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <button
              type="button"
              onClick={() => {
                setTargetOnly((p) => !p);
                setExamId("");
                setHistoryPage(1);
              }}
              className={`inline-flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold transition cursor-pointer ${
                targetOnly
                  ? "border-indigo-600 bg-indigo-600 text-white"
                  : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
              }`}
            >
              <Target className="h-3.5 w-3.5" />
              <span className="truncate">
                Target: {data?.filterOptions.targetExamName || "Target Exam"} Only
              </span>
            </button>

            <select
              value={examId}
              onChange={(e) => {
                setExamId(e.target.value);
                if (e.target.value) setTargetOnly(false);
                setHistoryPage(1);
              }}
              aria-label="Filter by Exam"
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm font-semibold outline-none focus:border-indigo-500"
            >
              <option value="">All Exams</option>
              {(data?.filterOptions.availableExams || []).map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.name}
                </option>
              ))}
            </select>

            <select
              value={testType}
              onChange={(e) => {
                setTestType(e.target.value);
                setHistoryPage(1);
              }}
              aria-label="Filter by Test Type"
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm font-semibold outline-none focus:border-indigo-500"
            >
              <option value="">All Test Types</option>
              {(Object.keys(TEST_TYPE_LABELS) as PaperTestType[]).map((tt) => (
                <option key={tt} value={tt}>
                  {TEST_TYPE_LABELS[tt]}
                </option>
              ))}
            </select>

            <input
              type="date"
              value={dateFrom}
              onChange={(e) => {
                setDateFrom(e.target.value);
                setHistoryPage(1);
              }}
              aria-label="Date From"
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm font-semibold outline-none focus:border-indigo-500"
            />

            <input
              type="date"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value);
                setHistoryPage(1);
              }}
              aria-label="Date To"
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm font-semibold outline-none focus:border-indigo-500"
            />
          </div>
        </section>

        {error && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800">
            {error}
          </div>
        )}

        {loading ? (
          <div className="rounded-3xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
            Calculating your performance metrics...
          </div>
        ) : !data || summary?.totalTestsAttempted === 0 ? (
          <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-12 text-center space-y-3">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
              <ClipboardList className="h-6 w-6" />
            </div>
            <h2 className="text-lg font-black text-slate-900">
              No Submitted Tests Match Your Filter Yet
            </h2>
            <p className="mx-auto max-w-md text-xs text-slate-500">
              ExamHunt computes performance trends, subject strengths, chapter weaknesses, and test history strictly from your actual submitted tests. Complete an exam to unlock full analytics.
            </p>
            <button
              onClick={() => router.push("/pages/dashboard")}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-indigo-700 cursor-pointer"
            >
              <span>Browse Live Mock Tests</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <>
            {/* 1. OVERVIEW KPI GRID */}
            <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex items-center justify-between text-xs font-bold uppercase text-slate-500">
                  <span>Tests Attempted</span>
                  <ClipboardList className="h-4 w-4 text-blue-600" />
                </div>
                <p className="mt-2.5 text-3xl font-black text-slate-900">
                  {summary?.totalTestsAttempted ?? 0}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Submitted examinations
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex items-center justify-between text-xs font-bold uppercase text-slate-500">
                  <span>Avg Score &amp; Accuracy</span>
                  <TrendingUp className="h-4 w-4 text-emerald-600" />
                </div>
                <p className="mt-2.5 text-3xl font-black text-emerald-600">
                  {summary?.overallAccuracy ?? 0}%
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Avg score: <strong>{summary?.averageScore ?? 0}</strong> marks
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex items-center justify-between text-xs font-bold uppercase text-slate-500">
                  <span>Highest Score</span>
                  <Trophy className="h-4 w-4 text-amber-500" />
                </div>
                <p className="mt-2.5 text-2xl font-black text-slate-900">
                  {summary?.highestScore?.score ?? 0}{" "}
                  <span className="text-sm font-semibold text-slate-400">
                    / {summary?.highestScore?.maxMarks ?? 0}
                  </span>
                </p>
                <p className="mt-1 text-xs text-slate-500 truncate">
                  {summary?.highestScore?.shiftName}
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex items-center justify-between text-xs font-bold uppercase text-slate-500">
                  <span>Latest Score</span>
                  <Award className="h-4 w-4 text-indigo-600" />
                </div>
                <p className="mt-2.5 text-2xl font-black text-indigo-700">
                  {summary?.latestScore?.score ?? 0}{" "}
                  <span className="text-sm font-semibold text-slate-400">
                    / {summary?.latestScore?.maxMarks ?? 0}
                  </span>
                </p>
                <p className="mt-1 text-xs text-slate-500 truncate">
                  {summary?.latestScore?.shiftName}
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex items-center justify-between text-xs font-bold uppercase text-slate-500">
                  <span>Total Time Spent</span>
                  <Clock className="h-4 w-4 text-purple-600" />
                </div>
                <p className="mt-2.5 text-2xl font-black text-slate-900">
                  {formatDuration(summary?.totalTimeSpentSeconds ?? 0)}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Avg pace: {summary?.averageTimePerQuestionSeconds ?? 0}s / Q
                </p>
              </div>
            </section>

            {/* QUESTION BREAKDOWN RATIO STRIP */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-4 mb-3">
                <h2 className="text-sm font-black text-slate-900">
                  Attempt Breakdown ({summary?.totalQuestionsSeen ?? 0} Questions Seen)
                </h2>
                <div className="flex flex-wrap gap-4 text-xs font-bold">
                  <span className="inline-flex items-center gap-1.5 text-emerald-700">
                    <CheckCircle2 className="h-4 w-4" />
                    Correct: {summary?.totalCorrect ?? 0}
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-rose-700">
                    <XCircle className="h-4 w-4" />
                    Incorrect: {summary?.totalIncorrect ?? 0}
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-slate-600">
                    <HelpCircle className="h-4 w-4" />
                    Unattempted: {summary?.totalUnattempted ?? 0}
                  </span>
                </div>
              </div>
              {(summary?.totalQuestionsSeen ?? 0) > 0 && (
                <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="bg-emerald-500"
                    style={{
                      width: `${
                        ((summary?.totalCorrect ?? 0) /
                          (summary?.totalQuestionsSeen || 1)) *
                        100
                      }%`,
                    }}
                  />
                  <div
                    className="bg-rose-500"
                    style={{
                      width: `${
                        ((summary?.totalIncorrect ?? 0) /
                          (summary?.totalQuestionsSeen || 1)) *
                        100
                      }%`,
                    }}
                  />
                  <div
                    className="bg-slate-300"
                    style={{
                      width: `${
                        ((summary?.totalUnattempted ?? 0) /
                          (summary?.totalQuestionsSeen || 1)) *
                        100
                      }%`,
                    }}
                  />
                </div>
              )}
            </section>

            {/* 2. PERFORMANCE TREND CHARTS */}
            <section className="space-y-4">
              <h2 className="text-lg font-black text-slate-900">
                Performance Trends &amp; Comparisons
              </h2>
              <div className="grid gap-6 lg:grid-cols-2">
                <ResponsiveLineTrendChart
                  title="Score Progression Across Tests"
                  subtitle="Percentage score (%) across chronological submitted attempts"
                  points={data.trends}
                  valueAccessor={(p) => p.scorePercentage}
                  strokeColor="#4f46e5"
                  fillColor="#6366f1"
                  unitSuffix="%"
                  minValue={Math.min(
                    0,
                    ...data.trends.map((t) => t.scorePercentage)
                  )}
                  maxValue={100}
                />

                <ResponsiveLineTrendChart
                  title="Accuracy Progression"
                  subtitle="Attempted-question accuracy (%) ordered chronologically"
                  points={data.trends}
                  valueAccessor={(p) => p.accuracyPercentage}
                  strokeColor="#059669"
                  fillColor="#10b981"
                  unitSuffix="%"
                />

                {/* Subject-wise comparison bars */}
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
                  <div>
                    <h3 className="text-sm font-black text-slate-900">
                      Subject-Wise Accuracy Comparison
                    </h3>
                    <p className="text-xs text-slate-500">
                      Compare accuracy across every subject attempted
                    </p>
                  </div>
                  <div className="space-y-3">
                    {data.subjectAnalysis.map((sub) => (
                      <div key={sub.subject} className="space-y-1">
                        <div className="flex items-center justify-between text-xs font-bold">
                          <span className="text-slate-800">{sub.subject}</span>
                          <div className="flex items-center gap-2">
                            <ClassificationBadge
                              status={sub.classification}
                              minSample={minSample}
                            />
                            <span className="text-slate-900">
                              {sub.accuracyPercentage}%
                            </span>
                          </div>
                        </div>
                        <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={`h-full rounded-full ${
                              sub.classification === "STRONG"
                                ? "bg-emerald-500"
                                : sub.classification === "WEAK"
                                ? "bg-rose-500"
                                : "bg-indigo-500"
                            }`}
                            style={{ width: `${sub.accuracyPercentage}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Time Management Trends */}
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
                  <div>
                    <h3 className="text-sm font-black text-slate-900">
                      Time Management Trend
                    </h3>
                    <p className="text-xs text-slate-500">
                      Average seconds per attempted question per test
                    </p>
                  </div>
                  <div className="space-y-3">
                    {data.trends.map((t, idx) => (
                      <div key={t.attemptId} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-slate-700 truncate">
                            #{idx + 1} {t.shiftName}
                          </span>
                          <span className="font-bold text-slate-900 shrink-0 ml-2">
                            {t.avgSecondsPerQuestion}s / Q ({formatDuration(t.timeTakenSeconds)})
                          </span>
                        </div>
                        <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full bg-amber-500"
                            style={{
                              width: `${Math.min(
                                100,
                                Math.max(
                                  5,
                                  (t.avgSecondsPerQuestion / maxTrendAvgTime) * 100
                                )
                              )}%`,
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </section>

            {/* 3. SUBJECT-WISE ANALYSIS TABLE */}
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-black text-slate-900 flex items-center gap-2">
                  <BookOpen className="h-5 w-5 text-indigo-600" />
                  Subject-Wise Analysis
                </h2>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500">
                  <Info className="h-3.5 w-3.5" />
                  Strong &ge;{data.thresholds.strongAccuracyMin}%, Weak &lt;
                  {data.thresholds.weakAccuracyMaxExclusive}% (requires &ge;{minSample} attempted Qs)
                </span>
              </div>

              <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-100 bg-slate-50 text-xs font-bold uppercase text-slate-500">
                    <tr>
                      <th className="px-5 py-3.5">Subject</th>
                      <th className="px-5 py-3.5">Accuracy</th>
                      <th className="px-5 py-3.5">Attempted</th>
                      <th className="px-5 py-3.5">Correct / Incorrect</th>
                      <th className="px-5 py-3.5">Avg Time / Q</th>
                      <th className="px-5 py-3.5">Avg Marks</th>
                      <th className="px-5 py-3.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.subjectAnalysis.map((sub) => (
                      <tr key={sub.subject} className="hover:bg-slate-50/70">
                        <td className="px-5 py-4 font-bold text-slate-900">
                          {sub.subject}
                        </td>
                        <td className="px-5 py-4 font-black text-indigo-700">
                          {sub.accuracyPercentage}%
                        </td>
                        <td className="px-5 py-4 text-xs text-slate-600">
                          {sub.attemptedCount} / {sub.totalQuestionsSeen}
                        </td>
                        <td className="px-5 py-4 text-xs">
                          <span className="font-bold text-emerald-700">
                            +{sub.correctCount}
                          </span>{" "}
                          /{" "}
                          <span className="font-bold text-rose-700">
                            -{sub.incorrectCount}
                          </span>
                        </td>
                        <td className="px-5 py-4 text-xs text-slate-600">
                          {sub.avgTimePerQuestionSeconds}s
                        </td>
                        <td className="px-5 py-4 text-xs font-bold text-slate-800">
                          {sub.averageMarks}
                        </td>
                        <td className="px-5 py-4">
                          <ClassificationBadge
                            status={sub.classification}
                            minSample={minSample}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* 4. CHAPTER-WISE ANALYSIS */}
            <section className="space-y-4">
              <h2 className="text-lg font-black text-slate-900 flex items-center gap-2">
                <Layers className="h-5 w-5 text-purple-600" />
                Chapter-Wise Analysis
              </h2>

              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {data.chapterAnalysis.map((ch) => (
                  <div
                    key={`${ch.subject}-${ch.chapter}`}
                    className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="text-[11px] font-bold uppercase text-indigo-600">
                            {ch.subject}
                          </span>
                          <h3 className="text-base font-black text-slate-900">
                            {ch.chapter}
                          </h3>
                        </div>
                        <ClassificationBadge
                          status={ch.classification}
                          minSample={minSample}
                        />
                      </div>

                      <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-slate-600">
                        <div>
                          Accuracy: <strong>{ch.accuracyPercentage}%</strong>
                        </div>
                        <div>
                          Attempted: <strong>{ch.attemptedCount}</strong>
                        </div>
                        <div>
                          Correct / Wrong:{" "}
                          <strong className="text-emerald-700">{ch.correctCount}</strong>{" "}
                          / <strong className="text-rose-700">{ch.incorrectCount}</strong>
                        </div>
                        <div>
                          Avg Time: <strong>{ch.avgTimePerQuestionSeconds}s</strong>
                        </div>
                      </div>
                    </div>

                    {ch.practiceShiftId && (
                      <button
                        onClick={() =>
                          router.push(
                            `/pages/dashboard/jee-mains/instructions?shiftId=${encodeURIComponent(
                              ch.practiceShiftId!
                            )}&returnTo=${encodeURIComponent(
                              "/pages/dashboard/analysis"
                            )}`
                          )
                        }
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-bold text-indigo-700 hover:bg-indigo-100 cursor-pointer"
                      >
                        <span>Open Practice: {ch.practiceShiftName}</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </section>

            {/* 5. PERSONALIZED RECOMMENDATIONS */}
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-black text-slate-900 flex items-center gap-2">
                  <Lightbulb className="h-5 w-5 text-amber-500" />
                  Personalized Recommendations
                </h2>
                <span className="text-[11px] font-semibold text-slate-500">
                  Generated transparently from your actual metrics &amp; thresholds
                </span>
              </div>

              {data.recommendations.length === 0 ? (
                <div className="rounded-2xl border border-slate-200 bg-white p-6 text-xs text-slate-500">
                  No specific weak-area alerts triggered yet. Attempt at least{" "}
                  {minSample} questions per chapter/subject to unlock topic-level recommendations.
                </div>
              ) : (
                <div className="grid gap-4 md:grid-cols-2">
                  {data.recommendations.map((rec, idx) => (
                    <div
                      key={`${rec.type}-${idx}`}
                      className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                              rec.priority === "high"
                                ? "bg-rose-50 text-rose-700 border border-rose-200"
                                : rec.priority === "medium"
                                ? "bg-amber-50 text-amber-800 border border-amber-200"
                                : "bg-indigo-50 text-indigo-700 border border-indigo-200"
                            }`}
                          >
                            {rec.priority} priority
                          </span>
                        </div>
                        <h3 className="mt-2 text-sm font-black text-slate-900">
                          {rec.title}
                        </h3>
                        <p className="mt-1 text-xs text-slate-600">{rec.reason}</p>
                      </div>
                      <button
                        onClick={() => router.push(rec.actionHref)}
                        className="inline-flex w-fit items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
                      >
                        <span>{rec.actionLabel}</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* 6. TEST HISTORY */}
            <section className="space-y-4">
              <h2 className="text-lg font-black text-slate-900 flex items-center gap-2">
                <Calendar className="h-5 w-5 text-blue-600" />
                Submitted Test History ({data.pagination?.total ?? data.testHistory.length})
              </h2>

              <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-100 bg-slate-50 text-xs font-bold uppercase text-slate-500">
                    <tr>
                      <th className="px-5 py-3.5">Exam &amp; Paper</th>
                      <th className="px-5 py-3.5">Date</th>
                      <th className="px-5 py-3.5">Score</th>
                      <th className="px-5 py-3.5">Accuracy</th>
                      <th className="px-5 py-3.5">Time Taken</th>
                      <th className="px-5 py-3.5">C / I / U</th>
                      <th className="px-5 py-3.5 text-right">Result</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.testHistory.map((row) => (
                      <tr key={row.attemptId} className="hover:bg-slate-50/70">
                        <td className="px-5 py-4">
                          <span className="text-[11px] font-bold uppercase text-indigo-600">
                            {row.examName} •{" "}
                            {TEST_TYPE_LABELS[row.testType as PaperTestType] ||
                              row.testType}
                          </span>
                          <p className="font-bold text-slate-900">{row.shiftName}</p>
                        </td>
                        <td className="px-5 py-4 text-xs text-slate-500 whitespace-nowrap">
                          {new Date(row.submittedAt).toLocaleString()}
                        </td>
                        <td className="px-5 py-4 font-black text-slate-900">
                          {row.score} / {row.maxMarks}
                        </td>
                        <td className="px-5 py-4 text-xs font-bold text-emerald-700">
                          {row.accuracyPercentage}%
                        </td>
                        <td className="px-5 py-4 text-xs text-slate-600">
                          {formatDuration(row.timeTakenSeconds)}
                        </td>
                        <td className="px-5 py-4 text-xs">
                          <span className="font-bold text-emerald-700">
                            {row.correctCount}
                          </span>{" "}
                          /{" "}
                          <span className="font-bold text-rose-700">
                            {row.incorrectCount}
                          </span>{" "}
                          / <span className="text-slate-500">{row.unattemptedCount}</span>
                        </td>
                        <td className="px-5 py-4 text-right">
                          <button
                            onClick={() =>
                              router.push(
                                `/pages/dashboard/jee-mains/result?attemptId=${encodeURIComponent(
                                  row.attemptId
                                )}&returnTo=${encodeURIComponent(
                                  "/pages/dashboard/analysis"
                                )}`
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-xl bg-indigo-50 border border-indigo-200 px-3 py-1.5 text-xs font-bold text-indigo-700 hover:bg-indigo-100 cursor-pointer"
                          >
                            <span>View Result</span>
                            <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <PaginationControls
                pagination={data.pagination}
                loading={loading}
                onPageChange={setHistoryPage}
                itemLabel="submitted tests"
              />
            </section>
          </>
        )}
      </main>
    </div>
  );
}
