"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  fetchProfile,
  fetchStreakData,
  recordDailyCheckIn,
  updateProfile,
  type StreakData,
} from "../../../lib/profileApi";
import {
  fetchCurrentUser,
  getAuthToken,
  isAdminRole,
  logoutUser,
} from "../../../lib/apiClient";
import {
  fetchExamCatalog,
  type CatalogCategoryGroup,
  type CatalogExamSummary,
} from "../../../lib/examCatalogApi";
import {
  fetchStudentDashboardOverview,
  type StudentDashboardOverviewResponse,
} from "../../../lib/studentApi";

import {
  GraduationCap,
  User,
  LogOut,
  ArrowRight,
  BookOpen,
  Brain,
  Users,
  Landmark,
  Sparkles,
  Flame,
  Trophy,
  CheckCircle2,
  Calendar,
  X,
  Zap,
  ShieldCheck,
  Search,
  TrainFront,
  Shield,
  BadgeCheck,
  Compass,
  Building2,
  Target,
  Lock,
  BookmarkCheck,
  AlertTriangle,
  CalendarCheck2,
  BarChart3,
  ClipboardCheck,
  PlayCircle,
  Clock,
} from "lucide-react";

function getCategoryStyle(slug: string) {
  switch (slug) {
    case "engineering":
      return {
        icon: Brain,
        badge: "bg-blue-50 text-blue-700 border-blue-200",
        iconBg: "bg-blue-600 text-white",
      };
    case "ssc":
      return {
        icon: Users,
        badge: "bg-emerald-50 text-emerald-700 border-emerald-200",
        iconBg: "bg-emerald-600 text-white",
      };
    case "railway":
      return {
        icon: TrainFront,
        badge: "bg-cyan-50 text-cyan-700 border-cyan-200",
        iconBg: "bg-cyan-600 text-white",
      };
    case "banking":
      return {
        icon: Landmark,
        badge: "bg-amber-50 text-amber-700 border-amber-200",
        iconBg: "bg-amber-600 text-white",
      };
    case "defence":
      return {
        icon: Shield,
        badge: "bg-indigo-50 text-indigo-700 border-indigo-200",
        iconBg: "bg-indigo-600 text-white",
      };
    case "police":
      return {
        icon: BadgeCheck,
        badge: "bg-rose-50 text-rose-700 border-rose-200",
        iconBg: "bg-rose-600 text-white",
      };
    case "teaching":
      return {
        icon: GraduationCap,
        badge: "bg-violet-50 text-violet-700 border-violet-200",
        iconBg: "bg-violet-600 text-white",
      };
    case "entrance":
      return {
        icon: Compass,
        badge: "bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200",
        iconBg: "bg-fuchsia-600 text-white",
      };
    default:
      return {
        icon: Building2,
        badge: "bg-teal-50 text-teal-700 border-teal-200",
        iconBg: "bg-teal-600 text-white",
      };
  }
}

