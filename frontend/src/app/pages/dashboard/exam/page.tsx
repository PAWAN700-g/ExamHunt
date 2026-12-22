"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  FileText,
  Layers,
  ListChecks,
  Lock,
  Sparkles,
  Target,
} from "lucide-react";
import {
  fetchExamBySlug,
  TEST_TYPE_LABELS,
  type ExamDashboardDetail,
  type PaperTestType,
  type PublishedPaperSummary,
} from "../../../../lib/examCatalogApi";
import { getAuthToken } from "../../../../lib/apiClient";
import { fetchProfile, updateProfile } from "../../../../lib/profileApi";

const TEST_MODE_TABS: Array<{
  key: PaperTestType;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    key: "FULL_LENGTH",
    label: "Full-Length Mock Tests",
    description: "Complete timed exam simulations matching official blueprint.",
    icon: FileText,
  },
  {
    key: "SECTIONAL",
    label: "Sectional Tests",
    description: "Focused multi-topic speed and accuracy drills per exam section.",
    icon: Layers,
  },
  {
    key: "SUBJECT_WISE",
    label: "Subject-Wise Tests",
    description: "Deep practice targeting individual subjects in this syllabus.",
    icon: BookOpen,
  },
  {
    key: "CHAPTER_WISE",
    label: "Chapter-Wise Tests",
    description: "Targeted mastery tests mapped to specific syllabus chapters.",
    icon: ListChecks,
  },
  {
    key: "PREVIOUS_YEAR",
    label: "Previous-Year Papers",
    description: "Actual archived previous-year question sets stored in ExamHunt.",
    icon: Award,
  },
];

function ExamDashboardContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const slug = (searchParams.get("slug") || "").trim();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [exam, setExam] = useState<ExamDashboardDetail | null>(null);
  const [activeTab, setActiveTab] = useState<PaperTestType>("FULL_LENGTH");
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>("");
  const [selectedChapterId, setSelectedChapterId] = useState<string>("");
  const [currentTargetExam, setCurrentTargetExam] = useState<string>("");
  const [savingTarget, setSavingTarget] = useState(false);

  useEffect(() => {
    const token = getAuthToken();
    if (!token) {
      router.push("/login");
      return;
    }

    if (!slug) {
      setError("No examination selected.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");
    Promise.all([fetchExamBySlug(slug), fetchProfile().catch(() => null)])
      .then(([res, prof]) => {
        setExam(res.exam);
        if (prof?.targetExam) setCurrentTargetExam(prof.targetExam);

        // Automatically select the first test mode that actually has published content
        const papers = res.exam.publishedPapers || [];
        const firstNonEmpty = TEST_MODE_TABS.find((t) =>
          papers.some((p) => p.testType === t.key)
        );
        if (firstNonEmpty) {
          setActiveTab(firstNonEmpty.key);
        } else {
          setActiveTab("FULL_LENGTH");
        }
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : "Failed to load examination.");
      })
      .finally(() => setLoading(false));
  }, [slug, router]);

  const countsByMode = useMemo(() => {
    const counts: Record<PaperTestType, number> = {
      FULL_LENGTH: 0,
      SECTIONAL: 0,
      SUBJECT_WISE: 0,
      CHAPTER_WISE: 0,
      PREVIOUS_YEAR: 0,
    };
    (exam?.publishedPapers || []).forEach((p) => {
      counts[p.testType] = (counts[p.testType] || 0) + 1;
    });
    return counts;
  }, [exam]);

  const availableChapters = useMemo(() => {
    if (!exam) return [];
    const subjects = selectedSubjectId
      ? exam.subjects.filter((s) => s.id === selectedSubjectId)
      : exam.subjects;
    return subjects.flatMap((s) =>
      s.chapters.map((ch) => ({ ...ch, subjectName: s.name }))
    );
  }, [exam, selectedSubjectId]);

  const filteredPapers = useMemo(() => {
    if (!exam) return [];
    return exam.publishedPapers.filter((p) => {
      if (p.testType !== activeTab) return false;
      if (
        (activeTab === "SUBJECT_WISE" || activeTab === "CHAPTER_WISE") &&
        selectedSubjectId &&
        p.subjectId !== selectedSubjectId
      ) {
        return false;
      }
      if (
        activeTab === "CHAPTER_WISE" &&
        selectedChapterId &&
        p.chapterId !== selectedChapterId
      ) {
        return false;
      }
      return true;
    });
  }, [exam, activeTab, selectedSubjectId, selectedChapterId]);

  const handleSetTargetExam = async () => {
    if (!exam) return;
    setSavingTarget(true);
    try {
      const updated = await updateProfile({ targetExam: exam.displayName });
      setCurrentTargetExam(updated.targetExam);
    } catch (err) {
      console.error("Failed to set target exam:", err);
    } finally {
      setSavingTarget(false);
    }
  };

  const handleStartPaper = (paper: PublishedPaperSummary) => {
    if (!exam) return;
    const returnTo = `/pages/dashboard/exam?slug=${encodeURIComponent(exam.slug)}`;
    const params = new URLSearchParams({
      shiftId: paper.id,
      examName: exam.displayName,
      year: String(paper.year || 2026),
      session: paper.session || TEST_TYPE_LABELS[paper.testType],
      examDate: paper.date ? new Date(paper.date).toISOString().split("T")[0] : "",
      shift: paper.name,
      returnTo,
    });
    router.push(`/pages/dashboard/jee-mains/instructions?${params.toString()}`);
  };

  const legacyArchiveHref = useMemo(() => {
    if (!exam) return null;
    if (exam.slug === "jee-mains") return "/pages/dashboard/jee-mains?type=mains";
    if (exam.slug === "jee-advanced") return "/pages/dashboard/jee-mains?type=advanced";
    if (exam.slug === "ssc-cgl") return "/pages/dashboard/ssc-cgl";
    return null;
  }, [exam]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f8fafc] text-slate-600">
        <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-6 py-4 shadow-xs">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent" />
          <span className="font-semibold">Loading Exam Dashboard...</span>
        </div>
      </div>
    );
  }

  if (error || !exam) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f8fafc] p-6">
        <div className="max-w-md rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <h1 className="text-xl font-black text-slate-900">Exam Not Available</h1>
          <p className="mt-2 text-sm text-slate-500">
            {error || "This examination is unavailable or inactive."}
          </p>
          <button
            onClick={() => router.push("/pages/dashboard")}
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-indigo-700"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Exam Hub
          </button>
        </div>
      </div>
    );
  }

  const isTarget =
    currentTargetExam.toLowerCase() === exam.displayName.toLowerCase() ||
    currentTargetExam.toLowerCase() === exam.name.toLowerCase();

  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-900">
      {/* HEADER */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex h-18 max-w-7xl items-center justify-between px-4 sm:px-8">
          <button
            onClick={() => router.push("/pages/dashboard")}
            className="inline-flex items-center gap-2 text-sm font-bold text-slate-600 hover:text-indigo-600 transition cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Exam Hub</span>
          </button>

          <span className="text-base font-black tracking-tight text-slate-900">
            Exam<span className="text-blue-600">Hunt</span>
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-8 space-y-8">
        {/* EXAM HERO SUMMARY */}
        <section className="rounded-3xl border border-indigo-100 bg-white p-6 sm:p-8 shadow-xs">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                {exam.category && (
                  <span className="rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-bold uppercase tracking-wider text-indigo-700">
                    {exam.category.name}
                  </span>
                )}
                {exam.isAvailable ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {exam.publishedPapers.length} Published Test
                    {exam.publishedPapers.length === 1 ? "" : "s"}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100 px-3 py-1 text-xs font-bold text-slate-600">
                    <Lock className="h-3.5 w-3.5" />
                    No Published Tests Yet
                  </span>
                )}
              </div>

              <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900">
                {exam.displayName} Preparation Workspace
              </h1>
              {exam.description && (
                <p className="max-w-2xl text-sm text-slate-600">{exam.description}</p>
              )}

              <div className="flex flex-wrap gap-3 pt-1 text-xs font-bold text-slate-600">
                <span className="inline-flex items-center gap-1.5 rounded-xl bg-slate-50 border border-slate-200 px-3 py-1.5">
                  <Clock className="h-3.5 w-3.5 text-indigo-600" />
                  Default Duration: {exam.defaultDurationMinutes} mins
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-xl bg-slate-50 border border-slate-200 px-3 py-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
                  Marking: +{exam.defaultPositiveMarks} / {exam.defaultNegativeMarks}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-xl bg-slate-50 border border-slate-200 px-3 py-1.5">
                  <BookOpen className="h-3.5 w-3.5 text-blue-600" />
                  {exam.subjects.length} Syllabus Subjects
                </span>
              </div>
            </div>

            <div className="flex flex-wrap gap-3 shrink-0">
              <button
                onClick={handleSetTargetExam}
                disabled={savingTarget || isTarget}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition ${
                  isTarget
                    ? "border border-emerald-200 bg-emerald-50 text-emerald-700"
                    : "border border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 cursor-pointer"
                }`}
              >
                <Target className="h-4 w-4" />
                {isTarget
                  ? "Your Target Exam"
                  : savingTarget
                  ? "Saving..."
                  : "Set as My Target Exam"}
              </button>

              {legacyArchiveHref && (
                <button
                  onClick={() => router.push(legacyArchiveHref)}
                  className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
                >
                  <span>Open Year-wise PYQ Archive</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        </section>

        {/* TEST MODE NAVIGATION TABS */}
        <section className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {TEST_MODE_TABS.map((tab) => {
              const Icon = tab.icon;
              const count = countsByMode[tab.key] || 0;
              const active = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  onClick={() => {
                    setActiveTab(tab.key);
                    setSelectedSubjectId("");
                    setSelectedChapterId("");
                  }}
                  className={`flex flex-col justify-between rounded-2xl border p-4 text-left transition cursor-pointer ${
                    active
                      ? "border-indigo-500 bg-indigo-600 text-white shadow-md shadow-indigo-200"
                      : "border-slate-200 bg-white text-slate-800 hover:border-indigo-200 hover:shadow-xs"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div
                      className={`rounded-xl p-2 ${
                        active ? "bg-white/15 text-white" : "bg-indigo-50 text-indigo-600"
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        active
                          ? "bg-white text-indigo-700"
                          : count > 0
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      {count} {count === 1 ? "Test" : "Tests"}
                    </span>
                  </div>
                  <div className="mt-3">
                    <p className="text-sm font-black">{tab.label}</p>
                    <p
                      className={`mt-1 text-[11px] leading-relaxed ${
                        active ? "text-indigo-100" : "text-slate-500"
                      }`}
                    >
                      {tab.description}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          {/* SUBJECT / CHAPTER FILTERS FOR SUBJECT-WISE & CHAPTER-WISE MODES */}
          {(activeTab === "SUBJECT_WISE" || activeTab === "CHAPTER_WISE") &&
            exam.subjects.length > 0 && (
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold text-slate-500 mr-1">
                    Filter Subject:
                  </span>
                  <button
                    onClick={() => {
                      setSelectedSubjectId("");
                      setSelectedChapterId("");
                    }}
                    className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                      !selectedSubjectId
                        ? "bg-indigo-600 text-white"
                        : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                    }`}
                  >
                    All Subjects
                  </button>
                  {exam.subjects.map((sub) => (
                    <button
                      key={sub.id}
                      onClick={() => {
                        setSelectedSubjectId(sub.id);
                        setSelectedChapterId("");
                      }}
                      className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                        selectedSubjectId === sub.id
                          ? "bg-indigo-600 text-white"
                          : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                      }`}
                    >
                      {sub.name}
                    </button>
                  ))}
                </div>

                {activeTab === "CHAPTER_WISE" && (
                  <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                    <span className="text-xs font-bold text-slate-500 mr-1">
                      Filter Chapter:
                    </span>
                    <select
                      value={selectedChapterId}
                      onChange={(e) => setSelectedChapterId(e.target.value)}
                      className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold outline-none focus:border-indigo-500"
                    >
                      <option value="">All Chapters</option>
                      {availableChapters.map((ch) => (
                        <option key={ch.id} value={ch.id}>
                          {ch.subjectName} — {ch.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            )}

          {/* PUBLISHED TESTS LIST */}
          {filteredPapers.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-12 text-center">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
                <Lock className="h-5 w-5" />
              </div>
              <h2 className="text-base font-black text-slate-900">
                No Published {TEST_TYPE_LABELS[activeTab]} Available Yet
              </h2>
              <p className="mx-auto mt-1.5 max-w-md text-xs text-slate-500">
                ExamHunt only shows tests that have published, verified questions in PostgreSQL. Once an administrator publishes papers for {exam.displayName} under {TEST_TYPE_LABELS[activeTab]}, they will appear here automatically.
              </p>
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {filteredPapers.map((paper) => (
                <div
                  key={paper.id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                      <span className="rounded-lg bg-emerald-50 px-2.5 py-0.5 text-emerald-700 border border-emerald-200">
                        Published
                      </span>
                      <span className="rounded-lg bg-indigo-50 px-2.5 py-0.5 text-indigo-700">
                        {paper.year} • {paper.session}
                      </span>
                      {paper.subjectName && (
                        <span className="rounded-lg bg-slate-100 px-2.5 py-0.5 text-slate-700">
                          {paper.subjectName}
                        </span>
                      )}
                      {paper.chapterName && (
                        <span className="rounded-lg bg-purple-50 px-2.5 py-0.5 text-purple-700">
                          {paper.chapterName}
                        </span>
                      )}
                    </div>

                    <h3 className="mt-3 text-base font-black text-slate-900">
                      {paper.name}
                    </h3>

                    <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-slate-600">
                      <div className="flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5 text-indigo-600" />
                        <span>{paper.durationMinutes} mins</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <FileText className="h-3.5 w-3.5 text-indigo-600" />
                        <span>{paper.questionCount} Questions</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Award className="h-3.5 w-3.5 text-emerald-600" />
                        <span>Max Marks: {paper.maxMarks}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5 text-slate-400" />
                        <span>
                          +{paper.positiveMarks} / {paper.negativeMarks}
                        </span>
                      </div>
                    </div>
                  </div>

                  <button
                    onClick={() => handleStartPaper(paper)}
                    className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-indigo-700 cursor-pointer"
                  >
                    <span>Start Examination</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* SYLLABUS OVERVIEW */}
        {exam.subjects.length > 0 && (
          <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs">
            <h2 className="text-base font-black text-slate-900">
              Configured Syllabus Subjects & Chapters
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Subjects and chapters configured for {exam.displayName}.
            </p>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {exam.subjects.map((sub) => (
                <div
                  key={sub.id}
                  className="rounded-2xl border border-slate-100 bg-slate-50/70 p-4"
                >
                  <p className="text-sm font-bold text-slate-900">{sub.name}</p>
                  {sub.chapters.length === 0 ? (
                    <p className="mt-1 text-xs text-slate-400">
                      No chapters added yet.
                    </p>
                  ) : (
                    <ul className="mt-2 space-y-1 text-xs text-slate-600">
                      {sub.chapters.map((ch) => (
                        <li key={ch.id} className="flex items-center gap-1.5">
                          <span className="h-1.5 w-1.5 rounded-full bg-indigo-500" />
                          <span>{ch.name}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}

export default function ExamDashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#f8fafc]">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-indigo-100 border-t-indigo-600" />
        </div>
      }
    >
      <ExamDashboardContent />
    </Suspense>
  );
}
