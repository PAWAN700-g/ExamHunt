"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Award,
  BarChart3,
  BookOpen,
  Calendar,
  CalendarCheck2,
  CheckCircle2,
  ClipboardList,
  Clock,
  Compass,
  Filter,
  Flame,
  HelpCircle,
  Info,
  Layers,
  Lightbulb,
  Minus,
  RotateCcw,
  Target,
  TrendingDown,
  TrendingUp,
  Trophy,
  XCircle,
} from "lucide-react";
import { getAuthToken } from "../../../../lib/apiClient";
import {
  fetchStudentAnalysis,
  type AnalysisTrendPoint,
  type ChapterAnalysisRow,
  type ClassificationStatus,
  type StudentAnalysisResponse,
  type SubjectAnalysisRow,
  type TrendDirection,
} from "../../../../lib/studentApi";
import { TEST_TYPE_LABELS, type PaperTestType } from "../../../../lib/examCatalogApi";
import { useStudentTheme } from "../../../../lib/studentTheme";
import { HelpHint } from "../../../components/student/HelpHint";
import { PaginationControls } from "../../../components/PaginationControls";

type DatePreset = "ALL" | "7D" | "30D" | "CUSTOM";

function toIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getPresetRange(preset: "7D" | "30D"): { from: string; to: string } {
  const now = new Date();
  const start = new Date(now);
  start.setDate(now.getDate() - (preset === "7D" ? 6 : 29));
  return {
    from: toIsoDate(start),
    to: toIsoDate(now),
  };
}

function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) return `${hrs}h ${mins}m`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function ClassificationBadge({
  status,
  minSample,
  darkMode,
}: {
  status: ClassificationStatus;
  minSample: number;
  darkMode: boolean;
}) {
  if (status === "STRONG") {
    return (
      <span
        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
          darkMode
            ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
            : "border-emerald-200 bg-emerald-50 text-emerald-700"
        }`}
      >
        Strong
      </span>
    );
  }
  if (status === "WEAK") {
    return (
      <span
        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
          darkMode
            ? "border-rose-500/35 bg-rose-500/15 text-rose-300"
            : "border-rose-200 bg-rose-50 text-rose-700"
        }`}
      >
        Weak
      </span>
    );
  }
  if (status === "AVERAGE") {
    return (
      <span
        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
          darkMode
            ? "border-amber-500/35 bg-amber-500/15 text-amber-300"
            : "border-amber-200 bg-amber-50 text-amber-800"
        }`}
      >
        Developing
      </span>
    );
  }
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
        darkMode
          ? "border-slate-700 bg-slate-800/80 text-slate-300"
          : "border-slate-200 bg-slate-100 text-slate-600"
      }`}
    >
      Needs &ge;{minSample} Qs
    </span>
  );
}

function TrendDeltaBadge({
  delta,
  direction,
  darkMode,
}: {
  delta?: number | null;
  direction?: TrendDirection | null;
  darkMode: boolean;
}) {
  if (delta === null || delta === undefined || !direction) {
    return (
      <span
        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
          darkMode
            ? "border-slate-700 bg-slate-800/60 text-slate-400"
            : "border-slate-200 bg-slate-50 text-slate-500"
        }`}
      >
        Needs &ge;2 tests
      </span>
    );
  }

  if (direction === "IMPROVING") {
    return (
      <span
        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold ${
          darkMode
            ? "border-emerald-500/30 bg-emerald-500/15 text-emerald-300"
            : "border-emerald-200 bg-emerald-50 text-emerald-700"
        }`}
      >
        <TrendingUp className="h-3 w-3" />+{delta}%
      </span>
    );
  }

  if (direction === "DECLINING") {
    return (
      <span
        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold ${
          darkMode
            ? "border-rose-500/30 bg-rose-500/15 text-rose-300"
            : "border-rose-200 bg-rose-50 text-rose-700"
        }`}
      >
        <TrendingDown className="h-3 w-3" />
        {delta}%
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
        darkMode
          ? "border-indigo-500/30 bg-indigo-500/15 text-indigo-300"
          : "border-indigo-200 bg-indigo-50 text-indigo-700"
      }`}
    >
      <Minus className="h-3 w-3" />
      Steady ({delta > 0 ? `+${delta}` : delta}%)
    </span>
  );
}