export default function GeneralDashboard() {
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [displayName, setDisplayName] = useState("Student");
  const [targetExam, setTargetExam] = useState("JEE Mains");
  const [targetExamDate, setTargetExamDate] = useState<string>("");
  const [daysRemaining, setDaysRemaining] = useState<number | null>(null);
  const [savingGoal, setSavingGoal] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [darkMode, setDarkMode] = useState(false);
  const [showStreakModal, setShowStreakModal] = useState(false);
  const [checkingIn, setCheckingIn] = useState(false);

  const [personalOverview, setPersonalOverview] =
    useState<StudentDashboardOverviewResponse | null>(null);

  // Multi-Exam Hub State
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
      if (ov.welcome.targetExam) setTargetExam(ov.welcome.targetExam);
      setTargetExamDate(ov.welcome.targetExamDate || "");
      setDaysRemaining(ov.welcome.daysRemaining);
    } catch {
      // ignore fallback silently if endpoint transient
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
    ])
      .then(([prof, streak, me, catalog, studentOv]) => {
        if (prof?.fullName) setDisplayName(prof.fullName);
        if (prof?.targetExam) setTargetExam(prof.targetExam);
        if (prof?.targetExamDate !== undefined) {
          setTargetExamDate(prof.targetExamDate || "");
        }
        if (prof?.daysRemaining !== undefined) {
          setDaysRemaining(prof.daysRemaining ?? null);
        }
        if (streak) setStreakData(streak);
        if (isAdminRole(me?.user?.role)) setIsAdmin(true);
        if (catalog) {
          setCategories(catalog.categories);
          setTotalExamsCount(catalog.totalExams);
          setAvailableExamsCount(catalog.availableExamsCount);
        }
        if (studentOv) {
          setPersonalOverview(studentOv);
          if (studentOv.welcome.fullName) setDisplayName(studentOv.welcome.fullName);
          if (studentOv.welcome.targetExam) setTargetExam(studentOv.welcome.targetExam);
          setTargetExamDate(studentOv.welcome.targetExamDate || "");
          setDaysRemaining(studentOv.welcome.daysRemaining);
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

  const handleLogout = async () => {
    await logoutUser();
    router.push("/login");
  };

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
    return allFlatExams.find(
      (ex) =>
        ex.displayName.toLowerCase() === lower ||
        ex.name.toLowerCase() === lower
    );
  }, [allFlatExams, targetExam]);

  const handleSelectTargetExam = async (examName: string) => {
    setTargetExam(examName);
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

  const handleContinueAction = () => {
    const active = personalOverview?.welcome.activeAttempt;
    if (active) {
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
      return;
    }

    if (matchedTargetExamObj) {
      router.push(
        `/pages/dashboard/exam?slug=${encodeURIComponent(matchedTargetExamObj.slug)}`
      );
      return;
    }

    if (personalOverview?.welcome.targetExamSlug) {
      router.push(
        `/pages/dashboard/exam?slug=${encodeURIComponent(
          personalOverview.welcome.targetExamSlug
        )}`
      );
    }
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

  const openExamDashboard = (exam: CatalogExamSummary) => {
    router.push(`/pages/dashboard/exam?slug=${encodeURIComponent(exam.slug)}`);
  };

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

  const getStreakMessage = (count: number) => {
    if (count <= 1) return "First day – Off to a great start!";
    if (count <= 3) return "Keep it going!";
    if (count <= 7) return "🔥 You're on fire!";
    return "⚡ Unstoppable Legend!";
  };

  const streakMessage = getStreakMessage(streakData.currentStreak);

  if (loading) {
    return (
      <div
        className={`min-h-screen flex items-center justify-center transition-colors duration-300 ${
          darkMode ? "bg-slate-950 text-white" : "bg-[#f8fafc] text-slate-900"
        }`}
      >
        <div className="flex items-center gap-3 text-gray-600">
          <div className="w-5 h-5 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
          <span>Loading your ExamHunt dashboard...</span>
        </div>
      </div>
    );
  }

  const pastSevenDays = getPastSevenDays();
  const activeAttempt = personalOverview?.welcome.activeAttempt || null;
  const ov = personalOverview?.overview;
  const counts = personalOverview?.counts;

  const daysLabel =
    daysRemaining === null
      ? "No target date set"
      : daysRemaining > 0
      ? `${daysRemaining} ${daysRemaining === 1 ? "day" : "days"} remaining`
      : daysRemaining === 0
      ? "Exam Day Today!"
      : `Target date passed (${Math.abs(daysRemaining)}d ago)`;

  return (
    <div
      className={`min-h-screen flex flex-col transition-colors duration-200 ${
        darkMode ? "bg-slate-950 text-slate-100" : "bg-[#f8fafc] text-slate-900"
      }`}
    >
      {/* ================= HEADER ================= */}
      <header
        className={`sticky top-0 z-40 w-full backdrop-blur-md border-b transition-colors duration-300 ${
          darkMode
            ? "bg-slate-900/95 border-slate-800 shadow-sm"
            : "bg-white/95 border-gray-100 shadow-xs"
        }`}
      >
        <div className="w-full px-4 md:px-8 lg:px-10 py-3 sm:py-0 sm:h-18 md:h-20 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-4">
          <div className="flex items-center gap-3 md:gap-4 min-w-0">
            <div className="shrink-0 w-9 h-9 sm:w-10 sm:h-10 md:w-11 md:h-11 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-md shadow-blue-500/20">
              <GraduationCap size={22} strokeWidth={2.2} />
            </div>

            <div className="min-w-0 flex-1">
              <h1
                className={`text-base sm:text-lg md:text-2xl font-extrabold tracking-tight truncate ${
                  darkMode ? "text-white" : "text-slate-900"
                }`}
              >
                Welcome back, {displayName}
              </h1>

              <p
                className={`hidden sm:block text-xs md:text-sm truncate ${
                  darkMode ? "text-slate-400" : "text-gray-500"
                }`}
              >
                Target: <strong className="text-indigo-600">{targetExam}</strong> •{" "}
                {daysLabel}
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-2 md:gap-3 shrink-0">
            {/* STREAK */}
            <button
              onClick={() => setShowStreakModal(true)}
              className={`group flex items-center gap-2.5 h-10 md:h-11 px-3 md:px-4 rounded-full border transition-all duration-200 cursor-pointer ${
                darkMode
                  ? "bg-orange-950/40 border-orange-800/60 hover:bg-orange-900/50 text-orange-300"
                  : "bg-gradient-to-r from-orange-50 to-amber-50 border-orange-200/80 hover:border-orange-300 hover:shadow-md text-orange-700"
              }`}
            >
              <div className="flex items-center gap-1.5">
                <Flame
                  size={19}
                  className="text-orange-500 fill-orange-500 group-hover:scale-110 transition-transform duration-200"
                />
                <span className="font-extrabold text-sm md:text-base text-orange-600 dark:text-orange-400">
                  {streakData.currentStreak}{" "}
                  <span className="text-xs font-bold">
                    {streakData.currentStreak === 1 ? "Day" : "Days"}
                  </span>
                </span>
              </div>

              <span className="hidden lg:inline-block w-px h-4 bg-orange-200 dark:bg-orange-800/70" />
              <span className="hidden lg:inline text-xs font-semibold opacity-90">
                {streakMessage}
              </span>
            </button>

            {/* THEME BUTTON */}
            <button
              onClick={() => setDarkMode((prev) => !prev)}
              title={darkMode ? "Switch to light mode" : "Switch to dark mode"}
              className={`h-10 w-10 flex items-center justify-center rounded-full border transition-all duration-200 ${
                darkMode
                  ? "bg-slate-800 border-slate-700 text-yellow-300 hover:bg-slate-700"
                  : "bg-gray-50 border-gray-200 text-slate-600 hover:bg-gray-100"
              }`}
            >
              {darkMode ? "☀️" : "🌙"}
            </button>

            {/* ADMIN PANEL (ADMIN ONLY) */}
            {isAdmin && (
              <button
                onClick={() => router.push("/admin")}
                className="h-10 px-4 flex items-center gap-2 bg-indigo-600 text-white rounded-full font-semibold text-sm shadow-sm hover:bg-indigo-700 hover:shadow-md transition-all duration-200 cursor-pointer"
              >
                <ShieldCheck size={16} />
                <span className="hidden sm:inline">Admin Panel</span>
              </button>
            )}

            {/* PROFILE */}
            <button
              onClick={() => router.push("/profile")}
              className="h-10 px-4 md:px-5 flex items-center gap-2 bg-blue-600 text-white rounded-full font-semibold text-sm shadow-sm hover:bg-blue-700 hover:shadow-md transition-all duration-200 cursor-pointer"
            >
              <User size={17} />
              <span className="hidden sm:inline">Profile</span>
            </button>

            {/* LOGOUT */}
            <button
              onClick={handleLogout}
              title="Sign out"
              className={`h-10 px-3 flex items-center gap-1.5 rounded-full border text-sm font-semibold transition-all duration-200 cursor-pointer ${
                darkMode
                  ? "bg-slate-800 border-slate-700 text-slate-300 hover:bg-red-950/60 hover:text-red-400 hover:border-red-800"
                  : "bg-gray-50 border-gray-200 text-slate-600 hover:bg-red-50 hover:text-red-600 hover:border-red-200"
              }`}
            >
              <LogOut size={16} />
              <span className="hidden md:inline">Logout</span>
            </button>
          </div>
        </div>
      </header>

      {/* ================= STREAK MODAL ================= */}
      {showStreakModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div
            className={`relative w-full max-w-md rounded-3xl p-6 shadow-2xl border transition-all ${
              darkMode
                ? "bg-slate-900 text-white border-slate-800"
                : "bg-white text-slate-900 border-orange-100"
            }`}
          >
            <div className="flex items-center justify-between border-b pb-4 border-gray-100 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-orange-500 to-amber-500 flex items-center justify-center text-white shadow-lg shadow-orange-500/30">
                  <Flame size={26} className="animate-pulse" />
                </div>
                <div>
                  <h2 className="text-xl font-extrabold tracking-tight">
                    Study Streak Breakdown
                  </h2>
                  <p className="text-xs text-gray-500 dark:text-slate-400">
                    Keep learning every day!
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowStreakModal(false)}
                className="p-2 text-gray-400 hover:text-gray-600 dark:hover:text-slate-200 rounded-full hover:bg-gray-100 dark:hover:bg-slate-800 transition"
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
                <p className="text-3xl font-extrabold text-orange-600 dark:text-orange-400">
                  {streakData.currentStreak}
                </p>
                <span className="text-xs text-orange-500/80 font-medium mt-0.5">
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
                <p className="text-3xl font-extrabold text-amber-600 dark:text-amber-400">
                  {streakData.longestStreak}
                </p>
                <span className="text-xs text-amber-500/80 font-medium mt-0.5">
                  Longest Streak
                </span>
              </div>
            </div>

            <div
              className={`mb-5 p-4 rounded-2xl border ${
                darkMode
                  ? "bg-slate-800/60 border-slate-700"
                  : "bg-gray-50/80 border-gray-100"
              }`}
            >
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold uppercase text-gray-500 dark:text-slate-400 tracking-wider flex items-center gap-1.5">
                  <Calendar size={14} /> Last 7 Days
                </span>
                <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                  <CheckCircle2 size={13} /> Checked In Today
                </span>
              </div>

              <div className="grid grid-cols-7 gap-1.5 text-center">
                {pastSevenDays.map((d, idx) => (
                  <div key={idx} className="flex flex-col items-center gap-1.5">
                    <span
                      className={`text-[11px] font-bold ${
                        d.isToday
                          ? "text-orange-500"
                          : "text-gray-400 dark:text-slate-500"
                      }`}
                    >
                      {d.dayName}
                    </span>
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center transition-all ${
                        d.isActive
                          ? "bg-gradient-to-br from-orange-500 to-amber-500 text-white shadow-md shadow-orange-500/20"
                          : darkMode
                          ? "bg-slate-700 text-slate-500"
                          : "bg-gray-200/70 text-gray-400"
                      } ${
                        d.isToday
                          ? "ring-2 ring-orange-500 ring-offset-1 dark:ring-offset-slate-900"
                          : ""
                      }`}
                    >
                      {d.isActive ? (
                        <CheckCircle2 size={18} />
                      ) : (
                        <span className="text-xs font-medium">•</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <button
              onClick={handleManualCheckIn}
              disabled={checkingIn}
              className="w-full py-3.5 px-4 rounded-2xl bg-gradient-to-r from-orange-500 to-amber-500 text-white font-bold shadow-lg shadow-orange-500/25 hover:shadow-xl hover:from-orange-600 hover:to-amber-600 transition-all flex items-center justify-center gap-2"
            >
              <Sparkles size={18} />
              <span>
                {checkingIn ? "Recording Check-In..." : "Check-In Completed ✨"}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* ================= MAIN ================= */}
      <main className="flex-grow mx-auto w-full max-w-7xl px-4 md:px-8 lg:px-10 py-6 md:py-8 space-y-8">
        {/* 1. PERSONALIZED WELCOME BACK & CONTINUE CARD */}
        <section
          className={`rounded-3xl border p-6 sm:p-8 shadow-xs transition ${
            darkMode
              ? "bg-slate-900 border-slate-800"
              : "bg-gradient-to-br from-white via-white to-indigo-50/50 border-indigo-100"
          }`}
        >
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-2.5">
              <div className="inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700">
                <Target className="h-3.5 w-3.5" />
                <span>Personalized Study Plan</span>
              </div>

              <h2 className="text-2xl sm:text-3xl font-black tracking-tight">
                Welcome back, {displayName}
              </h2>

              <p
                className={`text-sm max-w-2xl ${
                  darkMode ? "text-slate-400" : "text-slate-600"
                }`}
              >
                Focused on <strong>{targetExam}</strong>
                {targetExamDate ? (
                  <>
                    {" "}
                    • Exam Date: <strong>{targetExamDate}</strong>{" "}
                    <span className="ml-1 inline-flex items-center rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-xs font-bold text-amber-800">
                      <Clock className="h-3 w-3 mr-1" />
                      {daysLabel}
                    </span>
                  </>
                ) : (
                  <span className="ml-1 text-slate-500">
                    • Set your target exam date to start your countdown.
                  </span>
                )}
              </p>

              {/* Target Exam + Target Date Pickers */}
              <div className="flex flex-wrap items-end gap-3 pt-2">
                <div>
                  <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Target Exam
                  </label>
                  <select
                    value={targetExam}
                    onChange={(e) => handleSelectTargetExam(e.target.value)}
                    disabled={savingGoal}
                    aria-label="Select Target Exam"
                    className={`rounded-xl border px-3 py-2 text-xs sm:text-sm font-semibold outline-none focus:border-indigo-500 ${
                      darkMode
                        ? "bg-slate-800 border-slate-700 text-white"
                        : "bg-white border-slate-200 text-slate-800"
                    }`}
                  >
                    {allFlatExams.length === 0 ? (
                      <option value={targetExam}>{targetExam}</option>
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
                  <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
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
                          ? "bg-slate-800 border-slate-700 text-white"
                          : "bg-white border-slate-200 text-slate-800"
                      }`}
                    />
                    {targetExamDate && (
                      <button
                        type="button"
                        onClick={() => handleTargetDateChange("")}
                        title="Clear target date"
                        className="rounded-lg border border-slate-200 px-2 py-2 text-xs font-bold text-slate-500 hover:bg-slate-100"
                      >
                        ×
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* SMART CONTINUE CTA */}
            <div className="shrink-0 flex flex-col items-stretch sm:items-end gap-2">
              <button
                onClick={handleContinueAction}
                className="inline-flex items-center justify-center gap-2.5 rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 px-6 py-3.5 text-sm font-extrabold text-white shadow-lg shadow-blue-600/20 hover:from-blue-700 hover:to-indigo-700 transition cursor-pointer"
              >
                <PlayCircle className="h-5 w-5" />
                <span>
                  {activeAttempt
                    ? `Resume Active Test (${activeAttempt.shiftName})`
                    : `Continue ${targetExam}`}
                </span>
                <ArrowRight className="h-4 w-4" />
              </button>
              {activeAttempt && (
                <p className="text-[11px] font-bold text-amber-600 text-center sm:text-right">
                  Active test in progress ({Math.ceil(activeAttempt.remainingSeconds / 60)} min left)
                </p>
              )}
            </div>
          </div>

          {/* Dedicated PYQ Portals */}
          <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-slate-100 dark:border-slate-800 pt-4 text-xs">
            <span className="font-bold text-slate-400 mr-1">
              Quick PYQ Workspaces:
            </span>
            <button
              onClick={() => router.push("/pages/dashboard/jee-mains?type=mains")}
              className="rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 font-bold text-blue-700 hover:bg-blue-100 cursor-pointer"
            >
              JEE Mains Year-wise
            </button>
            <button
              onClick={() => router.push("/pages/dashboard/jee-mains?type=advanced")}
              className="rounded-xl border border-purple-200 bg-purple-50 px-3 py-1.5 font-bold text-purple-700 hover:bg-purple-100 cursor-pointer"
            >
              JEE Advanced Archive
            </button>
            <button
              onClick={() => router.push("/pages/dashboard/ssc-cgl")}
              className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 font-bold text-emerald-700 hover:bg-emerald-100 cursor-pointer"
            >
              SSC CGL Portal
            </button>
            <button
              onClick={() => router.push("/pages/dashboard/analysis")}
              className="rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 font-bold text-indigo-700 hover:bg-indigo-100 cursor-pointer inline-flex items-center gap-1"
            >
              <BarChart3 className="h-3.5 w-3.5" />
              <span>Performance Analysis</span>
            </button>
          </div>
        </section>

        {/* 2. PREPARATION OVERVIEW */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg sm:text-xl font-black tracking-tight">
              Preparation Overview
            </h2>
            <button
              onClick={() => router.push("/pages/dashboard/analysis")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-bold text-indigo-700 hover:bg-indigo-100 transition cursor-pointer"
            >
              <BarChart3 className="h-4 w-4" />
              <span>Detailed Performance Analysis</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {/* Total Tests Attempted */}
            <div
              className={`rounded-2xl border p-5 shadow-xs ${
                darkMode
                  ? "bg-slate-900 border-slate-800"
                  : "bg-white border-slate-200"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase text-slate-500">
                  Tests Attempted
                </span>
                <div className="rounded-xl bg-blue-50 p-2 text-blue-600">
                  <ClipboardCheck className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-3 text-3xl font-black">
                {ov?.totalTestsAttempted ?? 0}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Submitted examinations in PostgreSQL
              </p>
            </div>

            {/* Recent Score & Accuracy */}
            <div
              className={`rounded-2xl border p-5 shadow-xs ${
                darkMode
                  ? "bg-slate-900 border-slate-800"
                  : "bg-white border-slate-200"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase text-slate-500">
                  Recent Score &amp; Accuracy
                </span>
                <div className="rounded-xl bg-emerald-50 p-2 text-emerald-600">
                  <BarChart3 className="h-4 w-4" />
                </div>
              </div>
              {ov?.recentAttempt ? (
                <>
                  <p className="mt-3 text-2xl font-black">
                    {ov.recentAttempt.score}{" "}
                    <span className="text-sm font-semibold text-slate-400">
                      / {ov.recentAttempt.maxMarks}
                    </span>
                  </p>
                  <p className="mt-1 text-xs text-slate-500 truncate">
                    {ov.recentAttempt.shiftName} •{" "}
                    <strong className="text-emerald-600">
                      {ov.recentAttempt.accuracyPercentage}% acc
                    </strong>{" "}
                    (Avg: {ov.overallAccuracy}%)
                  </p>
                </>
              ) : (
                <>
                  <p className="mt-3 text-lg font-bold text-slate-400">
                    No tests yet
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Take your first test to track real accuracy.
                  </p>
                </>
              )}
            </div>

            {/* Preparation Streak */}
            <div
              onClick={() => setShowStreakModal(true)}
              className={`rounded-2xl border p-5 shadow-xs cursor-pointer transition hover:border-orange-300 ${
                darkMode
                  ? "bg-slate-900 border-slate-800"
                  : "bg-white border-slate-200"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase text-slate-500">
                  Preparation Streak
                </span>
                <div className="rounded-xl bg-orange-50 p-2 text-orange-600">
                  <Flame className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-3 text-3xl font-black text-orange-600">
                {ov?.currentStreak ?? streakData.currentStreak}{" "}
                <span className="text-sm font-bold">
                  {(ov?.currentStreak ?? streakData.currentStreak) === 1 ? "Day" : "Days"}
                </span>
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Best record: {ov?.longestStreak ?? streakData.longestStreak} days
              </p>
            </div>

            {/* Target Exam Progress */}
            <div
              className={`rounded-2xl border p-5 shadow-xs ${
                darkMode
                  ? "bg-slate-900 border-slate-800"
                  : "bg-white border-slate-200"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase text-slate-500">
                  {targetExam} Progress
                </span>
                <div className="rounded-xl bg-indigo-50 p-2 text-indigo-600">
                  <Target className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-3 text-2xl font-black">
                {ov?.targetExamProgress.completionPercentage ?? 0}%
              </p>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                <div
                  className="h-full rounded-full bg-indigo-600 transition-all"
                  style={{
                    width: `${ov?.targetExamProgress.completionPercentage ?? 0}%`,
                  }}
                />
              </div>
              <p className="mt-1.5 text-xs text-slate-500">
                {ov?.targetExamProgress.attemptedPapersCount ?? 0} of{" "}
                {ov?.targetExamProgress.totalPublishedPapers ?? 0} live papers completed
              </p>
            </div>
          </div>
        </section>

        {/* 3. PERSONAL STUDY WORKSPACE (SAVED, WEAK QUESTIONS, REVISION DUE TODAY) */}
        <section className="grid gap-4 md:grid-cols-3">
          {/* Saved Questions */}
          <div
            onClick={() => router.push("/pages/dashboard/saved")}
            className={`group rounded-2xl border p-5 shadow-xs cursor-pointer transition hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md ${
              darkMode ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200"
            }`}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="rounded-xl bg-indigo-50 p-2.5 text-indigo-600">
                  <BookmarkCheck className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-black">Saved Questions</h3>
                  <p className="text-xs text-slate-500">
                    {counts?.savedQuestionsCount ?? 0} bookmarked question
                    {(counts?.savedQuestionsCount ?? 0) === 1 ? "" : "s"}
                  </p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-indigo-600 group-hover:translate-x-0.5 transition" />
            </div>
          </div>

          {/* Weak Questions */}
          <div
            onClick={() => router.push("/pages/dashboard/weak-questions")}
            className={`group rounded-2xl border p-5 shadow-xs cursor-pointer transition hover:-translate-y-0.5 hover:border-rose-300 hover:shadow-md ${
              darkMode ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200"
            }`}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="rounded-xl bg-rose-50 p-2.5 text-rose-600">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-black">Weak Questions</h3>
                  <p className="text-xs text-slate-500">
                    {counts?.weakQuestionsCount ?? 0} missed in submitted tests
                  </p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-rose-600 group-hover:translate-x-0.5 transition" />
            </div>
          </div>

          {/* Daily Revision Due Today */}
          <div
            onClick={() => router.push("/pages/dashboard/revision")}
            className={`group rounded-2xl border p-5 shadow-xs cursor-pointer transition hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-md ${
              darkMode ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200"
            }`}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="rounded-xl bg-emerald-50 p-2.5 text-emerald-600">
                  <CalendarCheck2 className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-black">Revision — Due Today</h3>
                  <p className="text-xs text-slate-500">
                    <strong className="text-emerald-600">
                      {counts?.dueRevisionCount ?? 0} due today
                    </strong>{" "}
                    • {counts?.reviewedTodayCount ?? 0} reviewed today
                  </p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-emerald-600 group-hover:translate-x-0.5 transition" />
            </div>
          </div>
        </section>

        {/* 4. SEARCH & CATEGORY FILTERS (MULTI-EXAM CATALOGUE) */}
        <section className="space-y-5">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <h2 className="text-2xl md:text-3xl font-black tracking-tight">
                Exam Categories &amp; Catalogue
              </h2>
              <p
                className={`mt-1 text-xs md:text-sm ${
                  darkMode ? "text-slate-400" : "text-slate-500"
                }`}
              >
                {availableExamsCount} exam{availableExamsCount === 1 ? "" : "s"} with live published papers •{" "}
                {totalExamsCount} total active exams
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="relative">
                <Search className="absolute left-3.5 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search exams (e.g. RRB NTPC, NDA, IBPS PO)..."
                  className={`w-68 sm:w-76 rounded-xl border py-2 pl-10 pr-3 text-sm outline-none focus:border-indigo-500 ${
                    darkMode
                      ? "bg-slate-900 border-slate-700 text-white"
                      : "bg-white border-slate-200 text-slate-900"
                  }`}
                />
              </div>

              <button
                onClick={() => setOnlyAvailable((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
                  onlyAvailable
                    ? "border-emerald-500 bg-emerald-600 text-white"
                    : darkMode
                    ? "border-slate-700 bg-slate-900 text-slate-300"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Live Content Only</span>
              </button>
            </div>
          </div>

          {/* CATEGORY FILTER PILLS */}
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => setSelectedCategory("all")}
              className={`rounded-xl px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
                selectedCategory === "all"
                  ? "bg-slate-900 text-white"
                  : darkMode
                  ? "bg-slate-900 text-slate-300 border border-slate-800 hover:bg-slate-800"
                  : "bg-white text-slate-700 border border-slate-200 hover:bg-slate-50"
              }`}
            >
              All Categories ({totalExamsCount})
            </button>

            {categories.map((cat) => (
              <button
                key={cat.id}
                onClick={() => setSelectedCategory(cat.slug)}
                className={`rounded-xl px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
                  selectedCategory === cat.slug
                    ? "bg-indigo-600 text-white"
                    : darkMode
                    ? "bg-slate-900 text-slate-300 border border-slate-800 hover:bg-slate-800"
                    : "bg-white text-slate-700 border border-slate-200 hover:bg-slate-50"
                }`}
              >
                {cat.name} ({cat.examCount})
              </button>
            ))}
          </div>

          {/* CATEGORY CARDS GRID */}
          {filteredCategories.length === 0 ? (
            <div
              className={`rounded-3xl border border-dashed p-12 text-center ${
                darkMode
                  ? "bg-slate-900 border-slate-700 text-slate-400"
                  : "bg-white border-slate-300 text-slate-500"
              }`}
            >
              <p className="text-base font-bold">No matching exams found.</p>
              <p className="mt-1 text-xs">
                Try clearing your search query or disabling the &quot;Live Content Only&quot; filter.
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              {filteredCategories.map((cat) => {
                const style = getCategoryStyle(cat.slug);
                const CatIcon = style.icon;
                return (
                  <section
                    key={cat.id}
                    className={`rounded-3xl border p-5 sm:p-6 shadow-xs ${
                      darkMode
                        ? "bg-slate-900 border-slate-800"
                        : "bg-white border-slate-200"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4 mb-5">
                      <div className="flex items-center gap-3.5">
                        <div
                          className={`flex h-11 w-11 items-center justify-center rounded-2xl shadow-xs ${style.iconBg}`}
                        >
                          <CatIcon className="h-5 w-5" />
                        </div>
                        <div>
                          <h3 className="text-lg font-black">{cat.name}</h3>
                          <p
                            className={`text-xs ${
                              darkMode ? "text-slate-400" : "text-slate-500"
                            }`}
                          >
                            {cat.description}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 text-xs font-bold">
                        <span
                          className={`rounded-full border px-3 py-1 ${style.badge}`}
                        >
                          {cat.exams.length} Exam{cat.exams.length === 1 ? "" : "s"}
                        </span>
                        {cat.availableExamsCount > 0 && (
                          <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-emerald-700">
                            {cat.availableExamsCount} Live
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                      {cat.exams.map((exam) => {
                        const isExamTarget =
                          targetExam.toLowerCase() ===
                            exam.displayName.toLowerCase() ||
                          targetExam.toLowerCase() === exam.name.toLowerCase();

                        return (
                          <div
                            key={exam.id}
                            onClick={() => openExamDashboard(exam)}
                            className={`group flex flex-col justify-between rounded-2xl border p-4 cursor-pointer transition-all hover:-translate-y-0.5 hover:shadow-md ${
                              darkMode
                                ? "bg-slate-800/50 border-slate-700 hover:border-indigo-500"
                                : "bg-slate-50/70 border-slate-200 hover:border-indigo-300 hover:bg-white"
                            }`}
                          >
                            <div>
                              <div className="flex items-start justify-between gap-2">
                                <h4 className="text-base font-extrabold group-hover:text-indigo-600 transition">
                                  {exam.displayName}
                                </h4>
                                {exam.isAvailable ? (
                                  <span className="shrink-0 inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                                    <CheckCircle2 className="h-3 w-3" />
                                    {exam.publishedPapersCount}{" "}
                                    {exam.publishedPapersCount === 1 ? "Paper" : "Papers"}
                                  </span>
                                ) : (
                                  <span className="shrink-0 inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-slate-500">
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

                              <div className="mt-3 flex flex-wrap gap-2 text-[11px] font-semibold text-slate-500">
                                <span className="rounded-lg bg-white/80 dark:bg-slate-900 px-2 py-0.5 border border-slate-200 dark:border-slate-700">
                                  {exam.defaultDurationMinutes} min
                                </span>
                                <span className="rounded-lg bg-white/80 dark:bg-slate-900 px-2 py-0.5 border border-slate-200 dark:border-slate-700">
                                  +{exam.defaultPositiveMarks} / {exam.defaultNegativeMarks}
                                </span>
                                <span className="rounded-lg bg-white/80 dark:bg-slate-900 px-2 py-0.5 border border-slate-200 dark:border-slate-700">
                                  {exam.subjectCount} Subjects
                                </span>
                              </div>
                            </div>

                            <div className="mt-4 flex items-center justify-between gap-2 pt-3 border-t border-slate-200/70 dark:border-slate-700/70">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleSelectTargetExam(exam.displayName);
                                }}
                                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                                  isExamTarget
                                    ? "bg-emerald-100 text-emerald-700"
                                    : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:border-indigo-300"
                                }`}
                              >
                                {isExamTarget ? "Target ✓" : "Set Target"}
                              </button>

                              <span className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600 group-hover:translate-x-0.5 transition">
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

        {/* ================= BOTTOM MESSAGE ================= */}
        <div
          className={`rounded-2xl border px-6 py-5 flex items-center gap-4 ${
            darkMode
              ? "bg-slate-900 border-slate-800"
              : "bg-white border-gray-200"
          }`}
        >
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
            <BookOpen size={20} />
          </div>
          <div>
            <p className="text-sm font-semibold">
              Practice smarter across every competitive exam on ExamHunt
            </p>
            <p
              className={`text-xs ${
                darkMode ? "text-slate-400" : "text-gray-500"
              }`}
            >
              Metrics, bookmarks, weak questions, and daily revisions reflect only your real activity in PostgreSQL.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
