"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BadgeCheck,
  BarChart3,
  BookmarkCheck,
  BookOpen,
  Brain,
  Building2,
  Calendar,
  CalendarCheck2,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Compass,
  FileText,
  Flame,
  GraduationCap,
  HelpCircle,
  Landmark,
  Languages,
  Layers,
  ListChecks,
  Lock,
  PlayCircle,
  Search,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Target,
  TrainFront,
  TrendingUp,
  Trophy,
  Users,
  X,
  Zap,
} from "lucide-react";
import {
  fetchCurrentUser,
  getAuthToken,
  isAdminRole,
} from "../../../lib/apiClient";
import {
  fetchExamCatalog,
  type CatalogCategoryGroup,
  type CatalogExamSummary,
  type PaperTestType,
} from "../../../lib/examCatalogApi";
import {
  fetchProfile,
  fetchStreakData,
  formatPreparationLevelLabel,
  formatStudyDurationLabel,
  recordDailyCheckIn,
  updateProfile,
  type StreakData,
  type TargetExamSummary,
} from "../../../lib/profileApi";
import {
  fetchStudentAnalysis,
  fetchStudentDashboardOverview,
  type StudentAnalysisResponse,
  type StudentDashboardOverviewResponse,
} from "../../../lib/studentApi";
import { useStudentTheme } from "../../../lib/studentTheme";
import {
  clearForceTourStart,
  clearTourStatusForRestart,
  getTourStatus,
  hasForceTourStart,
  hasPendingOnboardingTour,
  resolveTourUserKey,
  saveTourStatus,
  TOUR_START_EVENT,
} from "../../../lib/studentTour";
import { HelpHint } from "../../components/student/HelpHint";
import { StudentGuideContent } from "../../components/student/StudentGuideContent";
import { WebsiteTourOverlay } from "../../components/student/WebsiteTourOverlay";

function getCategoryStyle(slug: string, darkMode: boolean) {
  switch (slug) {
    case "engineering":
      return {
        icon: Brain,
        badge: darkMode
          ? "bg-blue-500/15 text-blue-300 border-blue-500/30"
          : "bg-blue-50 text-blue-700 border-blue-200",
        iconBg: "bg-blue-600 text-white",
      };
    case "ssc":
      return {
        icon: Users,
        badge: darkMode
          ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
          : "bg-emerald-50 text-emerald-700 border-emerald-200",
        iconBg: "bg-emerald-600 text-white",
      };
    case "railway":
      return {
        icon: TrainFront,
        badge: darkMode
          ? "bg-cyan-500/15 text-cyan-300 border-cyan-500/30"
          : "bg-cyan-50 text-cyan-700 border-cyan-200",
        iconBg: "bg-cyan-600 text-white",
      };
    case "banking":
      return {
        icon: Landmark,
        badge: darkMode
          ? "bg-amber-500/15 text-amber-300 border-amber-500/30"
          : "bg-amber-50 text-amber-700 border-amber-200",
        iconBg: "bg-amber-600 text-white",
      };
    case "defence":
      return {
        icon: Shield,
        badge: darkMode
          ? "bg-indigo-500/15 text-indigo-300 border-indigo-500/30"
          : "bg-indigo-50 text-indigo-700 border-indigo-200",
        iconBg: "bg-indigo-600 text-white",
      };
    case "police":
      return {
        icon: BadgeCheck,
        badge: darkMode
          ? "bg-rose-500/15 text-rose-300 border-rose-500/30"
          : "bg-rose-50 text-rose-700 border-rose-200",
        iconBg: "bg-rose-600 text-white",
      };
    case "teaching":
      return {
        icon: GraduationCap,
        badge: darkMode
          ? "bg-violet-500/15 text-violet-300 border-violet-500/30"
          : "bg-violet-50 text-violet-700 border-violet-200",
        iconBg: "bg-violet-600 text-white",
      };
    case "entrance":
      return {
        icon: Compass,
        badge: darkMode
          ? "bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-500/30"
          : "bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200",
        iconBg: "bg-fuchsia-600 text-white",
      };
    default:
      return {
        icon: Building2,
        badge: darkMode
          ? "bg-teal-500/15 text-teal-300 border-teal-500/30"
          : "bg-teal-50 text-teal-700 border-teal-200",
        iconBg: "bg-teal-600 text-white",
      };
  }
}