function ResponsiveLineTrendChart({
  title,
  subtitle,
  points,
  valueAccessor,
  tooltipFormatter,
  emptyMessage,
  strokeColor,
  fillColor,
  minValue = 0,
  maxValue = 100,
  darkMode,
}: {
  title: string;
  subtitle: string;
  points: AnalysisTrendPoint[];
  valueAccessor: (p: AnalysisTrendPoint) => number;
  tooltipFormatter: (p: AnalysisTrendPoint, val: number) => {
    primary: string;
    secondary: string;
  };
  emptyMessage: string;
  strokeColor: string;
  fillColor: string;
  minValue?: number;
  maxValue?: number;
  darkMode: boolean;
}) {
  const [activeIdx, setActiveIdx] = useState<number | null>(null);

  const cardSurface = darkMode
    ? "border-slate-800 bg-[#111833]"
    : "border-slate-200 bg-white";
  const mutedText = darkMode ? "text-slate-400" : "text-slate-500";
  const titleText = darkMode ? "text-white" : "text-slate-900";

  if (points.length === 0) {
    return (
      <figure className={`rounded-2xl border p-5 shadow-xs ${cardSurface}`}>
        <h3 className={`text-sm font-black ${titleText}`}>{title}</h3>
        <p className={`mt-1 text-xs ${mutedText}`}>{subtitle}</p>
        <div
          className={`mt-5 rounded-xl border border-dashed py-10 px-4 text-center text-xs ${
            darkMode
              ? "border-slate-700 bg-slate-900/50 text-slate-400"
              : "border-slate-200 bg-slate-50 text-slate-500"
          }`}
        >
          {emptyMessage}
        </div>
      </figure>
    );
  }

  const width = 560;
  const height = 212;
  const padX = 44;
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
  const tip = tooltipFormatter(highlighted.point, highlighted.val);

  return (
    <figure className={`rounded-2xl border p-5 shadow-xs space-y-3 ${cardSurface}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className={`text-sm font-black ${titleText}`}>{title}</h3>
          <p className={`text-xs ${mutedText}`}>{subtitle}</p>
        </div>
        <div
          className={`rounded-xl border px-3 py-1.5 text-right ${
            darkMode
              ? "border-slate-700 bg-[#0b1026]"
              : "border-slate-200 bg-slate-50"
          }`}
        >
          <p className={`text-[10px] font-bold uppercase truncate max-w-[190px] ${mutedText}`}>
            {highlighted.point.shiftName}
          </p>
          <p className={`text-xs font-black ${titleText}`}>{tip.primary}</p>
          <p className={`text-[10px] ${mutedText}`}>{tip.secondary}</p>
        </div>
      </div>

      <div className="w-full">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-auto w-full"
          role="img"
          aria-label={`${title}. Latest value: ${tip.primary}`}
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
                  stroke={darkMode ? "#1e293b" : "#e2e8f0"}
                  strokeDasharray="3 3"
                />
                <text
                  x={padX - 8}
                  y={y + 3}
                  textAnchor="end"
                  fill={darkMode ? "#94a3b8" : "#64748b"}
                  fontSize="10"
                >
                  {labelVal}%
                </text>
              </g>
            );
          })}

          {areaPath && (
            <path d={areaPath} fill={fillColor} opacity={darkMode ? 0.22 : 0.16} />
          )}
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

          {coords.map((c, idx) => {
            const isSelected = activeIdx === idx || (activeIdx === null && idx === coords.length - 1);
            return (
              <g key={c.point.attemptId}>
                <circle
                  cx={c.x}
                  cy={c.y}
                  r={isSelected ? 7 : 5}
                  fill={darkMode ? "#111833" : "#ffffff"}
                  stroke={strokeColor}
                  strokeWidth={3}
                  tabIndex={0}
                  role="button"
                  aria-label={`Test ${idx + 1}: ${c.point.shiftName}, ${tooltipFormatter(c.point, c.val).primary}`}
                  className="cursor-pointer transition-all outline-none"
                  onMouseEnter={() => setActiveIdx(idx)}
                  onFocus={() => setActiveIdx(idx)}
                  onClick={() => setActiveIdx(idx)}
                />
                <text
                  x={c.x}
                  y={height - 6}
                  textAnchor="middle"
                  fill={darkMode ? "#94a3b8" : "#64748b"}
                  fontSize="10"
                  fontWeight="600"
                >
                  #{idx + 1}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      <figcaption className={`text-[11px] ${mutedText}`}>
        Click or hover any point (#1 to #{coords.length}) to inspect that attempt&apos;s metrics.
      </figcaption>
    </figure>
  );
}

function QuestionBreakdownDonut({
  correct,
  incorrect,
  unattempted,
  darkMode,
}: {
  correct: number;
  incorrect: number;
  unattempted: number;
  darkMode: boolean;
}) {
  const total = correct + incorrect + unattempted;
  const radius = 44;
  const circumference = 2 * Math.PI * radius;

  const cLen = total > 0 ? (correct / total) * circumference : 0;
  const iLen = total > 0 ? (incorrect / total) * circumference : 0;
  const uLen = total > 0 ? (unattempted / total) * circumference : 0;

  const pct = (val: number) =>
    total > 0 ? `${((val / total) * 100).toFixed(1)}%` : "0%";

  return (
    <div
      className={`rounded-2xl border p-5 shadow-xs space-y-4 ${
        darkMode ? "border-slate-800 bg-[#111833]" : "border-slate-200 bg-white"
      }`}
    >
      <div>
        <h3 className={`text-sm font-black ${darkMode ? "text-white" : "text-slate-900"}`}>
          Correct vs Incorrect vs Unattempted
        </h3>
        <p className={`text-xs ${darkMode ? "text-slate-400" : "text-slate-500"}`}>
          Distribution across all {total} questions encountered
        </p>
      </div>

      <div className="flex flex-col sm:flex-row items-center gap-6">
        <div className="relative h-32 w-32 shrink-0 flex items-center justify-center">
          <svg viewBox="0 0 120 120" className="h-32 w-32 -rotate-90" role="img" aria-label={`Question breakdown: ${correct} correct, ${incorrect} incorrect, ${unattempted} unattempted`}>
            <circle
              cx="60"
              cy="60"
              r={radius}
              fill="transparent"
              stroke={darkMode ? "#1e293b" : "#e2e8f0"}
              strokeWidth="14"
            />
            {total > 0 && (
              <>
                <circle
                  cx="60"
                  cy="60"
                  r={radius}
                  fill="transparent"
                  stroke="#10b981"
                  strokeWidth="14"
                  strokeDasharray={`${cLen} ${circumference}`}
                  strokeDashoffset={0}
                />
                <circle
                  cx="60"
                  cy="60"
                  r={radius}
                  fill="transparent"
                  stroke="#f43f5e"
                  strokeWidth="14"
                  strokeDasharray={`${iLen} ${circumference}`}
                  strokeDashoffset={-cLen}
                />
                <circle
                  cx="60"
                  cy="60"
                  r={radius}
                  fill="transparent"
                  stroke={darkMode ? "#64748b" : "#94a3b8"}
                  strokeWidth="14"
                  strokeDasharray={`${uLen} ${circumference}`}
                  strokeDashoffset={-(cLen + iLen)}
                />
              </>
            )}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className={`text-lg font-black ${darkMode ? "text-white" : "text-slate-900"}`}>
              {total}
            </span>
            <span className={`text-[10px] font-bold uppercase ${darkMode ? "text-slate-400" : "text-slate-500"}`}>
              Total Qs
            </span>
          </div>
        </div>

        <div className="flex-1 w-full space-y-2.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className={`inline-flex items-center gap-2 font-bold ${darkMode ? "text-emerald-300" : "text-emerald-700"}`}>
              <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
              Correct Answers
            </span>
            <span className={`font-black ${darkMode ? "text-white" : "text-slate-900"}`}>
              {correct} ({pct(correct)})
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className={`inline-flex items-center gap-2 font-bold ${darkMode ? "text-rose-300" : "text-rose-700"}`}>
              <XCircle className="h-4 w-4 text-rose-500 shrink-0" />
              Incorrect Answers
            </span>
            <span className={`font-black ${darkMode ? "text-white" : "text-slate-900"}`}>
              {incorrect} ({pct(incorrect)})
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className={`inline-flex items-center gap-2 font-bold ${darkMode ? "text-slate-300" : "text-slate-600"}`}>
              <HelpCircle className="h-4 w-4 text-slate-400 shrink-0" />
              Unattempted / Skipped
            </span>
            <span className={`font-black ${darkMode ? "text-white" : "text-slate-900"}`}>
              {unattempted} ({pct(unattempted)})
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

function resolvePracticeTopicHref(
  row: Pick<SubjectAnalysisRow | ChapterAnalysisRow, "practiceShiftId" | "practiceExamSlug">,
  fallbackMode: "SUBJECT_WISE" | "CHAPTER_WISE"
): string {
  if (row.practiceShiftId) {
    return `/pages/dashboard/jee-mains/instructions?shiftId=${encodeURIComponent(
      row.practiceShiftId
    )}&returnTo=${encodeURIComponent("/pages/dashboard/analysis")}`;
  }
  if (row.practiceExamSlug) {
    return `/pages/dashboard/exam?slug=${encodeURIComponent(
      row.practiceExamSlug
    )}&testType=${fallbackMode}`;
  }
  return "/pages/dashboard/weak-questions";
}

export default function PerformanceAnalysisPage() {
  const router = useRouter();
  const { darkMode } = useStudentTheme("light");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filterError, setFilterError] = useState("");
  const [data, setData] = useState<StudentAnalysisResponse | null>(null);

  const [targetOnly, setTargetOnly] = useState(false);
  const [examId, setExamId] = useState("");
  const [testType, setTestType] = useState("");
  const [datePreset, setDatePreset] = useState<DatePreset>("ALL");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [historyPage, setHistoryPage] = useState(1);

  const loadAnalysis = useCallback(async () => {
    if (dateFrom && dateTo && dateFrom > dateTo) {
      setFilterError("Start date cannot be after end date.");
      setLoading(false);
      return;
    }
    setFilterError("");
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
        limit: 10,
      });
      setData(res);
    } catch (err: unknown) {
      const status =
        typeof err === "object" && err !== null && "status" in err
          ? Number((err as { status?: unknown }).status)
          : 0;
      if (status === 401) {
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

  const handleSelectDatePreset = (preset: DatePreset) => {
    setDatePreset(preset);
    setHistoryPage(1);
    if (preset === "ALL") {
      setDateFrom("");
      setDateTo("");
      return;
    }
    if (preset === "7D" || preset === "30D") {
      const range = getPresetRange(preset);
      setDateFrom(range.from);
      setDateTo(range.to);
      return;
    }
  };

  const handleResetFilters = () => {
    setTargetOnly(false);
    setExamId("");
    setTestType("");
    setDatePreset("ALL");
    setDateFrom("");
    setDateTo("");
    setFilterError("");
    setHistoryPage(1);
  };

  const summary = data?.summary;
  const lifetime = data?.lifetimeSummary;
  const isFilteredView = Boolean(data?.isFiltered);
  const minSample = data?.thresholds.minSampleForClassification ?? 3;
  const highTimeBenchmark = data?.thresholds.highTimePerQuestionSeconds ?? null;
  const hasMeasuredAccuracy = Boolean(
    summary?.hasMeasuredAccuracy ??
      ((summary?.totalCorrect ?? 0) + (summary?.totalIncorrect ?? 0) > 0)
  );
  const hasActiveFilters = Boolean(
    targetOnly || examId || testType || dateFrom || dateTo
  );

  const accuracyPoints = useMemo(
    () =>
      (data?.trends || []).filter(
        (t) => t.hasMeasuredAccuracy ?? (t.attemptedCount ?? 1) > 0
      ),
    [data?.trends]
  );

  const maxTrendAvgTime = useMemo(
    () =>
      Math.max(
        1,
        highTimeBenchmark ?? 1,
        ...(data?.trends || []).map((t) => t.avgSecondsPerQuestion)
      ),
    [data?.trends, highTimeBenchmark]
  );

  const weakSubjects = useMemo(
    () =>
      (data?.subjectAnalysis || []).filter(
        (s) =>
          s.classification === "WEAK" ||
          (s.attemptedCount >= minSample && s.accuracyPercentage < 60 && s.incorrectCount > 0)
      ),
    [data?.subjectAnalysis, minSample]
  );

  const weakChapters = useMemo(
    () => (data?.chapterAnalysis || []).filter((c) => c.classification === "WEAK"),
    [data?.chapterAnalysis]
  );

  const cardSurface = darkMode
    ? "eh-student-card border-slate-800 bg-[#111833]"
    : "eh-student-card border-slate-200 bg-white";
  const subtleSurface = darkMode
    ? "eh-student-subtle border-slate-800 bg-[#0b1026]"
    : "eh-student-subtle border-slate-200 bg-slate-50";
  const headingColor = darkMode ? "text-white" : "text-slate-900";
  const mutedColor = darkMode ? "text-slate-400" : "text-slate-500";
  const selectClasses = darkMode
    ? "rounded-xl border border-slate-700 bg-[#0b1026] px-3 py-2 text-xs sm:text-sm font-semibold text-slate-100 outline-none focus:border-indigo-400"
    : "rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm font-semibold text-slate-900 outline-none focus:border-indigo-500";

  return (
    <div
      className={`eh-student-shell min-h-screen transition-colors ${
        darkMode ? "bg-[#090d1f] text-slate-100" : "bg-[#f8fafc] text-slate-900"
      }`}
    >
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-8 space-y-6">
        {/* COMPACT TOP BAR INSIDE STUDENT SHELL */}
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

            <button
              type="button"
              onClick={() => router.push("/pages/dashboard/revision")}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                darkMode
                  ? "border-indigo-500/30 bg-indigo-500/10 text-indigo-300 hover:bg-indigo-500/20"
                  : "border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
              }`}
            >
              <CalendarCheck2 className="h-3.5 w-3.5" />
              <span>Daily Revision</span>
            </button>
          </div>
        </div>

        {/* HERO HEADER */}
        <section
          className={`relative overflow-hidden rounded-3xl border p-6 sm:p-8 ${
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
                    ? "border-indigo-500/35 bg-indigo-500/15 text-indigo-300"
                    : "border-indigo-200 bg-indigo-50 text-indigo-700"
                }`}
              >
                <BarChart3 className="h-3.5 w-3.5" />
                <span>Verified Submitted-Test Analytics</span>
              </div>
              <h1 className={`text-2xl sm:text-3xl font-black tracking-tight ${headingColor}`}>
                Performance &amp; Mastery Analysis
              </h1>
              <p className={`text-xs sm:text-sm leading-relaxed ${mutedColor}`}>
                Track your score progression, accuracy, subject &amp; chapter mastery, pacing, and rule-based practice actions computed strictly from your submitted tests.
              </p>
            </div>

            {data?.filterOptions.targetExamName && (
              <div
                className={`rounded-2xl border px-4 py-3 text-xs space-y-1 shrink-0 ${
                  darkMode
                    ? "border-indigo-500/30 bg-[#0b1026]/80"
                    : "border-indigo-100 bg-white/90"
                }`}
              >
                <span className={`text-[10px] font-bold uppercase tracking-wider ${mutedColor}`}>
                  Primary Target Exam
                </span>
                <p className={`text-sm font-black ${headingColor}`}>
                  {data.filterOptions.targetExamName}
                </p>
                {data.filterOptions.targetExamSlug && (
                  <button
                    type="button"
                    onClick={() =>
                      router.push(
                        `/pages/dashboard/exam?slug=${encodeURIComponent(
                          data.filterOptions.targetExamSlug!
                        )}`
                      )
                    }
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-400 hover:underline cursor-pointer"
                  >
                    <span>Open Exam Hub</span>
                    <ArrowRight className="h-3 w-3" />
                  </button>
                )}
              </div>
            )}
          </div>
        </section>

        {/* FILTERS */}
        <section className={`rounded-2xl border p-4 sm:p-5 shadow-xs space-y-4 ${cardSurface}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className={`inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider ${mutedColor}`}>
              <Filter className="h-3.5 w-3.5 text-indigo-500" />
              Filter Submitted Attempts
            </span>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1 text-xs font-bold text-indigo-500 hover:underline cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Reset All Filters</span>
              </button>
            )}
          </div>

          {/* Quick date preset pills */}
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: "ALL", label: "All Time" },
                { id: "7D", label: "Last 7 Days" },
                { id: "30D", label: "Last 30 Days" },
                { id: "CUSTOM", label: "Custom Range" },
              ] as Array<{ id: DatePreset; label: string }>
            ).map((preset) => {
              const active = datePreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleSelectDatePreset(preset.id)}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                    active
                      ? "border-indigo-500 bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-xs"
                      : darkMode
                      ? "border-slate-700 bg-[#0b1026] text-slate-300 hover:border-indigo-500/40"
                      : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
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
                  ? "border-indigo-500 bg-gradient-to-r from-indigo-600 to-violet-600 text-white"
                  : darkMode
                  ? "border-slate-700 bg-[#0b1026] text-slate-200 hover:border-indigo-500/40"
                  : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
              }`}
            >
              <Target className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">
                {data?.filterOptions.targetExamName
                  ? `Target: ${data.filterOptions.targetExamName}`
                  : "Target Exam Only"}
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
              className={selectClasses}
            >
              <option value="">All Examinations</option>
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
              className={selectClasses}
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
                setDatePreset("CUSTOM");
                setHistoryPage(1);
              }}
              aria-label="Date From"
              className={selectClasses}
            />

            <input
              type="date"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value);
                setDatePreset("CUSTOM");
                setHistoryPage(1);
              }}
              aria-label="Date To"
              className={selectClasses}
            />
          </div>

          {filterError && (
            <div
              className={`rounded-xl border px-3 py-2 text-xs font-semibold ${
                darkMode
                  ? "border-amber-500/40 bg-amber-500/10 text-amber-300"
                  : "border-amber-200 bg-amber-50 text-amber-800"
              }`}
            >
              {filterError}
            </div>
          )}
        </section>

        {error && (
          <div
            className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm font-semibold ${
              darkMode
                ? "border-rose-500/40 bg-rose-500/15 text-rose-200"
                : "border-rose-200 bg-rose-50 text-rose-800"
            }`}
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={loadAnalysis}
              className="rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-500 cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {/* LOADING SKELETONS */}
        {loading ? (
          <div className="space-y-6" aria-label="Loading performance analytics">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {Array.from({ length: 5 }).map((_, i) => (
                <div
                  key={i}
                  className={`h-32 animate-pulse rounded-2xl border p-5 ${cardSurface}`}
                />
              ))}
            </div>
            <div className="grid gap-6 lg:grid-cols-2">
              <div className={`h-64 animate-pulse rounded-2xl border p-5 ${cardSurface}`} />
              <div className={`h-64 animate-pulse rounded-2xl border p-5 ${cardSurface}`} />
            </div>
          </div>
        ) : !data || summary?.totalTestsAttempted === 0 ? (
          /* BEGINNER-FRIENDLY EMPTY STATE */
          <div className="space-y-6">
            <div
              className={`rounded-3xl border border-dashed p-8 sm:p-12 text-center space-y-4 ${
                darkMode
                  ? "border-indigo-500/35 bg-[#111833]"
                  : "border-slate-300 bg-white"
              }`}
            >
              <div
                className={`mx-auto flex h-14 w-14 items-center justify-center rounded-2xl ${
                  darkMode
                    ? "bg-indigo-500/15 text-indigo-300"
                    : "bg-indigo-50 text-indigo-600"
                }`}
              >
                <ClipboardList className="h-7 w-7" />
              </div>
              <h2 className={`text-xl font-black ${headingColor}`}>
                {hasActiveFilters
                  ? "No Submitted Tests Match These Filters"
                  : "No Submitted Examinations Yet"}
              </h2>
              <p className={`mx-auto max-w-lg text-xs sm:text-sm leading-relaxed ${mutedColor}`}>
                {hasActiveFilters
                  ? "Try clearing one or more filters (exam, test type, or date range) to view your submitted history."
                  : "Your performance dashboard stays 100% authentic — accuracy trends, subject strengths, chapter mastery, and pacing metrics will unlock as soon as you submit your first examination."}
              </p>

              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-bold cursor-pointer ${
                      darkMode
                        ? "border-slate-700 bg-[#0b1026] text-slate-200 hover:border-indigo-400"
                        : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Clear Filters</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() =>
                    router.push(
                      data?.filterOptions.targetExamSlug
                        ? `/pages/dashboard/exam?slug=${encodeURIComponent(
                            data.filterOptions.targetExamSlug
                          )}`
                        : "/pages/dashboard#tests-section"
                    )
                  }
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-2.5 text-xs font-bold text-white shadow-md shadow-indigo-600/25 hover:opacity-95 cursor-pointer"
                >
                  <span>Start Your First Test</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            {data?.recommendations && data.recommendations.length > 0 && (
              <section className="space-y-3">
                <h3 className={`text-sm font-black flex items-center gap-2 ${headingColor}`}>
                  <Lightbulb className="h-4 w-4 text-amber-400" />
                  Rule-Based Next Steps
                </h3>
                <div className="grid gap-4 md:grid-cols-2">
                  {data.recommendations.map((rec, idx) => (
                    <div
                      key={`${rec.type}-${idx}`}
                      className={`flex flex-col justify-between rounded-2xl border p-5 space-y-3 ${cardSurface}`}
                    >
                      <div>
                        <h4 className={`text-sm font-black ${headingColor}`}>{rec.title}</h4>
                        <p className={`mt-1 text-xs leading-relaxed ${mutedColor}`}>{rec.reason}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => router.push(rec.actionHref)}
                        className="inline-flex w-fit items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
                      >
                        <span>{rec.actionLabel}</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        ) : (
          <>
            {/* 1. PERFORMANCE OVERVIEW KPI CARDS */}
            <section aria-label="Performance Overview Metrics" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              <div className={`rounded-2xl border p-5 shadow-xs ${cardSurface}`}>
                <div className={`flex items-center justify-between text-xs font-bold uppercase ${mutedColor}`}>
                  <span>Tests Attempted</span>
                  <ClipboardList className="h-4 w-4 text-indigo-400" />
                </div>
                <p className={`mt-2.5 text-3xl font-black ${headingColor}`}>
                  {summary?.totalTestsAttempted ?? 0}
                </p>
                <p className={`mt-1 text-xs ${mutedColor}`}>
                  {summary?.highestScore
                    ? `Best: ${summary.highestScore.scorePercentage ?? 0}% (${summary.highestScore.score}/${summary.highestScore.maxMarks})`
                    : "Submitted papers"}
                </p>
              </div>

              <div className={`rounded-2xl border p-5 shadow-xs ${cardSurface}`}>
                <div className={`flex items-center justify-between text-xs font-bold uppercase ${mutedColor}`}>
                  <span>Average Score</span>
                  <Trophy className="h-4 w-4 text-violet-400" />
                </div>
                <p className={`mt-2.5 text-3xl font-black ${headingColor}`}>
                  {summary?.averageScorePercentage ?? 0}%
                </p>
                <p className={`mt-1 text-xs ${mutedColor}`}>
                  Avg raw marks: <strong>{summary?.averageScore ?? 0}</strong> (normalized across papers)
                </p>
              </div>

              <div className={`rounded-2xl border p-5 shadow-xs ${cardSurface}`}>
                <div className={`flex items-center justify-between text-xs font-bold uppercase ${mutedColor}`}>
                  <span className="inline-flex items-center gap-1.5">
                    <span>Average Accuracy</span>
                    <HelpHint
                      title="Accuracy Calculation"
                      explanation="Calculated strictly as Correct / Attempted questions x 100 across submitted tests. Unattempted questions never reduce your accuracy."
                      darkMode={darkMode}
                      align="left"
                    />
                  </span>
                  <TrendingUp className="h-4 w-4 text-emerald-400" />
                </div>
                <p
                  className={`mt-2.5 text-2xl sm:text-3xl font-black ${
                    hasMeasuredAccuracy
                      ? darkMode
                        ? "text-emerald-300"
                        : "text-emerald-600"
                      : mutedColor
                  }`}
                >
                  {hasMeasuredAccuracy ? `${summary?.overallAccuracy ?? 0}%` : "Not measured"}
                </p>
                <p className={`mt-1 text-xs ${mutedColor}`}>
                  {hasMeasuredAccuracy
                    ? `${summary?.totalCorrect ?? 0} correct of ${(summary?.totalCorrect ?? 0) + (summary?.totalIncorrect ?? 0)} attempted`
                    : "No questions attempted yet"}
                </p>
              </div>

              <div className={`rounded-2xl border p-5 shadow-xs ${cardSurface}`}>
                <div className={`flex items-center justify-between text-xs font-bold uppercase ${mutedColor}`}>
                  <span>Avg Time / Question</span>
                  <Clock className="h-4 w-4 text-amber-400" />
                </div>
                <p className={`mt-2.5 text-3xl font-black ${headingColor}`}>
                  {hasMeasuredAccuracy
                    ? `${summary?.averageTimePerQuestionSeconds ?? 0}s`
                    : "—"}
                </p>
                <p className={`mt-1 text-xs ${mutedColor}`}>
                  Total study time: {formatDuration(summary?.totalTimeSpentSeconds ?? 0)}
                </p>
              </div>

              <div className={`rounded-2xl border p-5 shadow-xs ${cardSurface}`}>
                <div className={`flex items-center justify-between text-xs font-bold uppercase ${mutedColor}`}>
                  <span>Study Streak (Lifetime)</span>
                  <Flame className="h-4 w-4 text-orange-400" />
                </div>
                <p className={`mt-2.5 text-3xl font-black ${headingColor}`}>
                  {(lifetime?.currentStreak ?? summary?.currentStreak) !== null &&
                  (lifetime?.currentStreak ?? summary?.currentStreak) !== undefined
                    ? `${lifetime?.currentStreak ?? summary?.currentStreak}d`
                    : "—"}
                </p>
                <p className={`mt-1 text-xs ${mutedColor}`}>
                  {isFilteredView && lifetime
                    ? `Account lifetime (${lifetime.totalSubmittedTests} total tests, ${lifetime.savedQuestionsCount} saved)`
                    : (lifetime?.longestStreak ?? summary?.longestStreak) !== null &&
                      (lifetime?.longestStreak ?? summary?.longestStreak) !== undefined
                    ? `Longest streak: ${lifetime?.longestStreak ?? summary?.longestStreak} day${
                        (lifetime?.longestStreak ?? summary?.longestStreak) === 1 ? "" : "s"
                      }`
                    : "Lifetime account streak"}
                </p>
              </div>
            </section>

            {isFilteredView && lifetime && (
              <div
                className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-4 py-2.5 text-xs ${subtleSurface}`}
              >
                <span className="font-bold text-indigo-400">
                  Filtered view active ({summary?.totalTestsAttempted ?? 0} of{" "}
                  {lifetime.totalSubmittedTests} submitted tests shown)
                </span>
                <span className={mutedColor}>
                  Account totals (unfiltered): {lifetime.savedQuestionsCount} saved &bull;{" "}
                  {lifetime.dueRevisionCount} due revisions
                </span>
              </div>
            )}

            {/* 2. PERFORMANCE CHARTS */}
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className={`text-lg font-black flex items-center gap-2 ${headingColor}`}>
                  <BarChart3 className="h-5 w-5 text-indigo-400" />
                  <span>Visual Performance Trends</span>
                  <HelpHint
                    title="Normalized Scores"
                    explanation="Each score is converted to a percentage of that paper's maximum marks so tests with different totals (for example 100 vs 300 marks) compare fairly."
                    darkMode={darkMode}
                    align="left"
                  />
                </h2>
                <span className={`inline-flex items-center gap-1 text-[11px] font-semibold ${mutedColor}`}>
                  <Info className="h-3.5 w-3.5" />
                  Scores are normalized to % so tests with different maximum marks remain comparable.
                </span>
              </div>

              <div className="grid gap-6 lg:grid-cols-2">
                <ResponsiveLineTrendChart
                  title="Accuracy Trend Across Submitted Tests"
                  subtitle="Percentage of attempted questions answered correctly"
                  points={accuracyPoints}
                  valueAccessor={(p) => p.accuracyPercentage}
                  tooltipFormatter={(p, val) => ({
                    primary: `${val}% accuracy`,
                    secondary: `${p.attemptedCount ?? 0} attempted • ${formatShortDate(p.date)}`,
                  })}
                  emptyMessage="Accuracy requires at least 1 attempted question in your submitted tests."
                  strokeColor="#10b981"
                  fillColor="#10b981"
                  darkMode={darkMode}
                />

                <ResponsiveLineTrendChart
                  title="Normalized Score Trend (% of Max Marks)"
                  subtitle="Comparable performance across varying paper totals"
                  points={data.trends}
                  valueAccessor={(p) => p.scorePercentage}
                  tooltipFormatter={(p, val) => ({
                    primary: `${val}% (${p.score} / ${p.maxMarks})`,
                    secondary: `${p.examName} • ${formatShortDate(p.date)}`,
                  })}
                  emptyMessage="Submit a test to plot your normalized score progression."
                  strokeColor="#6366f1"
                  fillColor="#6366f1"
                  minValue={Math.min(0, ...data.trends.map((t) => t.scorePercentage))}
                  maxValue={100}
                  darkMode={darkMode}
                />

                <QuestionBreakdownDonut
                  correct={summary?.totalCorrect ?? 0}
                  incorrect={summary?.totalIncorrect ?? 0}
                  unattempted={summary?.totalUnattempted ?? 0}
                  darkMode={darkMode}
                />

                {/* Time Management Chart */}
                <div className={`rounded-2xl border p-5 shadow-xs space-y-4 ${cardSurface}`}>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className={`text-sm font-black ${headingColor}`}>
                        Time Management Per Test
                      </h3>
                      <p className={`text-xs ${mutedColor}`}>
                        {highTimeBenchmark !== null
                          ? `Average seconds per attempted question vs paper pace (~${highTimeBenchmark}s/Q from paper duration / question count)`
                          : "Average seconds per attempted question vs each paper's duration / question count"}
                      </p>
                    </div>
                  </div>
                  <div className="space-y-3">
                    {data.trends.map((t, idx) => {
                      const measured =
                        t.hasMeasuredAccuracy ?? (t.attemptedCount ?? 1) > 0;
                      const paperTarget =
                        t.benchmarkSecondsPerQuestion ?? highTimeBenchmark;
                      const isOverBenchmark =
                        measured &&
                        paperTarget !== null &&
                        paperTarget !== undefined &&
                        t.avgSecondsPerQuestion > paperTarget;
                      return (
                        <div key={t.attemptId} className="space-y-1">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className={`font-semibold truncate ${headingColor}`}>
                              #{idx + 1} {t.shiftName}
                            </span>
                            <span className={`font-bold shrink-0 ${mutedColor}`}>
                              {measured
                                ? `${t.avgSecondsPerQuestion}s / Q${
                                    paperTarget ? ` (target ${paperTarget}s)` : ""
                                  } • ${formatDuration(t.timeTakenSeconds)}`
                                : `— (${formatDuration(t.timeTakenSeconds)} total)`}
                            </span>
                          </div>
                          <div
                            className={`h-2.5 w-full overflow-hidden rounded-full ${
                              darkMode ? "bg-slate-800" : "bg-slate-100"
                            }`}
                          >
                            <div
                              className={`h-full rounded-full ${
                                !measured
                                  ? "bg-slate-500/40"
                                  : isOverBenchmark
                                  ? "bg-amber-500"
                                  : "bg-indigo-500"
                              }`}
                              style={{
                                width: measured
                                  ? `${Math.min(
                                      100,
                                      Math.max(
                                        6,
                                        (t.avgSecondsPerQuestion / maxTrendAvgTime) * 100
                                      )
                                    )}%`
                                  : "0%",
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </section>

            {/* 3. SUBJECT-WISE & CHAPTER-WISE CHARTS + WEAK AREAS */}
            <section className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className={`text-lg font-black flex items-center gap-2 ${headingColor}`}>
                  <BookOpen className="h-5 w-5 text-violet-400" />
                  <span>Subject-Wise Performance &amp; Weak Areas</span>
                  <HelpHint
                    title="Weak Topic Classification"
                    explanation="Requires at least 3 attempted questions in a topic: accuracy >= 75% is Strong, 50%–74.9% is Developing, and below 50% is Weak."
                    darkMode={darkMode}
                    align="left"
                  />
                </h2>
                <span className={`inline-flex items-center gap-1 text-[11px] font-semibold ${mutedColor}`}>
                  <Info className="h-3.5 w-3.5" />
                  Strong &ge;{data.thresholds.strongAccuracyMin}%, Weak &lt;{data.thresholds.weakAccuracyMaxExclusive}% (requires &ge;{minSample} attempted Qs)
                </span>
              </div>

              {data.subjectAnalysis.length === 0 ? (
                <div className={`rounded-2xl border p-6 text-xs ${cardSurface} ${mutedColor}`}>
                  No subject-level question data recorded yet for these filters.
                </div>
              ) : (
                <div className="grid gap-6 lg:grid-cols-2">
                  {/* Subject-Wise Accuracy Horizontal Bar Chart */}
                  <div className={`rounded-2xl border p-5 shadow-xs space-y-4 ${cardSurface}`}>
                    <div>
                      <h3 className={`text-sm font-black ${headingColor}`}>
                        Subject-Wise Accuracy Chart
                      </h3>
                      <p className={`text-xs ${mutedColor}`}>
                        Mastery &amp; longitudinal improvement across attempted subjects
                      </p>
                    </div>
                    <div className="space-y-3.5">
                      {data.subjectAnalysis.map((sub) => {
                        const subMeasured =
                          sub.hasMeasuredAccuracy ?? sub.attemptedCount > 0;
                        return (
                          <div key={sub.subject} className="space-y-1.5">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
                              <span className={headingColor}>{sub.subject}</span>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <TrendDeltaBadge
                                  delta={sub.trendDelta}
                                  direction={sub.trendDirection}
                                  darkMode={darkMode}
                                />
                                <ClassificationBadge
                                  status={sub.classification}
                                  minSample={minSample}
                                  darkMode={darkMode}
                                />
                                <span className={headingColor}>
                                  {subMeasured ? `${sub.accuracyPercentage}%` : "Not measured"}
                                </span>
                              </div>
                            </div>
                            <div
                              className={`h-2.5 w-full overflow-hidden rounded-full ${
                                darkMode ? "bg-slate-800" : "bg-slate-100"
                              }`}
                            >
                              <div
                                className={`h-full rounded-full ${
                                  !subMeasured
                                    ? "bg-slate-500/30"
                                    : sub.classification === "STRONG"
                                    ? "bg-emerald-500"
                                    : sub.classification === "WEAK"
                                    ? "bg-rose-500"
                                    : "bg-indigo-500"
                                }`}
                                style={{
                                  width: subMeasured ? `${sub.accuracyPercentage}%` : "0%",
                                }}
                              />
                            </div>
                            <div className={`flex flex-wrap items-center justify-between text-[11px] ${mutedColor}`}>
                              <span>
                                Attempted {sub.attemptedCount} / {sub.totalQuestionsSeen} (+{sub.correctCount} / -{sub.incorrectCount})
                              </span>
                              <span>
                                Avg pace: {subMeasured ? `${sub.avgTimePerQuestionSeconds}s/Q` : "—"}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Weak Areas & Targeted Practice Panel */}
                  <div className={`rounded-2xl border p-5 shadow-xs space-y-4 ${cardSurface}`}>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h3 className={`text-sm font-black ${headingColor}`}>
                          Priority Weak Areas &amp; Revision
                        </h3>
                        <p className={`text-xs ${mutedColor}`}>
                          Topics below threshold with direct practice &amp; incorrect-question review
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => router.push("/pages/dashboard/weak-questions")}
                        className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                          darkMode
                            ? "border-rose-500/35 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25"
                            : "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                        }`}
                      >
                        <span>Revise Incorrect Questions</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    {weakSubjects.length === 0 && weakChapters.length === 0 ? (
                      <div
                        className={`rounded-xl border border-dashed p-5 text-xs space-y-2 ${subtleSurface}`}
                      >
                        <p className={`font-bold ${headingColor}`}>
                          No weak subjects or chapters flagged yet
                        </p>
                        <p className={mutedColor}>
                          Topics are marked Weak only when accuracy drops below{" "}
                          {data.thresholds.weakAccuracyMaxExclusive}% across at least {minSample} attempted questions.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {weakChapters.slice(0, 4).map((ch) => (
                          <div
                            key={`weak-ch-${ch.subject}-${ch.chapter}`}
                            className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border p-3.5 ${subtleSurface}`}
                          >
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-[10px] font-bold uppercase text-rose-400">
                                  Weak Chapter • {ch.subject}
                                </span>
                                <TrendDeltaBadge
                                  delta={ch.trendDelta}
                                  direction={ch.trendDirection}
                                  darkMode={darkMode}
                                />
                              </div>
                              <p className={`text-sm font-black truncate ${headingColor}`}>
                                {ch.chapter}
                              </p>
                              <p className={`text-xs ${mutedColor}`}>
                                {ch.accuracyPercentage}% accuracy across {ch.attemptedCount} attempted ({ch.incorrectCount} incorrect)
                              </p>
                            </div>

                            <button
                              type="button"
                              onClick={() =>
                                router.push(resolvePracticeTopicHref(ch, "CHAPTER_WISE"))
                              }
                              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
                            >
                              <span>Practice Weak Topic</span>
                              <ArrowRight className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}

                        {weakSubjects.slice(0, 3).map((sub) => (
                          <div
                            key={`weak-sub-${sub.subject}`}
                            className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border p-3.5 ${subtleSurface}`}
                          >
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-[10px] font-bold uppercase text-amber-400">
                                  Focus Subject
                                </span>
                                <TrendDeltaBadge
                                  delta={sub.trendDelta}
                                  direction={sub.trendDirection}
                                  darkMode={darkMode}
                                />
                              </div>
                              <p className={`text-sm font-black ${headingColor}`}>
                                {sub.subject}
                              </p>
                              <p className={`text-xs ${mutedColor}`}>
                                {sub.accuracyPercentage}% accuracy across {sub.attemptedCount} attempted ({sub.incorrectCount} incorrect)
                              </p>
                            </div>

                            <button
                              type="button"
                              onClick={() =>
                                router.push(resolvePracticeTopicHref(sub, "SUBJECT_WISE"))
                              }
                              className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold cursor-pointer ${
                                darkMode
                                  ? "border-indigo-500/40 bg-indigo-500/15 text-indigo-200 hover:bg-indigo-500/25"
                                  : "border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
                              }`}
                            >
                              <span>Practice Weak Topic</span>
                              <ArrowRight className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Chapter-Wise Performance Chart + Cards */}
              {data.chapterAnalysis.length > 0 && (
                <div className={`rounded-2xl border p-5 shadow-xs space-y-4 ${cardSurface}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className={`text-sm font-black flex items-center gap-2 ${headingColor}`}>
                      <Layers className="h-4 w-4 text-violet-400" />
                      Chapter-Wise Performance Breakdown
                    </h3>
                    <span className={`text-xs ${mutedColor}`}>
                      Sorted by lowest accuracy first to surface practice priorities
                    </span>
                  </div>

                  <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                    {data.chapterAnalysis.map((ch) => (
                      <div
                        key={`${ch.subject}-${ch.chapter}`}
                        className={`flex flex-col justify-between rounded-2xl border p-4 space-y-3 ${subtleSurface}`}
                      >
                        <div className="space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <span className="text-[10px] font-bold uppercase text-indigo-400">
                                {ch.subject}
                              </span>
                              <h4 className={`text-sm font-black truncate ${headingColor}`}>
                                {ch.chapter}
                              </h4>
                            </div>
                            <ClassificationBadge
                              status={ch.classification}
                              minSample={minSample}
                              darkMode={darkMode}
                            />
                          </div>

                          <div
                            className={`h-2 w-full overflow-hidden rounded-full ${
                              darkMode ? "bg-slate-800" : "bg-slate-200"
                            }`}
                          >
                            <div
                              className={`h-full rounded-full ${
                                ch.classification === "STRONG"
                                  ? "bg-emerald-500"
                                  : ch.classification === "WEAK"
                                  ? "bg-rose-500"
                                  : "bg-indigo-500"
                              }`}
                              style={{ width: `${ch.accuracyPercentage}%` }}
                            />
                          </div>

                          <div className={`grid grid-cols-2 gap-1.5 text-xs ${mutedColor}`}>
                            <span>
                              Accuracy:{" "}
                              <strong className={headingColor}>
                                {ch.accuracyPercentage}%
                              </strong>
                            </span>
                            <span>
                              Attempted:{" "}
                              <strong className={headingColor}>
                                {ch.attemptedCount}
                              </strong>
                            </span>
                            <span>
                              C / W:{" "}
                              <strong className="text-emerald-400">{ch.correctCount}</strong> /{" "}
                              <strong className="text-rose-400">{ch.incorrectCount}</strong>
                            </span>
                            <span>
                              Avg Time:{" "}
                              <strong className={headingColor}>
                                {ch.avgTimePerQuestionSeconds}s
                              </strong>
                            </span>
                          </div>

                          <div>
                            <TrendDeltaBadge
                              delta={ch.trendDelta}
                              direction={ch.trendDirection}
                              darkMode={darkMode}
                            />
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() =>
                              router.push(resolvePracticeTopicHref(ch, "CHAPTER_WISE"))
                            }
                            className={`flex-1 inline-flex items-center justify-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-bold cursor-pointer ${
                              darkMode
                                ? "border-indigo-500/35 bg-indigo-500/15 text-indigo-200 hover:bg-indigo-500/25"
                                : "border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
                            }`}
                          >
                            <span>Practice Topic</span>
                            <ArrowRight className="h-3 w-3" />
                          </button>
                          {ch.incorrectCount > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                router.push(
                                  `/pages/dashboard/weak-questions?subject=${encodeURIComponent(
                                    ch.subject
                                  )}&chapter=${encodeURIComponent(ch.chapter)}`
                                )
                              }
                              className={`inline-flex items-center justify-center rounded-xl border px-3 py-1.5 text-xs font-bold cursor-pointer ${
                                darkMode
                                  ? "border-slate-700 bg-[#111833] text-slate-300 hover:border-rose-400"
                                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                              }`}
                            >
                              Revise Errors
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>

            {/* 4. RULE-BASED PERSONALIZED PRACTICE RECOMMENDATIONS */}
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className={`text-lg font-black flex items-center gap-2 ${headingColor}`}>
                  <Lightbulb className="h-5 w-5 text-amber-400" />
                  Rule-Based Practice Plan
                </h2>
                <span className={`inline-flex items-center gap-1 text-[11px] font-semibold ${mutedColor}`}>
                  <Compass className="h-3.5 w-3.5" />
                  Deterministic rules derived directly from your submitted attempts &amp; revision queue
                </span>
              </div>

              {data.recommendations.length === 0 ? (
                <div className={`rounded-2xl border p-6 text-xs ${cardSurface} ${mutedColor}`}>
                  No weak-topic alerts triggered right now. Attempt at least {minSample} questions per topic or bookmark questions to unlock targeted recommendations.
                </div>
              ) : (
                <div className="grid gap-4 md:grid-cols-2">
                  {data.recommendations.map((rec, idx) => (
                    <div
                      key={`${rec.type}-${idx}`}
                      className={`flex flex-col justify-between rounded-2xl border p-5 shadow-xs space-y-3 ${cardSurface}`}
                    >
                      <div className="space-y-2">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                            rec.priority === "high"
                              ? darkMode
                                ? "border-rose-500/35 bg-rose-500/15 text-rose-300"
                                : "border-rose-200 bg-rose-50 text-rose-700"
                              : rec.priority === "medium"
                              ? darkMode
                                ? "border-amber-500/35 bg-amber-500/15 text-amber-300"
                                : "border-amber-200 bg-amber-50 text-amber-800"
                              : darkMode
                              ? "border-indigo-500/35 bg-indigo-500/15 text-indigo-300"
                              : "border-indigo-200 bg-indigo-50 text-indigo-700"
                          }`}
                        >
                          {rec.priority} priority
                        </span>
                        <h3 className={`text-sm font-black ${headingColor}`}>{rec.title}</h3>
                        <p className={`text-xs leading-relaxed ${mutedColor}`}>{rec.reason}</p>
                      </div>

                      <button
                        type="button"
                        onClick={() => router.push(rec.actionHref)}
                        className="inline-flex w-fit items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2 text-xs font-bold text-white shadow-xs hover:opacity-95 cursor-pointer"
                      >
                        <span>{rec.actionLabel}</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* 5. EXAMINATION HISTORY */}
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className={`text-lg font-black flex items-center gap-2 ${headingColor}`}>
                  <Calendar className="h-5 w-5 text-indigo-400" />
                  Submitted Examination History ({data.pagination?.total ?? data.testHistory.length})
                </h2>
                <span className={`text-xs ${mutedColor}`}>
                  Ordered newest first
                </span>
              </div>

              {/* Desktop Table */}
              <div
                className={`hidden lg:block overflow-hidden rounded-2xl border shadow-xs ${cardSurface}`}
              >
                <table className="w-full text-left text-sm">
                  <thead
                    className={`border-b text-xs font-bold uppercase ${
                      darkMode
                        ? "border-slate-800 bg-[#0b1026] text-slate-400"
                        : "border-slate-100 bg-slate-50 text-slate-500"
                    }`}
                  >
                    <tr>
                      <th className="px-5 py-3.5">Examination &amp; Test Type</th>
                      <th className="px-5 py-3.5">Attempt Date</th>
                      <th className="px-5 py-3.5">Score / Max</th>
                      <th className="px-5 py-3.5">Accuracy</th>
                      <th className="px-5 py-3.5">Time Taken</th>
                      <th className="px-5 py-3.5">C / I / U</th>
                      <th className="px-5 py-3.5 text-right">Result</th>
                    </tr>
                  </thead>
                  <tbody
                    className={`divide-y ${
                      darkMode ? "divide-slate-800" : "divide-slate-100"
                    }`}
                  >
                    {data.testHistory.map((row) => {
                      const rowMeasured =
                        row.hasMeasuredAccuracy ?? (row.attemptedCount ?? row.correctCount + row.incorrectCount) > 0;
                      const pct =
                        row.scorePercentage ??
                        (row.maxMarks > 0
                          ? parseFloat(((row.score / row.maxMarks) * 100).toFixed(1))
                          : 0);
                      return (
                        <tr
                          key={row.attemptId}
                          className={
                            darkMode ? "hover:bg-slate-800/30" : "hover:bg-slate-50/70"
                          }
                        >
                          <td className="px-5 py-4">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-[11px] font-bold uppercase text-indigo-400">
                                {row.examName}
                              </span>
                              <span
                                className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                                  darkMode
                                    ? "border-slate-700 bg-[#0b1026] text-slate-300"
                                    : "border-slate-200 bg-slate-100 text-slate-700"
                                }`}
                              >
                                {TEST_TYPE_LABELS[row.testType as PaperTestType] ||
                                  row.testType}
                              </span>
                            </div>
                            <p className={`mt-0.5 font-bold ${headingColor}`}>
                              {row.shiftName}
                            </p>
                          </td>
                          <td className={`px-5 py-4 text-xs whitespace-nowrap ${mutedColor}`}>
                            {formatShortDate(row.submittedAt)}
                          </td>
                          <td className={`px-5 py-4 font-black ${headingColor}`}>
                            {row.score} / {row.maxMarks}{" "}
                            <span className={`text-xs font-semibold ${mutedColor}`}>
                              ({pct}%)
                            </span>
                          </td>
                          <td
                            className={`px-5 py-4 text-xs font-bold ${
                              rowMeasured
                                ? darkMode
                                  ? "text-emerald-300"
                                  : "text-emerald-700"
                                : mutedColor
                            }`}
                          >
                            {rowMeasured ? `${row.accuracyPercentage}%` : "Not measured"}
                          </td>
                          <td className={`px-5 py-4 text-xs ${mutedColor}`}>
                            {formatDuration(row.timeTakenSeconds)}
                          </td>
                          <td className="px-5 py-4 text-xs">
                            <span className="font-bold text-emerald-400">
                              {row.correctCount}
                            </span>{" "}
                            /{" "}
                            <span className="font-bold text-rose-400">
                              {row.incorrectCount}
                            </span>{" "}
                            / <span className={mutedColor}>{row.unattemptedCount}</span>
                          </td>
                          <td className="px-5 py-4 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                router.push(
                                  `/pages/dashboard/jee-mains/result?attemptId=${encodeURIComponent(
                                    row.attemptId
                                  )}&returnTo=${encodeURIComponent(
                                    "/pages/dashboard/analysis"
                                  )}`
                                )
                              }
                              className="inline-flex items-center gap-1 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer"
                            >
                              <span>View Result</span>
                              <ArrowRight className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile / Tablet Card List (Zero Horizontal Overflow) */}
              <div className="grid gap-3 lg:hidden">
                {data.testHistory.map((row) => {
                  const rowMeasured =
                    row.hasMeasuredAccuracy ?? (row.attemptedCount ?? row.correctCount + row.incorrectCount) > 0;
                  const pct =
                    row.scorePercentage ??
                    (row.maxMarks > 0
                      ? parseFloat(((row.score / row.maxMarks) * 100).toFixed(1))
                      : 0);
                  return (
                    <div
                      key={`mobile-${row.attemptId}`}
                      className={`rounded-2xl border p-4 space-y-3 ${cardSurface}`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[11px] font-bold uppercase text-indigo-400">
                              {row.examName}
                            </span>
                            <span
                              className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                                darkMode
                                  ? "border-slate-700 bg-[#0b1026] text-slate-300"
                                  : "border-slate-200 bg-slate-100 text-slate-700"
                              }`}
                            >
                              {TEST_TYPE_LABELS[row.testType as PaperTestType] ||
                                row.testType}
                            </span>
                          </div>
                          <h3 className={`mt-1 text-sm font-black ${headingColor}`}>
                            {row.shiftName}
                          </h3>
                          <p className={`text-xs ${mutedColor}`}>
                            {formatShortDate(row.submittedAt)}
                          </p>
                        </div>

                        <div className="text-right">
                          <p className={`text-sm font-black ${headingColor}`}>
                            {row.score} / {row.maxMarks}
                          </p>
                          <p className={`text-[11px] ${mutedColor}`}>{pct}%</p>
                        </div>
                      </div>

                      <div className={`grid grid-cols-3 gap-2 rounded-xl border p-2.5 text-center text-xs ${subtleSurface}`}>
                        <div>
                          <span className={`block text-[10px] uppercase ${mutedColor}`}>
                            Accuracy
                          </span>
                          <strong className={rowMeasured ? "text-emerald-400" : mutedColor}>
                            {rowMeasured ? `${row.accuracyPercentage}%` : "Not measured"}
                          </strong>
                        </div>
                        <div>
                          <span className={`block text-[10px] uppercase ${mutedColor}`}>
                            Time
                          </span>
                          <strong className={headingColor}>
                            {formatDuration(row.timeTakenSeconds)}
                          </strong>
                        </div>
                        <div>
                          <span className={`block text-[10px] uppercase ${mutedColor}`}>
                            C / I / U
                          </span>
                          <strong className={headingColor}>
                            {row.correctCount}/{row.incorrectCount}/{row.unattemptedCount}
                          </strong>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          router.push(
                            `/pages/dashboard/jee-mains/result?attemptId=${encodeURIComponent(
                              row.attemptId
                            )}&returnTo=${encodeURIComponent(
                              "/pages/dashboard/analysis"
                            )}`
                          )
                        }
                        className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2 text-xs font-bold text-white cursor-pointer"
                      >
                        <span>View Result</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>

              <PaginationControls
                pagination={data.pagination}
                loading={loading}
                onPageChange={setHistoryPage}
                itemLabel="submitted tests"
                darkMode={darkMode}
              />
            </section>
          </>
        )}
      </main>
    </div>
  );
}