export default function GeneralDashboard() {
  const router = useRouter();
  const { darkMode } = useStudentTheme("light");

  const [loading, setLoading] = useState(true);
  const [displayName, setDisplayName] = useState("Student");
  const [targetExam, setTargetExam] = useState("");
  const [targetExamsList, setTargetExamsList] = useState<TargetExamSummary[]>([]);
  const [targetExamDate, setTargetExamDate] = useState<string>("");
  const [daysRemaining, setDaysRemaining] = useState<number | null>(null);
  const [savingGoal, setSavingGoal] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [showStreakModal, setShowStreakModal] = useState(false);
  const [checkingIn, setCheckingIn] = useState(false);
  const [pendingTestTab, setPendingTestTab] = useState<PaperTestType | null>(null);

  const [personalOverview, setPersonalOverview] =
    useState<StudentDashboardOverviewResponse | null>(null);
  const [analysisSummary, setAnalysisSummary] =
    useState<StudentAnalysisResponse | null>(null);
  const [tourUserKey, setTourUserKey] = useState<string | null>(null);
  const [tourOpen, setTourOpen] = useState(false);
  const [showTourOffer, setShowTourOffer] = useState(false);

  const [categories, setCategories] = useState<CatalogCategoryGroup[]>([]);
  const [totalExamsCount, setTotalExamsCount] = useState(0);
  const [availableExamsCount, setAvailableExamsCount] = useState(0);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [onlyAvailable, setOnlyAvailable] = useState(false);

  const [streakData, setStreakData] = useState<StreakData>({
    currentStreak: 1,
    longestStreak: 1,
    lastActiveDate: new Date().toISOString(),
    isActiveToday: true,
    streakHistory: [new Date().toISOString().split("T")[0]],
  });

  const refreshPersonalizedOverview = useCallback(async () => {
    try {
      const ov = await fetchStudentDashboardOverview();
      setPersonalOverview(ov);
      if (ov.welcome.fullName) setDisplayName(ov.welcome.fullName);
      setTargetExam(ov.welcome.targetExam || "");
      setTargetExamsList(ov.welcome.targetExams || []);
      setTargetExamDate(ov.welcome.targetExamDate || "");
      setDaysRemaining(ov.welcome.daysRemaining);
    } catch {
      // ignore transient fallback silently
    }
  }, []);

  useEffect(() => {
    const token = getAuthToken();
    if (!token) {
      router.push("/login");
      return;
    }

    const storedName = localStorage.getItem("displayName");
    if (storedName) {
      setDisplayName(storedName);
    }

    Promise.all([
      fetchProfile(),
      fetchStreakData(),
      fetchCurrentUser().catch(() => null),
      fetchExamCatalog().catch(() => null),
      fetchStudentDashboardOverview().catch(() => null),
      fetchStudentAnalysis({ limit: 4 }).catch(() => null),
    ])
      .then(([prof, streak, me, catalog, studentOv, analysisData]) => {
        if (prof?.fullName) setDisplayName(prof.fullName);
        if (prof?.targetExam !== undefined) setTargetExam(prof.targetExam || "");
        if (Array.isArray(prof?.targetExams)) setTargetExamsList(prof.targetExams);
        if (prof?.targetExamDate !== undefined) {
          setTargetExamDate(prof.targetExamDate || "");
        }
        if (prof?.daysRemaining !== undefined) {
          setDaysRemaining(prof.daysRemaining ?? null);
        }
        if (streak) setStreakData(streak);
        if (isAdminRole(me?.user?.role)) setIsAdmin(true);
        const resolvedTourKey = resolveTourUserKey(
          me?.user?.id || prof?.id,
          me?.user?.email || prof?.email
        );
        setTourUserKey(resolvedTourKey);
        if (typeof window !== "undefined") {
          const urlParams = new URLSearchParams(window.location.search);
          if (urlParams.get("tour") === "start" || hasForceTourStart()) {
            setTourOpen(true);
            setShowTourOffer(false);
          } else if (
            resolvedTourKey &&
            !isAdminRole(me?.user?.role) &&
            hasPendingOnboardingTour(resolvedTourKey) &&
            !getTourStatus(resolvedTourKey)
          ) {
            setShowTourOffer(true);
          }
        }
        if (catalog) {
          setCategories(catalog.categories);
          setTotalExamsCount(catalog.totalExams);
          setAvailableExamsCount(catalog.availableExamsCount);
        }
        if (studentOv) {
          setPersonalOverview(studentOv);
          if (studentOv.welcome.fullName) setDisplayName(studentOv.welcome.fullName);
          setTargetExam(studentOv.welcome.targetExam || "");
          if (Array.isArray(studentOv.welcome.targetExams)) {
            setTargetExamsList(studentOv.welcome.targetExams);
          }
          setTargetExamDate(studentOv.welcome.targetExamDate || "");
          setDaysRemaining(studentOv.welcome.daysRemaining);
        }
        if (analysisData) {
          setAnalysisSummary(analysisData);
        }
      })
      .catch((err) => {
        console.warn("Error loading dashboard data:", err);
        if (err?.status === 401 || !getAuthToken()) {
          router.push("/login");
        }
      })
      .finally(() => setLoading(false));
  }, [router]);

  useEffect(() => {
    if (loading || typeof window === "undefined") return;
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get("tour") === "start" || hasForceTourStart()) {
      setShowTourOffer(false);
      setTourOpen(true);
      clearForceTourStart();
      if (urlParams.get("tour") === "start") {
        window.history.replaceState(null, "", "/pages/dashboard");
      }
    }
  }, [loading]);

  useEffect(() => {
    const handleStartTour = () => {
      clearForceTourStart();
      setShowTourOffer(false);
      setTourOpen(true);
    };
    window.addEventListener(TOUR_START_EVENT, handleStartTour);
    return () => window.removeEventListener(TOUR_START_EVENT, handleStartTour);
  }, []);

  const handleManualCheckIn = async () => {
    setCheckingIn(true);
    try {
      const updatedStreak = await recordDailyCheckIn();
      setStreakData(updatedStreak);
      await refreshPersonalizedOverview();
    } catch (err) {
      console.error("Failed to check in:", err);
    } finally {
      setCheckingIn(false);
    }
  };

  const allFlatExams = useMemo(
    () => categories.flatMap((c) => c.exams),
    [categories]
  );

  const matchedTargetExamObj = useMemo(() => {
    const lower = targetExam.trim().toLowerCase();
    if (!lower) return undefined;
    return allFlatExams.find(
      (ex) =>
        ex.displayName.toLowerCase() === lower ||
        ex.name.toLowerCase() === lower
    );
  }, [allFlatExams, targetExam]);

  const primaryExamSlug =
    matchedTargetExamObj?.slug ||
    personalOverview?.welcome.targetExamSlug ||
    null;

  const handleSelectTargetExam = async (examName: string) => {
    setTargetExam(examName);
    setPendingTestTab(null);
    setSavingGoal(true);
    try {
      await updateProfile({ targetExam: examName });
      await refreshPersonalizedOverview();
    } catch (err) {
      console.error("Failed to save target exam:", err);
    } finally {
      setSavingGoal(false);
    }
  };

  const handleTargetDateChange = async (newDate: string) => {
    setTargetExamDate(newDate);
    setSavingGoal(true);
    try {
      const updated = await updateProfile({ targetExamDate: newDate || null });
      setDaysRemaining(updated.daysRemaining ?? null);
      await refreshPersonalizedOverview();
    } catch (err) {
      console.error("Failed to save target date:", err);
    } finally {
      setSavingGoal(false);
    }
  };

  const handleStartPracticing = () => {
    if (primaryExamSlug) {
      router.push(`/pages/dashboard/exam?slug=${encodeURIComponent(primaryExamSlug)}`);
      return;
    }
    const el = document.getElementById("tests-section");
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    router.push("/onboarding?mode=edit");
  };

  const handleResumeActiveExam = () => {
    const active = personalOverview?.welcome.activeAttempt;
    if (!active) return;
    const returnTo = active.examSlug
      ? `/pages/dashboard/exam?slug=${encodeURIComponent(active.examSlug)}`
      : "/pages/dashboard";
    const params = new URLSearchParams({
      shiftId: active.shiftId,
      name: active.shiftName,
      year: String(active.year || 2026),
      returnTo,
    });
    router.push(`/pages/dashboard/jee-mains/workspace?${params.toString()}`);
  };

  const navigateToTestMode = (testType: PaperTestType) => {
    if (primaryExamSlug) {
      router.push(
        `/pages/dashboard/exam?slug=${encodeURIComponent(primaryExamSlug)}&tab=${testType}`
      );
      return;
    }
    setPendingTestTab(testType);
    const catalogEl = document.getElementById("exam-catalog-grid");
    if (catalogEl) {
      catalogEl.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const openExamDashboard = (exam: CatalogExamSummary) => {
    const tabSuffix = pendingTestTab ? `&tab=${pendingTestTab}` : "";
    router.push(
      `/pages/dashboard/exam?slug=${encodeURIComponent(exam.slug)}${tabSuffix}`
    );
  };

  const filteredCategories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return categories
      .filter((cat) => selectedCategory === "all" || cat.slug === selectedCategory)
      .map((cat) => {
        const filteredExams = cat.exams.filter((ex) => {
          if (onlyAvailable && !ex.isAvailable) return false;
          if (!q) return true;
          return `${ex.displayName} ${ex.name} ${cat.name} ${ex.description}`
            .toLowerCase()
            .includes(q);
        });
        return {
          ...cat,
          exams: filteredExams,
        };
      })
      .filter((cat) => cat.exams.length > 0);
  }, [categories, selectedCategory, searchQuery, onlyAvailable]);

  const getPastSevenDays = () => {
    const days = [];
    const today = new Date();
    const history = streakData.streakHistory || [];

    for (let i = 6; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().split("T")[0];
      const dayName = d.toLocaleDateString("en-US", { weekday: "short" });
      const isToday = i === 0;
      const isActive = history.includes(dateStr);
      days.push({ dateStr, dayName, isToday, isActive });
    }
    return days;
  };

  const pastSevenDays = getPastSevenDays();
  const activeAttempt = personalOverview?.welcome.activeAttempt || null;
  const ov = personalOverview?.overview;
  const counts = personalOverview?.counts;

  const weakSubjects = useMemo(
    () =>
      (analysisSummary?.subjectAnalysis || []).filter(
        (s) => s.classification === "WEAK"
      ),
    [analysisSummary]
  );

  const weakChapters = useMemo(
    () =>
      (analysisSummary?.chapterAnalysis || []).filter(
        (c) => c.classification === "WEAK"
      ),
    [analysisSummary]
  );

  const recentAttempts = useMemo(
    () => (analysisSummary?.testHistory || []).slice(0, 4),
    [analysisSummary]
  );

  const daysLabel =
    daysRemaining === null
      ? "No target date set"
      : daysRemaining > 0
      ? `${daysRemaining} ${daysRemaining === 1 ? "day" : "days"} remaining`
      : daysRemaining === 0
      ? "Exam Day Today!"
      : `Target date passed (${Math.abs(daysRemaining)}d ago)`;

  const cardSurface = darkMode
    ? "bg-[#111833] border-indigo-500/20 text-slate-100"
    : "bg-white border-slate-200 text-slate-900";

  const subSurface = darkMode
    ? "bg-[#0d142c] border-slate-800 text-slate-200"
    : "bg-slate-50/80 border-slate-200/80 text-slate-800";

  if (loading) {
    return (
      <div
        className={`eh-student-shell min-h-screen px-4 md:px-8 py-6 md:py-8 space-y-6 ${
          darkMode ? "bg-[#090d1f] text-slate-100" : "bg-[#f8fafc] text-slate-900"
        }`}
      >
        <div className="mx-auto max-w-7xl space-y-6 animate-pulse">
          <div
            className={`eh-student-card h-52 rounded-3xl border ${
              darkMode
                ? "bg-[#111833] border-indigo-500/20"
                : "bg-white border-slate-200"
            }`}
          />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
              <div
                key={n}
                className={`eh-student-card h-28 rounded-2xl border ${
                  darkMode
                    ? "bg-[#111833] border-indigo-500/20"
                    : "bg-white border-slate-200"
                }`}
              />
            ))}
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4].map((n) => (
              <div
                key={n}
                className={`eh-student-card h-32 rounded-2xl border ${
                  darkMode
                    ? "bg-[#111833] border-indigo-500/20"
                    : "bg-white border-slate-200"
                }`}
              />
            ))}
          </div>
        </div>
      </div>
    );
  }

  const quickPracticeCards = [
    {
      tourId: "tour-card-full-mock",
      title: "Full Mock Tests",
      description: "Complete timed CBT simulations matching exam blueprint",
      badge: "Full-Length",
      icon: FileText,
      accent: darkMode
        ? "bg-indigo-500/20 text-indigo-300"
        : "bg-indigo-50 text-indigo-600",
      onClick: () => navigateToTestMode("FULL_LENGTH"),
    },
    {
      tourId: "tour-card-pyq",
      title: "Previous Year Papers",
      description: "Actual archived past exam shifts sorted by year",
      badge: "PYQ Bank",
      icon: Award,
      accent: darkMode
        ? "bg-violet-500/20 text-violet-300"
        : "bg-violet-50 text-violet-600",
      onClick: () => navigateToTestMode("PREVIOUS_YEAR"),
    },
    {
      tourId: "tour-card-subject",
      title: "Subject-wise Tests",
      description: "Focused practice targeting individual syllabus subjects",
      badge: "Subjects",
      icon: BookOpen,
      accent: darkMode
        ? "bg-blue-500/20 text-blue-300"
        : "bg-blue-50 text-blue-600",
      onClick: () => navigateToTestMode("SUBJECT_WISE"),
    },
    {
      tourId: "tour-card-chapter",
      title: "Chapter-wise Tests",
      description: "Targeted topic drills mapped to specific syllabus chapters",
      badge: "Chapters",
      icon: ListChecks,
      accent: darkMode
        ? "bg-cyan-500/20 text-cyan-300"
        : "bg-cyan-50 text-cyan-600",
      onClick: () => navigateToTestMode("CHAPTER_WISE"),
    },
    {
      tourId: "tour-card-sectional",
      title: "Sectional Tests",
      description: "Multi-topic section speed and accuracy practice sets",
      badge: "Sections",
      icon: Layers,
      accent: darkMode
        ? "bg-purple-500/20 text-purple-300"
        : "bg-purple-50 text-purple-600",
      onClick: () => navigateToTestMode("SECTIONAL"),
    },
    {
      tourId: "tour-card-saved",
      title: "Saved Questions",
      description: `${counts?.savedQuestionsCount ?? 0} bookmarked question${
        (counts?.savedQuestionsCount ?? 0) === 1 ? "" : "s"
      } for review`,
      badge: `${counts?.savedQuestionsCount ?? 0} Saved`,
      icon: BookmarkCheck,
      accent: darkMode
        ? "bg-amber-500/20 text-amber-300"
        : "bg-amber-50 text-amber-600",
      onClick: () => router.push("/pages/dashboard/saved"),
    },
    {
      tourId: "tour-card-revision",
      title: "Revision",
      description: `${counts?.dueRevisionCount ?? 0} item${
        (counts?.dueRevisionCount ?? 0) === 1 ? "" : "s"
      } due for spaced revision today`,
      badge: `${counts?.dueRevisionCount ?? 0} Due`,
      icon: CalendarCheck2,
      accent: darkMode
        ? "bg-emerald-500/20 text-emerald-300"
        : "bg-emerald-50 text-emerald-600",
      onClick: () => router.push("/pages/dashboard/revision"),
    },
    {
      tourId: "tour-card-weak",
      title: "Weak Questions",
      description: `${counts?.weakQuestionsCount ?? 0} missed question${
        (counts?.weakQuestionsCount ?? 0) === 1 ? "" : "s"
      } grouped by subject`,
      badge: `${counts?.weakQuestionsCount ?? 0} Flagged`,
      icon: AlertTriangle,
      accent: darkMode
        ? "bg-rose-500/20 text-rose-300"
        : "bg-rose-50 text-rose-600",
      onClick: () => router.push("/pages/dashboard/weak-questions"),
    },
  ];

  return (
    <div
      className={`min-h-screen transition-colors duration-200 ${
        darkMode ? "bg-[#090d1f] text-slate-100" : "bg-[#f8fafc] text-slate-900"
      }`}
    >
      {/* ================= STREAK MODAL ================= */}
      {showStreakModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm">
          <div
            className={`relative w-full max-w-md rounded-3xl p-6 shadow-2xl border transition-all ${
              darkMode
                ? "bg-[#111833] text-white border-indigo-500/30"
                : "bg-white text-slate-900 border-orange-100"
            }`}
          >
            <div
              className={`flex items-center justify-between border-b pb-4 ${
                darkMode ? "border-slate-800" : "border-gray-100"
              }`}
            >
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-orange-500 to-amber-500 flex items-center justify-center text-white shadow-lg shadow-orange-500/30">
                  <Flame size={26} />
                </div>
                <div>
                  <h2 className="text-xl font-extrabold tracking-tight">
                    Study Streak Breakdown
                  </h2>
                  <p className={`text-xs ${darkMode ? "text-slate-400" : "text-gray-500"}`}>
                    Keep learning every day!
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowStreakModal(false)}
                aria-label="Close streak dialog"
                className="p-2 text-gray-400 hover:text-gray-600 rounded-full hover:bg-gray-100/10 transition cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 my-5">
              <div
                className={`p-4 rounded-2xl border flex flex-col items-center justify-center text-center ${
                  darkMode
                    ? "bg-orange-950/30 border-orange-900/50"
                    : "bg-orange-50/80 border-orange-100"
                }`}
              >
                <div className="flex items-center gap-1.5 text-orange-500 mb-1">
                  <Zap size={18} />
                  <span className="text-xs font-bold uppercase tracking-wider">
                    Current
                  </span>
                </div>
                <p className="text-3xl font-extrabold text-orange-500">
                  {streakData.currentStreak}
                </p>
                <span className="text-xs text-orange-400 font-medium mt-0.5">
                  Days Active
                </span>
              </div>

              <div
                className={`p-4 rounded-2xl border flex flex-col items-center justify-center text-center ${
                  darkMode
                    ? "bg-amber-950/30 border-amber-900/50"
                    : "bg-amber-50/80 border-amber-100"
                }`}
              >
                <div className="flex items-center gap-1.5 text-amber-500 mb-1">
                  <Trophy size={18} />
                  <span className="text-xs font-bold uppercase tracking-wider">
                    Best Record
                  </span>
                </div>
                <p className="text-3xl font-extrabold text-amber-500">
                  {streakData.longestStreak}
                </p>
                <span className="text-xs text-amber-400 font-medium mt-0.5">
                  Longest Streak
                </span>
              </div>
            </div>

            <div className={`mb-5 p-4 rounded-2xl border ${subSurface}`}>
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold uppercase text-slate-400 tracking-wider flex items-center gap-1.5">
                  <Calendar size={14} /> Last 7 Days
                </span>
                <span className="text-xs font-semibold text-emerald-500 flex items-center gap-1">
                  <CheckCircle2 size={13} /> Active Track
                </span>
              </div>

              <div className="grid grid-cols-7 gap-1.5 text-center">
                {pastSevenDays.map((d, idx) => (
                  <div key={idx} className="flex flex-col items-center gap-1.5">
                    <span
                      className={`text-[11px] font-bold ${
                        d.isToday ? "text-orange-500" : "text-slate-400"
                      }`}
                    >
                      {d.dayName}
                    </span>
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center transition-all ${
                        d.isActive
                          ? "bg-gradient-to-br from-orange-500 to-amber-500 text-white shadow-md shadow-orange-500/20"
                          : darkMode
                          ? "bg-slate-800 text-slate-500"
                          : "bg-gray-200/70 text-gray-400"
                      } ${d.isToday ? "ring-2 ring-orange-500" : ""}`}
                    >
                      {d.isActive ? (
                        <CheckCircle2 size={18} />
                      ) : (
                        <span className="text-xs font-medium">&bull;</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={handleManualCheckIn}
              disabled={checkingIn}
              className="w-full py-3.5 px-4 rounded-2xl bg-gradient-to-r from-orange-500 to-amber-500 text-white font-bold shadow-lg shadow-orange-500/25 hover:from-orange-600 hover:to-amber-600 transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              <Sparkles size={18} />
              <span>
                {checkingIn ? "Recording Check-In..." : "Record Today's Check-In"}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* ================= MAIN ================= */}
      <main className="mx-auto w-full max-w-7xl px-4 md:px-8 py-6 md:py-8 space-y-8">
        {/* FIRST-TIME WEBSITE TOUR OFFER BANNER */}
        {showTourOffer && !tourOpen && !isAdmin && (
          <section
            aria-label="Website Tour Offer"
            className={`rounded-2xl border p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4 ${
              darkMode
                ? "border-indigo-500/40 bg-gradient-to-r from-[#111833] via-indigo-950/60 to-[#111833]"
                : "border-indigo-200 bg-gradient-to-r from-indigo-50 via-white to-violet-50"
            }`}
          >
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white">
                <Compass className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-sm sm:text-base font-extrabold">
                  Ready for a quick 9-step ExamHunt tour?
                </h2>
                <p
                  className={`text-xs mt-0.5 ${
                    darkMode ? "text-slate-300" : "text-slate-600"
                  }`}
                >
                  Let us show you where tests, performance analysis, saved questions, weak topics, and daily revision live.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  saveTourStatus(tourUserKey, "dismissed");
                  setShowTourOffer(false);
                }}
                className={`rounded-xl border px-3.5 py-2 text-xs font-bold cursor-pointer ${
                  darkMode
                    ? "border-slate-700 bg-[#0b1026] text-slate-300 hover:border-slate-500"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                Maybe Later
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowTourOffer(false);
                  setTourOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2 text-xs font-bold text-white shadow-sm cursor-pointer"
              >
                <PlayCircle className="h-3.5 w-3.5" />
                <span>Start Website Tour</span>
              </button>
            </div>
          </section>
        )}

        {/* RESUME ONBOARDING BANNER */}
        {personalOverview?.welcome &&
          personalOverview.welcome.onboardingCompleted === false &&
          !isAdmin && (
            <section
              className={`rounded-2xl border p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4 ${
                darkMode
                  ? "border-violet-500/40 bg-gradient-to-r from-[#111833] via-indigo-950/60 to-[#111833]"
                  : "border-indigo-200 bg-gradient-to-r from-indigo-50 via-violet-50 to-white"
              }`}
            >
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white">
                  <Sparkles className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-sm sm:text-base font-extrabold">
                    Complete your personalized study setup
                  </h2>
                  <p
                    className={`text-xs mt-0.5 ${
                      darkMode ? "text-slate-300" : "text-slate-600"
                    }`}
                  >
                    You are on Step {personalOverview.welcome.onboardingStep ?? 1} of 5.
                    Finish onboarding to lock in your exam goals and preferences.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => router.push("/onboarding")}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2.5 text-xs sm:text-sm font-bold text-white shadow-sm hover:from-indigo-500 hover:to-violet-500 transition cursor-pointer"
              >
                <span>Resume Setup</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </section>
          )}

        {/* CONTINUE UNFINISHED EXAMINATION CARD */}
        {activeAttempt && (
          <section
            className={`rounded-2xl border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 ${
              darkMode
                ? "border-amber-500/40 bg-gradient-to-r from-[#1a162d] via-[#1b1938] to-[#111833]"
                : "border-amber-200 bg-gradient-to-r from-amber-50 via-white to-indigo-50/40"
            }`}
          >
            <div className="flex items-start gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-500 to-orange-500 text-white shadow-md shadow-amber-500/20">
                <PlayCircle className="h-5 w-5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${
                      darkMode
                        ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                        : "bg-amber-100 text-amber-800 border border-amber-200"
                    }`}
                  >
                    Unfinished Examination
                  </span>
                  <span
                    className={`text-xs font-bold ${
                      darkMode ? "text-amber-300" : "text-amber-700"
                    }`}
                  >
                    {Math.max(1, Math.ceil(activeAttempt.remainingSeconds / 60))} min remaining
                  </span>
                  <HelpHint
                    title="Active Attempt Continuation"
                    explanation="ExamHunt saves your answers and server-synced expiry timestamp continuously in PostgreSQL. Click Continue Examination to pick up right where you paused."
                    darkMode={darkMode}
                    align="left"
                  />
                </div>
                <h2 className="mt-1 text-base font-extrabold">
                  {activeAttempt.examName} &mdash; {activeAttempt.shiftName}
                </h2>
                <p className={`text-xs ${darkMode ? "text-slate-300" : "text-slate-600"}`}>
                  Your server-synced timer and saved answers are preserved. Resume before expiration.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleResumeActiveExam}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-5 py-3 text-sm font-extrabold text-white shadow-md hover:from-amber-600 hover:to-orange-600 transition cursor-pointer"
            >
              <PlayCircle className="h-4 w-4" />
              <span>Continue Examination</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </section>
        )}

        {/* 1. PERSONALIZED HOMEPAGE HERO */}
        <section
          className={`rounded-3xl border p-6 sm:p-8 shadow-sm transition ${
            darkMode
              ? "bg-[#111833] border-indigo-500/25"
              : "bg-gradient-to-br from-white via-white to-indigo-50/60 border-indigo-100"
          }`}
        >
          <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
            <div className="space-y-4 flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${
                    darkMode
                      ? "border-indigo-500/35 bg-indigo-500/15 text-indigo-300"
                      : "border-indigo-200 bg-indigo-50 text-indigo-700"
                  }`}
                >
                  <Target className="h-3.5 w-3.5" />
                  <span>Personalized Homepage</span>
                </span>

                <button
                  type="button"
                  onClick={() => setShowStreakModal(true)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold cursor-pointer transition ${
                    darkMode
                      ? "border-orange-500/35 bg-orange-500/15 text-orange-300 hover:bg-orange-500/25"
                      : "border-orange-200 bg-orange-50 text-orange-700 hover:bg-orange-100"
                  }`}
                >
                  <Flame className="h-3.5 w-3.5 text-orange-500 fill-orange-500" />
                  <span>
                    {streakData.currentStreak}{" "}
                    {streakData.currentStreak === 1 ? "Day" : "Days"} Streak
                  </span>
                </button>

                <button
                  type="button"
                  data-tour-id="tour-profile-prefs"
                  onClick={() => router.push("/onboarding?mode=edit")}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold cursor-pointer transition ${
                    darkMode
                      ? "border-violet-500/35 bg-violet-500/15 text-violet-200 hover:border-violet-400"
                      : "border-slate-200 bg-white text-slate-700 hover:border-indigo-300"
                  }`}
                >
                  <SlidersHorizontal className="h-3 w-3" />
                  <span>Edit Preferences</span>
                </button>
              </div>

              <div data-tour-id="tour-target-exam">
                <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
                  Welcome back, {displayName}
                </h1>
                <p
                  className={`mt-1.5 text-sm ${
                    darkMode ? "text-slate-300" : "text-slate-600"
                  }`}
                >
                  {targetExam ? (
                    <>
                      Preparing for <strong>{targetExam}</strong>
                      {targetExamDate ? (
                        <>
                          {" "}
                          &bull; Target Date: <strong>{targetExamDate}</strong>{" "}
                          <span
                            className={`ml-1 inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold ${
                              darkMode
                                ? "border-amber-500/35 bg-amber-500/15 text-amber-300"
                                : "border-amber-200 bg-amber-50 text-amber-800"
                            }`}
                          >
                            <Clock className="h-3 w-3" />
                            <span>{daysLabel}</span>
                            <HelpHint
                              title="Exam Countdown"
                              explanation="Days remaining are calculated dynamically against UTC calendar days from today to your selected Target Exam Date."
                              darkMode={darkMode}
                            />
                          </span>
                        </>
                      ) : (
                        <span className="ml-1 text-slate-400">
                          &bull; Add a target exam date to track your countdown.
                        </span>
                      )}
                    </>
                  ) : (
                    <span>
                      Select your primary target exam below or run onboarding to tailor your prep.
                    </span>
                  )}
                </p>
              </div>

              {/* Preparation Level, Daily Study Goal & Language Badges */}
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 font-semibold ${subSurface}`}
                >
                  <Compass className="h-3.5 w-3.5 text-indigo-400" />
                  Level:{" "}
                  <strong>
                    {formatPreparationLevelLabel(personalOverview?.welcome.preparationLevel)}
                  </strong>
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 font-semibold ${subSurface}`}
                >
                  <Clock className="h-3.5 w-3.5 text-violet-400" />
                  Daily Goal:{" "}
                  <strong>
                    {formatStudyDurationLabel(personalOverview?.welcome.dailyStudyMinutes)}
                  </strong>
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 font-semibold ${subSurface}`}
                >
                  <Languages className="h-3.5 w-3.5 text-emerald-400" />
                  Language:{" "}
                  <strong>
                    {personalOverview?.welcome.preferredLanguage || "English"}
                  </strong>
                </span>
              </div>

              {/* Multiple Target Exam Switcher */}
              {targetExamsList.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span
                    className={`text-[11px] font-bold uppercase tracking-wider ${
                      darkMode ? "text-slate-400" : "text-slate-500"
                    }`}
                  >
                    Switch Target Exam:
                  </span>
                  {targetExamsList.map((ex, idx) => {
                    const isPrimary =
                      idx === 0 ||
                      ex.displayName.toLowerCase() === targetExam.toLowerCase();
                    return (
                      <button
                        key={ex.slug}
                        type="button"
                        disabled={savingGoal}
                        onClick={() => !isPrimary && handleSelectTargetExam(ex.displayName)}
                        className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                          isPrimary
                            ? "border-violet-500 bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-xs"
                            : darkMode
                            ? "border-slate-700 bg-[#0d142c] text-slate-300 hover:border-indigo-400"
                            : "border-slate-200 bg-white text-slate-700 hover:border-indigo-300"
                        }`}
                      >
                        {ex.displayName}
                        {isPrimary && " (Primary)"}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Quick Dropdown + Date Editor */}
              <div className="flex flex-wrap items-end gap-3 pt-1">
                <div>
                  <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Primary Target
                  </label>
                  <select
                    value={targetExam}
                    onChange={(e) => e.target.value && handleSelectTargetExam(e.target.value)}
                    disabled={savingGoal}
                    aria-label="Select Primary Target Exam"
                    className={`rounded-xl border px-3 py-2 text-xs sm:text-sm font-semibold outline-none focus:border-indigo-500 ${
                      darkMode
                        ? "bg-[#0d142c] border-slate-700 text-white"
                        : "bg-white border-slate-200 text-slate-800"
                    }`}
                  >
                    {!targetExam && <option value="">Select an examination...</option>}
                    {allFlatExams.length === 0 ? (
                      targetExam ? <option value={targetExam}>{targetExam}</option> : null
                    ) : (
                      categories.map((cat) => (
                        <optgroup key={cat.id} label={cat.name}>
                          {cat.exams.map((ex) => (
                            <option key={ex.id} value={ex.displayName}>
                              {ex.displayName}
                            </option>
                          ))}
                        </optgroup>
                      ))
                    )}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Target Exam Date
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="date"
                      value={targetExamDate}
                      onChange={(e) => handleTargetDateChange(e.target.value)}
                      disabled={savingGoal}
                      aria-label="Target Exam Date"
                      className={`rounded-xl border px-3 py-2 text-xs sm:text-sm font-semibold outline-none focus:border-indigo-500 ${
                        darkMode
                          ? "bg-[#0d142c] border-slate-700 text-white"
                          : "bg-white border-slate-200 text-slate-800"
                      }`}
                    />
                    {targetExamDate && (
                      <button
                        type="button"
                        onClick={() => handleTargetDateChange("")}
                        title="Clear target date"
                        className={`rounded-lg border px-2.5 py-2 text-xs font-bold cursor-pointer ${
                          darkMode
                            ? "border-slate-700 text-slate-300 hover:bg-slate-800"
                            : "border-slate-200 text-slate-500 hover:bg-slate-100"
                        }`}
                      >
                        &times;
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Primary Target Examination Side Card & CTA */}
            <div
              className={`w-full lg:w-80 shrink-0 rounded-2xl border p-5 space-y-4 ${subSurface}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-400">
                  Primary Target Card
                </span>
                {matchedTargetExamObj?.isAvailable && (
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${
                      darkMode
                        ? "border-emerald-500/30 bg-emerald-500/15 text-emerald-300"
                        : "border-emerald-200 bg-emerald-50 text-emerald-700"
                    }`}
                  >
                    {matchedTargetExamObj.publishedPapersCount} Live Paper
                    {matchedTargetExamObj.publishedPapersCount === 1 ? "" : "s"}
                  </span>
                )}
              </div>

              <div>
                <h2 className="text-lg font-black">
                  {targetExam || "No Primary Exam Set"}
                </h2>
                <p className={`text-xs mt-1 ${darkMode ? "text-slate-400" : "text-slate-500"}`}>
                  {ov?.targetExamProgress
                    ? `${ov.targetExamProgress.attemptedPapersCount} of ${ov.targetExamProgress.totalPublishedPapers} published papers completed (${ov.targetExamProgress.completionPercentage}%)`
                    : "Choose an exam to track completion progress."}
                </p>
              </div>

              <div
                className={`h-2 w-full overflow-hidden rounded-full ${
                  darkMode ? "bg-slate-800" : "bg-slate-200"
                }`}
              >
                <div
                  className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-500 transition-all"
                  style={{
                    width: `${ov?.targetExamProgress.completionPercentage ?? 0}%`,
                  }}
                />
              </div>

              <button
                type="button"
                data-tour-id="tour-start-practicing"
                onClick={handleStartPracticing}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 via-violet-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 px-5 py-3 text-sm font-extrabold text-white shadow-lg shadow-indigo-600/25 transition cursor-pointer"
              >
                <PlayCircle className="h-4 w-4" />
                <span>Start Practicing</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </section>

        {/* 2. PRACTICE AND PREPARATION SECTION */}
        <section id="tests-section" className="space-y-5 scroll-mt-20">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl sm:text-2xl font-black tracking-tight">
                Practice &amp; Preparation Hub
              </h2>
              <p className={`text-xs sm:text-sm ${darkMode ? "text-slate-400" : "text-slate-500"}`}>
                Jump directly into your active test mode, saved questions, spaced revision, or weak areas
                {targetExam ? ` for ${targetExam}` : ""}.
              </p>
            </div>
          </div>

          <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
            {quickPracticeCards.map((card) => {
              const Icon = card.icon;
              return (
                <button
                  key={card.title}
                  type="button"
                  data-tour-id={card.tourId}
                  onClick={card.onClick}
                  className={`group rounded-2xl border p-4 text-left transition-all hover:-translate-y-0.5 hover:border-indigo-400/70 hover:shadow-md cursor-pointer flex flex-col justify-between gap-3 ${cardSurface}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className={`rounded-xl p-2.5 ${card.accent}`}>
                      <Icon className="h-5 w-5" />
                    </div>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${subSurface}`}
                    >
                      {card.badge}
                    </span>
                  </div>
                  <div>
                    <h3 className="text-sm sm:text-base font-extrabold group-hover:text-indigo-400 transition">
                      {card.title}
                    </h3>
                    <p
                      className={`mt-1 text-xs leading-relaxed ${
                        darkMode ? "text-slate-400" : "text-slate-500"
                      }`}
                    >
                      {card.description}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-indigo-400">
                    <span>Open</span>
                    <ArrowRight className="h-3.5 w-3.5 group-hover:translate-x-0.5 transition-transform" />
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* 3. STUDENT PERFORMANCE SECTION */}
        <section className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl sm:text-2xl font-black tracking-tight">
                Student Performance
              </h2>
              <p className={`text-xs sm:text-sm ${darkMode ? "text-slate-400" : "text-slate-500"}`}>
                Real metrics calculated from your submitted PostgreSQL test attempts and review queues.
              </p>
            </div>
            <button
              type="button"
              data-tour-id="tour-analysis-link"
              onClick={() => router.push("/pages/dashboard/analysis")}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
                darkMode
                  ? "border-indigo-500/35 bg-indigo-500/15 text-indigo-300 hover:bg-indigo-500/25"
                  : "border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
              }`}
            >
              <BarChart3 className="h-4 w-4" />
              <span>Detailed Analysis</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Top 4 Metric Cards */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className={`rounded-2xl border p-5 shadow-xs ${cardSurface}`}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase text-slate-400">
                  Tests Attempted
                </span>
                <div className="rounded-xl bg-blue-500/15 p-2 text-blue-400">
                  <ClipboardCheck className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-3 text-3xl font-black">
                {ov?.totalTestsAttempted ?? analysisSummary?.summary.totalTestsAttempted ?? 0}
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Submitted examinations
              </p>
            </div>

            <div className={`rounded-2xl border p-5 shadow-xs ${cardSurface}`}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase text-slate-400">
                  Average Accuracy
                </span>
                <div className="rounded-xl bg-emerald-500/15 p-2 text-emerald-400">
                  <TrendingUp className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-3 text-3xl font-black">
                {ov?.overallAccuracy ?? analysisSummary?.summary.overallAccuracy ?? 0}%
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Across all attempted questions
              </p>
            </div>

            <div className={`rounded-2xl border p-5 shadow-xs ${cardSurface}`}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase text-slate-400">
                  Average Score
                </span>
                <div className="rounded-xl bg-violet-500/15 p-2 text-violet-400">
                  <Award className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-3 text-3xl font-black">
                {analysisSummary?.summary.averageScore ?? 0}
              </p>
              <p className="mt-1 text-xs text-slate-400">
                {ov?.recentAttempt
                  ? `Latest: ${ov.recentAttempt.score}/${ov.recentAttempt.maxMarks}`
                  : "Complete a test to measure"}
              </p>
            </div>

            <div className={`rounded-2xl border p-5 shadow-xs ${cardSurface}`}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase text-slate-400">
                  Study Streak
                </span>
                <div className="rounded-xl bg-orange-500/15 p-2 text-orange-400">
                  <Flame className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-3 text-3xl font-black text-orange-500">
                {ov?.currentStreak ?? streakData.currentStreak}{" "}
                <span className="text-sm font-bold">
                  {(ov?.currentStreak ?? streakData.currentStreak) === 1 ? "Day" : "Days"}
                </span>
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Best record: {ov?.longestStreak ?? streakData.longestStreak} days
              </p>
            </div>
          </div>

          {/* Real Performance Breakdown Panels (Recent Attempts, Weak Subjects/Chapters, Revision Due) */}
          <div className="grid gap-4 lg:grid-cols-3">
            {/* Recent Attempts */}
            <div className={`rounded-2xl border p-5 flex flex-col justify-between gap-4 ${cardSurface}`}>
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-extrabold uppercase tracking-wider text-indigo-400">
                    Recent Attempts
                  </h3>
                  <button
                    type="button"
                    onClick={() => router.push("/profile")}
                    className="text-xs font-bold text-indigo-400 hover:underline cursor-pointer"
                  >
                    History &rarr;
                  </button>
                </div>

                {recentAttempts.length === 0 ? (
                  <div className={`rounded-xl border p-4 text-xs space-y-2 ${subSurface}`}>
                    <p className="font-semibold">No mock tests submitted yet.</p>
                    <p className={darkMode ? "text-slate-400" : "text-slate-500"}>
                      Take your first timed mock paper to track your recent scores and accuracy trend here.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {recentAttempts.map((att) => (
                      <div
                        key={att.attemptId}
                        className={`rounded-xl border p-3 flex items-center justify-between gap-2 ${subSurface}`}
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-bold truncate">{att.shiftName}</p>
                          <p className="text-[11px] text-slate-400 truncate">
                            {att.examName} &bull; {att.accuracyPercentage}% acc
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            router.push(
                              `/pages/dashboard/jee-mains/result?attemptId=${encodeURIComponent(
                                att.attemptId
                              )}`
                            )
                          }
                          className="shrink-0 rounded-lg bg-indigo-600/90 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-indigo-500 cursor-pointer"
                        >
                          {att.score}/{att.maxMarks}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Weak Subjects & Chapters */}
            <div className={`rounded-2xl border p-5 flex flex-col justify-between gap-4 ${cardSurface}`}>
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-extrabold uppercase tracking-wider text-rose-400">
                    Weak Subjects &amp; Chapters
                  </h3>
                  <button
                    type="button"
                    onClick={() => router.push("/pages/dashboard/weak-questions")}
                    className="text-xs font-bold text-rose-400 hover:underline cursor-pointer"
                  >
                    Review ({counts?.weakQuestionsCount ?? 0}) &rarr;
                  </button>
                </div>

                {weakSubjects.length === 0 && weakChapters.length === 0 ? (
                  <div className={`rounded-xl border p-4 text-xs space-y-2 ${subSurface}`}>
                    <p className="font-semibold">
                      {(ov?.totalTestsAttempted ?? 0) === 0
                        ? "Unlock subject & chapter diagnostics"
                        : "No subjects or chapters currently flagged as weak"}
                    </p>
                    <p className={darkMode ? "text-slate-400" : "text-slate-500"}>
                      {(ov?.totalTestsAttempted ?? 0) === 0
                        ? "Once you attempt questions across mocks, low-accuracy subjects and chapters appear here."
                        : `Check ${counts?.weakQuestionsCount ?? 0} individual weak questions for targeted practice.`}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {weakSubjects.slice(0, 2).map((sub) => (
                      <div
                        key={`sub-${sub.subject}`}
                        className={`rounded-xl border p-3 flex items-center justify-between gap-2 ${subSurface}`}
                      >
                        <div className="min-w-0">
                          <span className="text-[10px] font-bold uppercase text-rose-400 block">
                            Weak Subject
                          </span>
                          <p className="text-xs font-bold truncate">{sub.subject}</p>
                        </div>
                        <span className="shrink-0 rounded-full bg-rose-500/15 px-2.5 py-0.5 text-[11px] font-bold text-rose-400">
                          {sub.accuracyPercentage}% acc
                        </span>
                      </div>
                    ))}
                    {weakChapters.slice(0, 2).map((ch) => (
                      <div
                        key={`ch-${ch.subject}-${ch.chapter}`}
                        className={`rounded-xl border p-3 flex items-center justify-between gap-2 ${subSurface}`}
                      >
                        <div className="min-w-0">
                          <span className="text-[10px] font-bold uppercase text-amber-400 block">
                            Weak Chapter &bull; {ch.subject}
                          </span>
                          <p className="text-xs font-bold truncate">{ch.chapter}</p>
                        </div>
                        <span className="shrink-0 rounded-full bg-rose-500/15 px-2.5 py-0.5 text-[11px] font-bold text-rose-400">
                          {ch.accuracyPercentage}% acc
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Revision Items Due */}
            <div className={`rounded-2xl border p-5 flex flex-col justify-between gap-4 ${cardSurface}`}>
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-extrabold uppercase tracking-wider text-emerald-400">
                    Revision Queue
                  </h3>
                  <button
                    type="button"
                    onClick={() => router.push("/pages/dashboard/revision")}
                    className="text-xs font-bold text-emerald-400 hover:underline cursor-pointer"
                  >
                    Open Queue &rarr;
                  </button>
                </div>

                <div className={`rounded-xl border p-4 space-y-3 ${subSurface}`}>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold">Due Today</span>
                    <span className="text-xl font-black text-emerald-400">
                      {counts?.dueRevisionCount ?? 0}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>Reviewed Today</span>
                    <strong>{counts?.reviewedTodayCount ?? 0}</strong>
                  </div>
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>Total Scheduled</span>
                    <strong>{counts?.totalRevisionCount ?? 0}</strong>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => router.push("/pages/dashboard/revision")}
                className={`w-full inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-bold transition cursor-pointer ${
                  (counts?.dueRevisionCount ?? 0) > 0
                    ? "border-emerald-500 bg-emerald-600 text-white hover:bg-emerald-500"
                    : darkMode
                    ? "border-slate-700 bg-[#0d142c] text-slate-200 hover:border-indigo-400"
                    : "border-slate-200 bg-white text-slate-700 hover:border-indigo-300"
                }`}
              >
                <CalendarCheck2 className="h-4 w-4" />
                <span>
                  {(counts?.dueRevisionCount ?? 0) > 0
                    ? `Start Due Revision (${counts?.dueRevisionCount})`
                    : "Manage Revision Queue"}
                </span>
              </button>
            </div>
          </div>
        </section>

        {/* 4. EXAM CATEGORIES & CATALOGUE */}
        <section id="exam-catalog-grid" className="space-y-6 scroll-mt-20">
          {pendingTestTab && (
            <div
              role="status"
              className={`rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3 ${
                darkMode
                  ? "border-indigo-500/40 bg-indigo-500/15 text-indigo-200"
                  : "border-indigo-200 bg-indigo-50 text-indigo-800"
              }`}
            >
              <span className="text-xs sm:text-sm font-bold">
                Pick an examination card below to open its{" "}
                {pendingTestTab.replace(/_/g, " ").toLowerCase()} tests.
              </span>
              <button
                type="button"
                onClick={() => setPendingTestTab(null)}
                className="text-xs font-bold underline cursor-pointer"
              >
                Clear
              </button>
            </div>
          )}

          <div
            className={`rounded-3xl border p-6 shadow-xs space-y-5 ${cardSurface}`}
          >
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <h2 className="text-xl sm:text-2xl font-black tracking-tight">
                  Exam Categories &amp; Catalogue
                </h2>
                <p
                  className={`mt-1 text-sm ${
                    darkMode ? "text-slate-400" : "text-slate-500"
                  }`}
                >
                  {totalExamsCount} supported competitive examinations &bull;{" "}
                  {availableExamsCount} with published live tests
                </p>
              </div>

              <div className="flex flex-col sm:flex-row gap-3">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search exams (e.g. SSC, RRB, IBPS, NDA)..."
                    className={`w-full sm:w-72 rounded-2xl border pl-10 pr-4 py-2.5 text-sm outline-none transition ${
                      darkMode
                        ? "bg-[#0d142c] border-slate-700 text-white placeholder:text-slate-500 focus:border-indigo-500"
                        : "bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white"
                    }`}
                  />
                </div>

                <button
                  type="button"
                  onClick={() => setOnlyAvailable((prev) => !prev)}
                  className={`rounded-2xl border px-4 py-2.5 text-xs font-bold transition cursor-pointer ${
                    onlyAvailable
                      ? "border-emerald-500 bg-emerald-600 text-white"
                      : darkMode
                      ? "border-slate-700 bg-[#0d142c] text-slate-300 hover:border-indigo-500"
                      : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  {onlyAvailable ? "Showing Live Exams Only" : "Show Live Exams Only"}
                </button>
              </div>
            </div>

            {/* Category Tabs */}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setSelectedCategory("all")}
                className={`rounded-xl px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
                  selectedCategory === "all"
                    ? "bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-xs"
                    : darkMode
                    ? "bg-[#0d142c] text-slate-300 hover:bg-slate-800"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                All Categories ({totalExamsCount})
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.slug)}
                  className={`rounded-xl px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
                    selectedCategory === cat.slug
                      ? "bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-xs"
                      : darkMode
                      ? "bg-[#0d142c] text-slate-300 hover:bg-slate-800"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {cat.name} ({cat.exams.length})
                </button>
              ))}
            </div>

            {/* Quick PYQ Workspaces */}
            <div
              className={`flex flex-wrap items-center gap-2 border-t pt-4 text-xs ${
                darkMode ? "border-slate-800" : "border-slate-100"
              }`}
            >
              <span className="font-bold text-slate-400 mr-1">
                Legacy Year-wise Archives:
              </span>
              <button
                type="button"
                onClick={() => router.push("/pages/dashboard/jee-mains?type=mains")}
                className={`rounded-xl border px-3 py-1.5 font-bold cursor-pointer ${
                  darkMode
                    ? "border-blue-500/35 bg-blue-500/15 text-blue-300"
                    : "border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100"
                }`}
              >
                JEE Mains Year-wise
              </button>
              <button
                type="button"
                onClick={() => router.push("/pages/dashboard/jee-mains?type=advanced")}
                className={`rounded-xl border px-3 py-1.5 font-bold cursor-pointer ${
                  darkMode
                    ? "border-purple-500/35 bg-purple-500/15 text-purple-300"
                    : "border-purple-200 bg-purple-50 text-purple-700 hover:bg-purple-100"
                }`}
              >
                JEE Advanced Archive
              </button>
              <button
                type="button"
                onClick={() => router.push("/pages/dashboard/ssc-cgl")}
                className={`rounded-xl border px-3 py-1.5 font-bold cursor-pointer ${
                  darkMode
                    ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
                    : "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                }`}
              >
                SSC CGL Portal
              </button>
            </div>
          </div>

          {filteredCategories.length === 0 ? (
            <div className={`rounded-3xl border p-10 text-center ${cardSurface}`}>
              <p className="text-base font-bold">
                No examinations match your filter.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setSelectedCategory("all");
                  setOnlyAvailable(false);
                }}
                className="mt-4 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white cursor-pointer"
              >
                Reset Catalogue Filters
              </button>
            </div>
          ) : (
            <div className="space-y-6">
              {filteredCategories.map((cat) => {
                const style = getCategoryStyle(cat.slug, darkMode);
                const Icon = style.icon;
                return (
                  <section
                    key={cat.id}
                    className={`rounded-3xl border p-6 shadow-xs space-y-5 ${cardSurface}`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3.5">
                        <div
                          className={`flex h-11 w-11 items-center justify-center rounded-2xl shadow-sm ${style.iconBg}`}
                        >
                          <Icon className="h-5 w-5" />
                        </div>
                        <div>
                          <h3 className="text-lg sm:text-xl font-black tracking-tight">
                            {cat.name}
                          </h3>
                          {cat.description && (
                            <p
                              className={`text-xs ${
                                darkMode ? "text-slate-400" : "text-slate-500"
                              }`}
                            >
                              {cat.description}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 text-xs font-bold">
                        <span
                          className={`rounded-full border px-3 py-1 ${style.badge}`}
                        >
                          {cat.exams.length} Exams
                        </span>
                        {cat.availableExamsCount > 0 && (
                          <span
                            className={`rounded-full border px-3 py-1 ${
                              darkMode
                                ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
                                : "border-emerald-200 bg-emerald-50 text-emerald-700"
                            }`}
                          >
                            {cat.availableExamsCount} Live
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                      {cat.exams.map((exam) => {
                        const isExamTarget =
                          Boolean(targetExam) &&
                          (targetExam.toLowerCase() === exam.displayName.toLowerCase() ||
                            targetExam.toLowerCase() === exam.name.toLowerCase());

                        return (
                          <div
                            key={exam.id}
                            onClick={() => openExamDashboard(exam)}
                            className={`group flex flex-col justify-between rounded-2xl border p-4 cursor-pointer transition-all hover:-translate-y-0.5 hover:shadow-md ${
                              darkMode
                                ? "bg-[#0d142c] border-slate-800 hover:border-indigo-500/70"
                                : "bg-slate-50/70 border-slate-200 hover:border-indigo-300 hover:bg-white"
                            }`}
                          >
                            <div>
                              <div className="flex items-start justify-between gap-2">
                                <h4 className="text-base font-extrabold group-hover:text-indigo-400 transition">
                                  {exam.displayName}
                                </h4>
                                {exam.isAvailable ? (
                                  <span
                                    className={`shrink-0 inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                                      darkMode
                                        ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
                                        : "border-emerald-200 bg-emerald-50 text-emerald-700"
                                    }`}
                                  >
                                    <CheckCircle2 className="h-3 w-3" />
                                    {exam.publishedPapersCount}{" "}
                                    {exam.publishedPapersCount === 1 ? "Paper" : "Papers"}
                                  </span>
                                ) : (
                                  <span
                                    className={`shrink-0 inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${subSurface}`}
                                  >
                                    <Lock className="h-3 w-3" />
                                    Coming Soon
                                  </span>
                                )}
                              </div>

                              {exam.description && (
                                <p
                                  className={`mt-1.5 text-xs line-clamp-2 ${
                                    darkMode ? "text-slate-400" : "text-slate-500"
                                  }`}
                                >
                                  {exam.description}
                                </p>
                              )}

                              <div className="mt-3 flex flex-wrap gap-2 text-[11px] font-semibold text-slate-400">
                                <span className={`rounded-lg border px-2 py-0.5 ${subSurface}`}>
                                  {exam.defaultDurationMinutes} min
                                </span>
                                <span className={`rounded-lg border px-2 py-0.5 ${subSurface}`}>
                                  +{exam.defaultPositiveMarks} / {exam.defaultNegativeMarks}
                                </span>
                                <span className={`rounded-lg border px-2 py-0.5 ${subSurface}`}>
                                  {exam.subjectCount} Subjects
                                </span>
                              </div>
                            </div>

                            <div
                              className={`mt-4 flex items-center justify-between gap-2 pt-3 border-t ${
                                darkMode ? "border-slate-800" : "border-slate-200/70"
                              }`}
                            >
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleSelectTargetExam(exam.displayName);
                                }}
                                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                                  isExamTarget
                                    ? darkMode
                                      ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/35"
                                      : "bg-emerald-100 text-emerald-700"
                                    : darkMode
                                    ? "bg-[#111833] text-slate-300 border border-slate-700 hover:border-indigo-400"
                                    : "bg-white text-slate-600 border border-slate-200 hover:border-indigo-300"
                                }`}
                              >
                                {isExamTarget ? "Primary Target" : "Set Target"}
                              </button>

                              <span className="inline-flex items-center gap-1 text-xs font-bold text-indigo-400 group-hover:translate-x-0.5 transition">
                                Explore Tests
                                <ArrowRight className="h-3.5 w-3.5" />
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                );
              })}
            </div>
          )}
        </section>

        {/* 5. NEW TO EXAMHUNT WEBSITE GUIDE */}
        <section
          id="guide-section"
          className={`rounded-3xl border p-6 sm:p-8 space-y-5 scroll-mt-20 ${cardSurface}`}
        >
          <StudentGuideContent
            darkMode={darkMode}
            primaryExamSlug={
              personalOverview?.welcome.targetExamSlug ||
              matchedTargetExamObj?.slug ||
              null
            }
            compact
            onRestartTour={() => {
              clearTourStatusForRestart(tourUserKey);
              setShowTourOffer(false);
              setTourOpen(true);
            }}
          />
        </section>
      </main>

      <WebsiteTourOverlay
        open={tourOpen}
        darkMode={darkMode}
        onSkip={() => {
          saveTourStatus(tourUserKey, "dismissed");
          setShowTourOffer(false);
          setTourOpen(false);
        }}
        onComplete={() => {
          saveTourStatus(tourUserKey, "completed");
          setShowTourOffer(false);
          setTourOpen(false);
        }}
      />
    </div>
  );
}
