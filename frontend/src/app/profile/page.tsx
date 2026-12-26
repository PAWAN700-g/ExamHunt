"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  fetchProfile,
  updateProfile,
  fetchTestPerformance,
  EXAM_OPTIONS,
  PREPARATION_LEVEL_OPTIONS,
  DAILY_STUDY_OPTIONS,
  PREFERRED_LANGUAGE_OPTIONS,
  formatPreparationLevelLabel,
  formatStudyDurationLabel,
  type PreferredLanguage,
  type PreparationLevel,
  type UserProfile,
  type PerformanceSummary,
  type TestAttemptItem,
} from "../../lib/profileApi";
import { fetchExamCatalog, type CatalogCategoryGroup } from "../../lib/examCatalogApi";
import { useStudentTheme } from "../../lib/studentTheme";
import { ThemeToggleButton } from "../components/onboarding/ThemeToggleButton";
import { getAuthToken, getSafeImageSrc, logoutUser } from "../../lib/apiClient";
import {
  clearTourStatusForRestart,
  resolveTourUserKey,
} from "../../lib/studentTour";
import { PaginationControls } from "../components/PaginationControls";

export default function ProfilePage() {
  const router = useRouter();
  const { darkMode, toggleTheme } = useStudentTheme("light");

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [catalogCategories, setCatalogCategories] = useState<CatalogCategoryGroup[]>([]);
  const [performance, setPerformance] = useState<PerformanceSummary | null>(null);
  const [attemptsPage, setAttemptsPage] = useState(1);
  const [perfLoading, setPerfLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [isEditing, setIsEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [selectedFilterExam, setSelectedFilterExam] = useState<string>("All");
  const [hoveredAttempt, setHoveredAttempt] = useState<TestAttemptItem | null>(null);

  const [form, setForm] = useState<{
    fullName: string;
    age: string;
    school: string;
    targetExam: string;
    targetExamSlugs: string[];
    targetExamDate: string;
    preparationLevel: PreparationLevel | "";
    dailyStudyMinutes: string;
    preferredLanguage: PreferredLanguage;
  }>({
    fullName: "",
    age: "",
    school: "",
    targetExam: "",
    targetExamSlugs: [],
    targetExamDate: "",
    preparationLevel: "",
    dailyStudyMinutes: "",
    preferredLanguage: "English",
  });

  const normalizeExamName = (name: string = "") => {
  const value = name
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .trim();

  // Keep JEE Main and JEE Advanced completely separate
  if (value === "jee" || value === "jeemain" || value === "jeemains") {
    return "jee-main";
  }

  if (value === "jeeadvanced") {
    return "jee-advanced";
  }

  if (value === "neet") {
    return "neet";
  }

  if (value === "ssc") {
    return "ssc";
  }

  if (value === "upsc") {
    return "upsc";
  }

  if (value === "gate") {
    return "gate";
  }

  return value;
};

  useEffect(() => {
    const token = getAuthToken();

    if (!token) {
      router.push("/login");
      return;
    }

    Promise.all([
      fetchProfile(),
      fetchTestPerformance({ page: 1, limit: 20, sort: "desc" }),
      fetchExamCatalog().catch(() => null),
    ])
      .then(([profData, perfData, catalogData]) => {
        setProfile(profData);
        setPerformance(perfData);
        if (catalogData?.categories) {
          setCatalogCategories(catalogData.categories);
        }

        setForm({
          fullName: profData.fullName,
          age: profData.age != null ? String(profData.age) : "",
          school: profData.school || "",
          targetExam: profData.targetExam || "",
          targetExamSlugs: Array.isArray(profData.targetExamSlugs)
            ? profData.targetExamSlugs
            : [],
          targetExamDate: profData.targetExamDate || "",
          preparationLevel: profData.preparationLevel || "",
          dailyStudyMinutes:
            profData.dailyStudyMinutes != null
              ? String(profData.dailyStudyMinutes)
              : "",
          preferredLanguage: profData.preferredLanguage || "English",
        });
      })
      .catch((err) => {
        if (err?.status === 401 || !getAuthToken()) {
          router.push("/login");
          return;
        }
        setError(err instanceof Error ? err.message : "Failed to load profile records.");
        setProfile({
          id: "",
          email: localStorage.getItem("userEmail") || "",
          fullName: localStorage.getItem("displayName") || "Student",
          targetExam: "JEE Mains",
          age: null,
          school: "",
          avatarUrl: null,
        });
      })
      .finally(() => setLoading(false));
  }, [router]);

  const loadPerformancePage = async (nextPage: number, examFilter: string) => {
    setPerfLoading(true);
    setError("");
    try {
      const perfData = await fetchTestPerformance({
        page: nextPage,
        limit: 20,
        sort: "desc",
        exam: examFilter,
      });
      setPerformance(perfData);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load test attempts.");
    } finally {
      setPerfLoading(false);
    }
  };

  const handleAttemptsPageChange = async (nextPage: number) => {
    setAttemptsPage(nextPage);
    await loadPerformancePage(nextPage, selectedFilterExam);
  };

  const handleExamFilterChange = async (examTab: string) => {
    setSelectedFilterExam(examTab);
    setAttemptsPage(1);
    await loadPerformancePage(1, examTab);
  };

  const handleLogout = async () => {
    await logoutUser();
    router.push("/login");
  };

  const handleSave = async () => {
    setSaving(true);
    setError("");

    try {
      const updated = await updateProfile({
        fullName: form.fullName,
        age: form.age === "" ? null : parseInt(form.age, 10),
        school: form.school,
        ...(form.targetExamSlugs.length > 0
          ? { targetExamSlugs: form.targetExamSlugs }
          : form.targetExam
          ? { targetExam: form.targetExam }
          : { targetExamSlugs: [] }),
        targetExamDate: form.targetExamDate.trim() ? form.targetExamDate.trim() : null,
        preparationLevel: form.preparationLevel || null,
        dailyStudyMinutes: form.dailyStudyMinutes
          ? parseInt(form.dailyStudyMinutes, 10)
          : null,
        preferredLanguage: form.preferredLanguage,
      });

      setProfile(updated);
      setForm({
        fullName: updated.fullName,
        age: updated.age != null ? String(updated.age) : "",
        school: updated.school || "",
        targetExam: updated.targetExam || "",
        targetExamSlugs: Array.isArray(updated.targetExamSlugs)
          ? updated.targetExamSlugs
          : [],
        targetExamDate: updated.targetExamDate || "",
        preparationLevel: updated.preparationLevel || "",
        dailyStudyMinutes:
          updated.dailyStudyMinutes != null
            ? String(updated.dailyStudyMinutes)
            : "",
        preferredLanguage: updated.preferredLanguage || "English",
      });
      setIsEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  // Dynamically generate filter tabs (includes default exams plus any attended exams like SSC, UPSC, GATE etc.)
  const dynamicFilterTabs = React.useMemo(() => {
    const baseTabs = ["All", "JEE Main", "JEE Advanced", "NEET"];
    const extraExams: string[] = [];

    const normBase = baseTabs.map((t) => t.toLowerCase().replace(/s$/, "").trim());

    const addCandidate = (rawName?: string) => {
      const name = rawName?.trim();
      if (!name) return;
      const norm = name.toLowerCase().replace(/s$/, "").trim();
      if (
        !normBase.includes(norm) &&
        !extraExams.some((e) => e.toLowerCase().replace(/s$/, "").trim() === norm)
      ) {
        extraExams.push(name);
      }
    };

    if (performance?.availableExams) {
      performance.availableExams.forEach((name) => addCandidate(name));
    }

    if (performance?.attempts) {
      performance.attempts.forEach((item) => addCandidate(item.examName));
    }

    if (performance?.highestScoresByExam) {
      Object.keys(performance.highestScoresByExam).forEach((key) => addCandidate(key));
    }

    return [...baseTabs, ...extraExams];
  }, [performance]);

  // Attempts for the current server-filtered & paginated view
  const filteredAttempts = React.useMemo(() => {
    return performance?.attempts || [];
  }, [performance]);

  // Calculate highest score & max marks in filtered view
  const highestScoreInFilter = React.useMemo(() => {
    if (performance?.overallMaxScore !== undefined) return performance.overallMaxScore;
    if (filteredAttempts.length === 0) return 0;
    return Math.max(...filteredAttempts.map((item) => item.score));
  }, [performance, filteredAttempts]);

  const maxMarksInFilter = React.useMemo(() => {
    const attemptMaxes = filteredAttempts.map((item) => item.maxMarks || 300);
    const recordMaxes = Object.values(performance?.highestScoresByExam || {}).map(
      (r) => r.maxMarks || 0
    );
    const allMaxes = [...attemptMaxes, ...recordMaxes].filter((n) => n > 0);
    return allMaxes.length > 0 ? Math.max(...allMaxes) : 300;
  }, [performance, filteredAttempts]);

  // Summary Metrics from server-filtered performance payload
  const cardMaxScore = performance?.overallMaxScore || highestScoreInFilter;
  const cardMaxMarks = maxMarksInFilter;
  const cardTotalTests = performance?.totalTestsTaken ?? filteredAttempts.length;
  const cardAverageAccuracy = performance?.averagePercentage ?? 0;

  // Helper to find peak score for any target/selected exam name
  const getExamPeakScore = (examName: string) => {
    if (!performance?.attempts || performance.attempts.length === 0) {
      if (performance?.highestScoresByExam?.[examName]) {
        return performance.highestScoresByExam[examName].score || 0;
      }
      return 0;
    }

    const normTarget = examName.toLowerCase().replace(/s$/, "").trim();
    const matching = performance.attempts.filter((item) => {
      const normExam = (item.examName || "").toLowerCase().replace(/s$/, "").trim();
      return normExam.includes(normTarget) || normTarget.includes(normExam);
    });

    if (matching.length > 0) {
      return Math.max(...matching.map((item) => item.score));
    }

    if (performance?.highestScoresByExam) {
      for (const [key, val] of Object.entries(performance.highestScoresByExam)) {
        const normKey = key.toLowerCase().replace(/s$/, "").trim();
        if (normKey.includes(normTarget) || normTarget.includes(normKey)) {
          return val.score || 0;
        }
      }
    }

    return 0;
  };

  if (loading) {
    return (
      <div
        className={`flex min-h-screen items-center justify-center transition-colors ${
          darkMode ? "bg-[#090d1f] text-slate-100" : "bg-[#f5f8fc] text-slate-900"
        }`}
      >
        <div
          className={`rounded-2xl border px-8 py-6 shadow-sm ${
            darkMode
              ? "border-indigo-500/25 bg-[#111833]"
              : "border-slate-200 bg-white"
          }`}
        >
          <div className="flex items-center gap-3">
            <div className="h-5 w-5 animate-spin rounded-full border-2 border-indigo-500 border-t-transparent" />
            <p className={`text-sm font-medium ${darkMode ? "text-slate-300" : "text-slate-500"}`}>
              Loading profile &amp; performance data...
            </p>
          </div>
        </div>
      </div>
    );
  }

  const labelClass = `mb-2 block text-sm font-semibold ${
    darkMode ? "text-slate-200" : "text-slate-700"
  }`;
  const fieldClass = darkMode
    ? "w-full rounded-2xl border border-slate-700 bg-[#0d142c] py-3.5 px-4 text-sm text-slate-100 outline-none transition placeholder:text-slate-500 focus:border-violet-400 focus:ring-4 focus:ring-indigo-500/20"
    : "w-full rounded-2xl border border-slate-200 bg-slate-50 py-3.5 px-4 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-50";
  const fieldWithIconClass = darkMode
    ? "w-full rounded-2xl border border-slate-700 bg-[#0d142c] py-3.5 pl-11 pr-4 text-sm text-slate-100 outline-none transition placeholder:text-slate-500 focus:border-violet-400 focus:ring-4 focus:ring-indigo-500/20"
    : "w-full rounded-2xl border border-slate-200 bg-slate-50 py-3.5 pl-11 pr-4 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-50";

  return (
    <div
      className={`min-h-screen px-4 py-6 sm:px-6 lg:px-8 transition-colors duration-200 ${
        darkMode ? "bg-[#090d1f] text-slate-100" : "bg-[#f5f8fc] text-slate-900"
      }`}
    >
      <div className="mx-auto grid max-w-[1450px] gap-6 xl:grid-cols-[290px_minmax(0,1fr)]">

        {/* =========================================================
            LEFT SIDEBAR
        ========================================================= */}
        <aside
          className={`relative overflow-hidden rounded-[28px] border shadow-[0_10px_40px_rgba(15,23,42,0.06)] ${
            darkMode
              ? "border-indigo-500/25 bg-[#111833] text-slate-100"
              : "border-slate-200/80 bg-white text-slate-900"
          }`}
        >
          <div className="flex justify-end px-5 pt-4">
            <ThemeToggleButton darkMode={darkMode} onToggle={toggleTheme} />
          </div>

          {/* Top profile */}
          <div className="px-6 pb-6 pt-3 text-center">

            {/* Avatar */}
            <div className="relative mx-auto h-24 w-24">
              {getSafeImageSrc(profile?.avatarUrl, false) ? (
                <img
                  src={getSafeImageSrc(profile?.avatarUrl, false)!}
                  alt="Profile avatar"
                  className="h-24 w-24 rounded-full object-cover ring-4 ring-white shadow-lg"
                />
              ) : (
                <div className="flex h-24 w-24 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 text-3xl font-bold uppercase text-white shadow-lg">
                  {(profile?.fullName || "S").charAt(0)}
                </div>
              )}

              {/* Online indicator */}
              <span className="absolute bottom-1 right-1 h-4 w-4 rounded-full border-[3px] border-white bg-emerald-500" />
            </div>

            <h1
              className={`mt-5 text-[22px] font-bold tracking-tight ${
                darkMode ? "text-white" : "text-slate-900"
              }`}
            >
              {profile?.fullName || "Student"}
            </h1>

            <p className={`mt-1 truncate text-sm ${darkMode ? "text-slate-400" : "text-slate-500"}`}>
              {profile?.email || "No email linked"}
            </p>
          </div>

          {/* Divider */}
          <div className={`mx-6 border-t ${darkMode ? "border-slate-800" : "border-slate-100"}`} />

          {/* Quick information */}
          <div className="space-y-3 px-6 py-6">

            {/* Exam */}
            <div
              className={`flex items-center gap-3 rounded-2xl border p-3.5 transition ${
                darkMode
                  ? "border-slate-800 bg-[#0d142c]"
                  : "border-slate-100 bg-slate-50/70 hover:bg-slate-50"
              }`}
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-blue-600">
                <TargetIcon />
              </div>

              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Exam Focus
                </p>
                <p
                  className={`mt-0.5 truncate text-sm font-semibold ${
                    darkMode ? "text-slate-100" : "text-slate-800"
                  }`}
                >
                  {profile?.targetExam || "Not set"}
                </p>
              </div>
            </div>

            {/* Age */}
            <div
              className={`flex items-center gap-3 rounded-2xl border p-3.5 transition ${
                darkMode
                  ? "border-slate-800 bg-[#0d142c]"
                  : "border-slate-100 bg-slate-50/70 hover:bg-slate-50"
              }`}
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-600">
                <CalendarIcon />
              </div>

              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Age
                </p>
                <p
                  className={`mt-0.5 text-sm font-semibold ${
                    darkMode ? "text-slate-100" : "text-slate-800"
                  }`}
                >
                  {profile?.age ?? "Not set"}
                </p>
              </div>
            </div>

            {/* School */}
            <div
              className={`flex items-center gap-3 rounded-2xl border p-3.5 transition ${
                darkMode
                  ? "border-slate-800 bg-[#0d142c]"
                  : "border-slate-100 bg-slate-50/70 hover:bg-slate-50"
              }`}
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-100 text-violet-600">
                <SchoolIcon />
              </div>

              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  School
                </p>
                <p
                  className={`mt-0.5 truncate text-sm font-semibold ${
                    darkMode ? "text-slate-100" : "text-slate-800"
                  }`}
                >
                  {profile?.school || "Not set"}
                </p>
              </div>
            </div>
          </div>

          {/* Buttons */}
          <div className="px-6 pb-6">
            <button
              onClick={() => setIsEditing(true)}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-blue-600 px-4 py-3.5 text-sm font-semibold text-white shadow-[0_6px_18px_rgba(37,99,235,0.25)] transition hover:bg-blue-700 hover:shadow-[0_8px_22px_rgba(37,99,235,0.3)]"
            >
              <EditIcon />
              Edit Profile
            </button>

            <button
              type="button"
              onClick={() => router.push("/onboarding?mode=edit")}
              className={`mt-3 flex w-full items-center justify-center gap-2 rounded-2xl border px-4 py-3.5 text-sm font-semibold transition cursor-pointer ${
                darkMode
                  ? "border-violet-500/40 bg-violet-500/15 text-violet-200 hover:bg-violet-500/25"
                  : "border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
              }`}
            >
              Edit Preparation Preferences
            </button>

            <button
              type="button"
              onClick={() => {
                clearTourStatusForRestart(
                  resolveTourUserKey(profile?.id, profile?.email)
                );
                router.push("/pages/dashboard?tour=start");
              }}
              className={`mt-3 flex w-full items-center justify-center gap-2 rounded-2xl border px-4 py-3.5 text-sm font-semibold transition cursor-pointer ${
                darkMode
                  ? "border-indigo-500/35 bg-[#0d142c] text-indigo-300 hover:bg-indigo-500/15"
                  : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
              }`}
            >
              Restart Website Tour
            </button>

            <button
              type="button"
              onClick={() => router.push("/pages/dashboard/guide")}
              className={`mt-3 flex w-full items-center justify-center gap-2 rounded-2xl border px-4 py-3.5 text-sm font-semibold transition cursor-pointer ${
                darkMode
                  ? "border-slate-800 bg-[#0d142c] text-slate-300 hover:border-indigo-500/40"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              Open Student Guide &amp; FAQ
            </button>

            <button
              onClick={handleLogout}
              className={`mt-3 flex w-full items-center justify-center gap-2 rounded-2xl border px-4 py-3.5 text-sm font-semibold transition cursor-pointer ${
                darkMode
                  ? "border-rose-500/30 bg-[#0d142c] text-rose-400 hover:bg-rose-500/15"
                  : "border-slate-200 bg-white text-red-500 hover:border-red-100 hover:bg-red-50"
              }`}
            >
              <LogoutIcon />
              Log Out
            </button>

            <button
              onClick={() => router.push("/pages/dashboard")}
              className={`mt-3 flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-3.5 text-sm font-semibold text-white transition cursor-pointer ${
                darkMode
                  ? "bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500"
                  : "bg-slate-900 hover:bg-slate-800"
              }`}
            >
              <ArrowLeftIcon />
              Back to Dashboard
            </button>
          </div>

          {/* Decorative bottom */}
          <div
            className={`relative h-24 overflow-hidden ${
              darkMode
                ? "bg-gradient-to-r from-[#0d142c] via-indigo-950/60 to-[#0d142c]"
                : "bg-gradient-to-r from-blue-50 via-indigo-50 to-slate-50"
            }`}
          >
            <div
              className={`absolute -bottom-12 left-[-20px] h-28 w-40 rotate-[-8deg] rounded-[50%] ${
                darkMode ? "bg-indigo-500/15" : "bg-blue-100"
              }`}
            />
            <div
              className={`absolute -bottom-14 left-24 h-32 w-48 rotate-[8deg] rounded-[50%] ${
                darkMode ? "bg-violet-500/15" : "bg-indigo-100"
              }`}
            />
            <div
              className={`absolute -bottom-16 right-[-30px] h-36 w-48 rotate-[-5deg] rounded-[50%] ${
                darkMode ? "bg-blue-500/10" : "bg-blue-200/50"
              }`}
            />
          </div>
        </aside>

        {/* =========================================================
            MAIN CONTENT
        ========================================================= */}
        <main
          className={`min-w-0 rounded-[28px] border px-6 py-7 shadow-[0_10px_40px_rgba(15,23,42,0.06)] sm:px-8 lg:px-10 lg:py-9 space-y-8 transition-colors ${
            darkMode
              ? "border-indigo-500/25 bg-[#111833] text-slate-100"
              : "border-slate-200/80 bg-white text-slate-900"
          }`}
        >

          {/* Header */}
          <div
            className={`flex flex-col gap-5 border-b pb-7 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between ${
              darkMode ? "border-indigo-500/20" : "border-slate-100"
            }`}
          >

            <div className="flex min-w-0 flex-1 items-start gap-4">

              {/* Header icon */}
              <div
                className={`hidden h-14 w-14 shrink-0 items-center justify-center rounded-2xl sm:flex ${
                  darkMode ? "bg-indigo-500/20 text-indigo-300" : "bg-blue-50 text-blue-600"
                }`}
              >
                <UserIcon />
              </div>

              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-[0.25em] text-indigo-400">
                  Profile &amp; Performance Analytics
                </p>

                <h2
                  className={`mt-1 text-3xl font-bold tracking-tight ${
                    darkMode ? "text-white" : "text-slate-900"
                  }`}
                >
                  {isEditing ? "Edit your profile" : "Student Dashboard & Test History"}
                </h2>

                <p className={`mt-1.5 text-sm ${darkMode ? "text-slate-400" : "text-slate-500"}`}>
                  {isEditing
                    ? "Update your personal and academic information."
                    : "Track your test results, maximum marks achieved, and performance progression graph."}
                </p>
              </div>
            </div>

            {/* Edit button / status */}
            {!isEditing ? (
              <button
                onClick={() => setIsEditing(true)}
                className={`inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border px-5 py-3 text-sm font-semibold transition cursor-pointer ${
                  darkMode
                    ? "border-indigo-500/35 bg-[#0d142c] text-indigo-300 hover:bg-indigo-500/20"
                    : "border-blue-200 bg-white text-blue-600 hover:bg-blue-50"
                }`}
              >
                <EditIcon />
                Edit Profile
              </button>
            ) : (
              <span
                className={`inline-flex w-fit items-center gap-2 rounded-full px-4 py-2 text-xs font-bold uppercase tracking-wider ${
                  darkMode
                    ? "bg-amber-500/15 text-amber-300 border border-amber-500/30"
                    : "bg-amber-50 text-amber-600"
                }`}
              >
                <span className="h-2 w-2 rounded-full bg-amber-500" />
                Editing
              </span>
            )}
          </div>

          {/* Error */}
          {error && (
            <div
              className={`flex items-start gap-3 rounded-2xl border p-4 text-sm ${
                darkMode
                  ? "border-red-500/35 bg-red-950/40 text-red-200"
                  : "border-red-100 bg-red-50 text-red-600"
              }`}
            >
              <ErrorIcon />
              <span>{error}</span>
            </div>
          )}

          {/* EDIT MODE */}
          {isEditing ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSave();
              }}
            >
              <div className="grid gap-5 md:grid-cols-2">

                {/* Full Name */}
                <div>
                  <label className={labelClass}>
                    Full Name
                  </label>

                  <div className="relative">
                    <div className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400">
                      <UserSmallIcon />
                    </div>

                    <input
                      type="text"
                      value={form.fullName}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          fullName: e.target.value,
                        })
                      }
                      className={fieldWithIconClass}
                      placeholder="Enter your name"
                    />
                  </div>
                </div>

                {/* Age */}
                <div>
                  <label className={labelClass}>
                    Age
                  </label>

                  <div className="relative">
                    <div className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400">
                      <CalendarIcon />
                    </div>

                    <input
                      type="number"
                      min={5}
                      max={100}
                      value={form.age}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          age: e.target.value,
                        })
                      }
                      className={fieldWithIconClass}
                      placeholder="Enter your age"
                    />
                  </div>
                </div>

            {/* Exam */}
                <div>
                  <label className={labelClass}>
                    Primary Target Exam
                  </label>

                  <div className="relative">
                    <div className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400">
                      <BookIcon />
                    </div>

                    <select
                      value={form.targetExam}
                      onChange={(e) => {
                        const selectedName = e.target.value;
                        const flat = catalogCategories.flatMap((c) => c.exams);
                        const match = flat.find(
                          (ex) => ex.displayName === selectedName || ex.name === selectedName
                        );
                        setForm((prev) => ({
                          ...prev,
                          targetExam: selectedName,
                          targetExamSlugs: match?.slug
                            ? [
                                match.slug,
                                ...prev.targetExamSlugs.filter((s) => s !== match.slug),
                              ].slice(0, 10)
                            : prev.targetExamSlugs,
                        }));
                      }}
                      className={`${fieldWithIconClass} appearance-none pr-10`}
                    >
                      <option value="">Not set</option>
                      {catalogCategories.length > 0
                        ? catalogCategories.map((cat) => (
                            <optgroup key={cat.id} label={cat.name}>
                              {cat.exams.map((ex) => (
                                <option key={ex.id} value={ex.displayName}>
                                  {ex.displayName}
                                </option>
                              ))}
                            </optgroup>
                          ))
                        : EXAM_OPTIONS.map((exam) => (
                            <option key={exam} value={exam}>
                              {exam}
                            </option>
                          ))}
                    </select>

                    <div className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-slate-400">
                      <ChevronIcon />
                    </div>
                  </div>
                </div>

                {/* School */}
                <div>
                  <label className={labelClass}>
                    School / College
                  </label>

                  <div className="relative">
                    <div className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400">
                      <SchoolIcon />
                    </div>

                    <input
                      type="text"
                      value={form.school}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          school: e.target.value,
                        })
                      }
                      className={fieldWithIconClass}
                      placeholder="Enter your school or college"
                    />
                  </div>
                </div>

                {/* Preparation Level */}
                <div>
                  <label className={labelClass}>
                    Preparation Level
                  </label>
                  <select
                    value={form.preparationLevel}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        preparationLevel: e.target.value as PreparationLevel | "",
                      })
                    }
                    className={fieldClass}
                  >
                    <option value="">Not set</option>
                    {PREPARATION_LEVEL_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Daily Study Goal */}
                <div>
                  <label className={labelClass}>
                    Daily Study Goal
                  </label>
                  <select
                    value={form.dailyStudyMinutes}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        dailyStudyMinutes: e.target.value,
                      })
                    }
                    className={fieldClass}
                  >
                    <option value="">Not set</option>
                    {DAILY_STUDY_OPTIONS.map((opt) => (
                      <option key={opt.minutes} value={String(opt.minutes)}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Target Exam Date */}
                <div>
                  <label className={labelClass}>
                    Target Exam Date
                  </label>
                  <input
                    type="date"
                    value={form.targetExamDate}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        targetExamDate: e.target.value,
                      })
                    }
                    className={fieldClass}
                  />
                </div>

                {/* Preferred Language */}
                <div>
                  <label className={labelClass}>
                    Preferred Study Language
                  </label>
                  <select
                    value={form.preferredLanguage}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        preferredLanguage: e.target.value as PreferredLanguage,
                      })
                    }
                    className={fieldClass}
                  >
                    {PREFERRED_LANGUAGE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {catalogCategories.length > 0 && (
                <div
                  className={`mt-5 rounded-2xl border p-4 ${
                    darkMode
                      ? "border-slate-800 bg-[#0d142c]"
                      : "border-slate-200 bg-slate-50/60"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                    <span
                      className={`text-xs font-bold uppercase tracking-wider ${
                        darkMode ? "text-slate-300" : "text-slate-600"
                      }`}
                    >
                      Selected Target Exams ({form.targetExamSlugs.length}/10)
                    </span>
                    <button
                      type="button"
                      onClick={() => router.push("/onboarding?mode=edit")}
                      className="text-xs font-bold text-indigo-400 hover:underline cursor-pointer"
                    >
                      Open 5-Step Preference Wizard &rarr;
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {catalogCategories.flatMap((cat) => cat.exams).map((ex) => {
                      const idx = form.targetExamSlugs.indexOf(ex.slug);
                      const active = idx !== -1;
                      return (
                        <button
                          key={ex.id}
                          type="button"
                          onClick={() => {
                            setForm((prev) => {
                              if (prev.targetExamSlugs.includes(ex.slug)) {
                                const remaining = prev.targetExamSlugs.filter(
                                  (s) => s !== ex.slug
                                );
                                const nextPrimarySlug = remaining[0];
                                const nextPrimaryObj = catalogCategories
                                  .flatMap((c) => c.exams)
                                  .find((item) => item.slug === nextPrimarySlug);
                                return {
                                  ...prev,
                                  targetExamSlugs: remaining,
                                  targetExam: nextPrimaryObj?.displayName || "",
                                };
                              }
                              if (prev.targetExamSlugs.length >= 10) return prev;
                              const nextSlugs = [...prev.targetExamSlugs, ex.slug];
                              return {
                                ...prev,
                                targetExamSlugs: nextSlugs,
                                targetExam:
                                  nextSlugs.length === 1
                                    ? ex.displayName
                                    : prev.targetExam || ex.displayName,
                              };
                            });
                          }}
                          className={`rounded-xl border px-3 py-1 text-xs font-semibold transition cursor-pointer ${
                            active
                              ? "border-indigo-500 bg-indigo-600 text-white"
                              : darkMode
                              ? "border-slate-700 bg-[#111833] text-slate-300 hover:border-indigo-400"
                              : "border-slate-200 bg-white text-slate-700 hover:border-indigo-300"
                          }`}
                        >
                          {ex.displayName}
                          {idx === 0 && " (Primary)"}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Form buttons */}
              <div className="mt-8 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  className={`rounded-2xl border px-6 py-3.5 text-sm font-semibold transition cursor-pointer ${
                    darkMode
                      ? "border-slate-700 bg-[#0d142c] text-slate-200 hover:bg-slate-800"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center justify-center gap-2 rounded-2xl bg-blue-600 px-7 py-3.5 text-sm font-semibold text-white shadow-[0_6px_18px_rgba(37,99,235,0.22)] transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {saving ? (
                    <>
                      <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                      Saving...
                    </>
                  ) : (
                    <>
                      <CheckIcon />
                      Save Changes
                    </>
                  )}
                </button>
              </div>
            </form>
          ) : (
            <>
              {/* READ MODE: PROFILE CARDS */}
              <div className="grid gap-5 md:grid-cols-2">
                <ProfileCard
                  darkMode={darkMode}
                  icon={<UserIcon />}
                  iconBg={darkMode ? "bg-blue-500/20" : "bg-blue-50"}
                  iconColor={darkMode ? "text-blue-400" : "text-blue-600"}
                  label="Full Name"
                  value={profile?.fullName || "Not available"}
                />

                <ProfileCard
                  darkMode={darkMode}
                  icon={<CalendarIcon />}
                  iconBg={darkMode ? "bg-emerald-500/20" : "bg-emerald-50"}
                  iconColor={darkMode ? "text-emerald-400" : "text-emerald-600"}
                  label="Age"
                  value={profile?.age != null ? String(profile.age) : "Not set"}
                />

                <ProfileCard
                  darkMode={darkMode}
                  icon={<BookIcon />}
                  iconBg={darkMode ? "bg-violet-500/20" : "bg-violet-50"}
                  iconColor={darkMode ? "text-violet-400" : "text-violet-600"}
                  label="Exam Focus"
                  value={profile?.targetExam || "Not set"}
                />

                <ProfileCard
                  darkMode={darkMode}
                  icon={<SchoolIcon />}
                  iconBg={darkMode ? "bg-orange-500/20" : "bg-orange-50"}
                  iconColor={darkMode ? "text-orange-400" : "text-orange-500"}
                  label="School / College"
                  value={profile?.school || "Not set"}
                />

                <ProfileCard
                  darkMode={darkMode}
                  icon={<BookIcon />}
                  iconBg={darkMode ? "bg-indigo-500/20" : "bg-indigo-50"}
                  iconColor={darkMode ? "text-indigo-300" : "text-indigo-600"}
                  label="Preparation Level"
                  value={formatPreparationLevelLabel(profile?.preparationLevel)}
                />

                <ProfileCard
                  darkMode={darkMode}
                  icon={<CalendarIcon />}
                  iconBg={darkMode ? "bg-amber-500/20" : "bg-amber-50"}
                  iconColor={darkMode ? "text-amber-400" : "text-amber-600"}
                  label="Daily Study Goal"
                  value={formatStudyDurationLabel(profile?.dailyStudyMinutes)}
                />

                <ProfileCard
                  darkMode={darkMode}
                  icon={<BookIcon />}
                  iconBg={darkMode ? "bg-purple-500/20" : "bg-purple-50"}
                  iconColor={darkMode ? "text-purple-400" : "text-purple-600"}
                  label="Preferred Language"
                  value={profile?.preferredLanguage || "English"}
                />

                <ProfileCard
                  darkMode={darkMode}
                  icon={<CalendarIcon />}
                  iconBg={darkMode ? "bg-cyan-500/20" : "bg-cyan-50"}
                  iconColor={darkMode ? "text-cyan-400" : "text-cyan-600"}
                  label="Target Exam Date"
                  value={
                    profile?.targetExamDate
                      ? `${profile.targetExamDate}${
                          profile.daysRemaining != null
                            ? ` (${profile.daysRemaining}d left)`
                            : ""
                        }`
                      : "Not set"
                  }
                />
              </div>

              {/* Preparation Preferences Quick Bar */}
              <div
                className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4 ${
                  darkMode
                    ? "border-indigo-500/30 bg-[#0d142c]"
                    : "border-indigo-100 bg-indigo-50/40"
                }`}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`text-xs font-bold uppercase tracking-wider ${
                      darkMode ? "text-indigo-300" : "text-indigo-700"
                    }`}
                  >
                    Selected Exams:
                  </span>
                  {profile?.targetExams && profile.targetExams.length > 0 ? (
                    profile.targetExams.map((ex, idx) => (
                      <span
                        key={ex.slug}
                        className={`rounded-xl border px-2.5 py-1 text-xs font-bold ${
                          idx === 0
                            ? "border-indigo-500 bg-indigo-600 text-white"
                            : darkMode
                            ? "border-slate-700 bg-[#111833] text-slate-200"
                            : "border-slate-200 bg-white text-slate-700"
                        }`}
                      >
                        {ex.displayName}
                        {idx === 0 && " (Primary)"}
                      </span>
                    ))
                  ) : (
                    <span className={`text-xs font-medium ${darkMode ? "text-slate-400" : "text-slate-500"}`}>
                      {profile?.targetExam || "No exams selected"}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => router.push("/onboarding?mode=edit")}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2 text-xs font-bold text-white hover:from-indigo-500 hover:to-violet-500 transition cursor-pointer"
                >
                  Edit Preparation Preferences
                </button>
              </div>

              

              {/* =========================================================
                  TEST PERFORMANCE & HIGHEST MARKS SECTION
              ========================================================= */}
              <div
                className={`space-y-6 pt-4 border-t ${
                  darkMode ? "border-indigo-500/20" : "border-slate-100"
                }`}
              >

                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div>
                    <h3
                      className={`text-xl font-bold flex items-center gap-2 ${
                        darkMode ? "text-white" : "text-slate-900"
                      }`}
                    >
                      <TrophyIcon className="text-amber-500" />
                      Test Performance &amp; High Scores
                    </h3>
                    <p className={`text-xs mt-1 ${darkMode ? "text-slate-400" : "text-slate-500"}`}>
                      Historical results, peak score records, and exam-by-exam analytics.
                    </p>
                  </div>

                  {/* Filter Tabs */}
                  <div
                    className={`flex flex-wrap items-center gap-1 rounded-2xl p-1.5 border ${
                      darkMode
                        ? "border-slate-800 bg-[#0d142c]"
                        : "border-slate-200/60 bg-slate-100/80"
                    }`}
                  >
                    {dynamicFilterTabs.map((tab) => (
                      <button
                        key={tab}
                        onClick={() => handleExamFilterChange(tab)}
                        className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                          selectedFilterExam === tab
                            ? darkMode
                              ? "bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-sm"
                              : "bg-white text-blue-600 shadow-sm"
                            : darkMode
                            ? "text-slate-300 hover:text-white"
                            : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        {tab}
                      </button>
                    ))}
                  </div>
                </div>

                {/* PERFORMANCE HIGHLIGHT CARDS */}
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">

                  {/* 1. Maximum Score Card */}
                  <div
                    className={`rounded-2xl border p-5 shadow-sm ${
                      darkMode
                        ? "border-amber-500/30 bg-[#0d142c]"
                        : "border-amber-200/80 bg-gradient-to-br from-amber-50/80 via-white to-amber-50/40"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={`text-[11px] font-bold uppercase tracking-wider ${
                          darkMode ? "text-amber-300" : "text-amber-700"
                        }`}
                      >
                        Max Score Achieved
                      </span>
                      <span
                        className={`flex h-8 w-8 items-center justify-center rounded-xl font-bold ${
                          darkMode ? "bg-amber-500/20 text-amber-300" : "bg-amber-100 text-amber-600"
                        }`}
                      >
                        🏆
                      </span>
                    </div>
                    <p className={`mt-3 text-2xl font-black ${darkMode ? "text-white" : "text-slate-900"}`}>
                      {cardMaxScore}{" "}
                      <span className="text-xs font-semibold text-slate-400">/ {cardMaxMarks}</span>
                    </p>
                    <p className={`mt-1 text-xs font-medium ${darkMode ? "text-amber-300/90" : "text-amber-700"}`}>
                      {selectedFilterExam === "All"
                        ? (cardMaxScore > 0 ? "Highest score till now across attempts" : "No test records yet")
                        : (filteredAttempts.length > 0 ? `Highest score in ${selectedFilterExam}` : `No ${selectedFilterExam} records yet`)}
                    </p>
                  </div>

                  {/* 2. Total Tests Attended */}
                  <div
                    className={`rounded-2xl border p-5 shadow-sm ${
                      darkMode
                        ? "border-blue-500/30 bg-[#0d142c]"
                        : "border-blue-200/80 bg-gradient-to-br from-blue-50/80 via-white to-blue-50/40"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={`text-[11px] font-bold uppercase tracking-wider ${
                          darkMode ? "text-blue-300" : "text-blue-700"
                        }`}
                      >
                        Tests Attended
                      </span>
                      <span
                        className={`flex h-8 w-8 items-center justify-center rounded-xl font-bold ${
                          darkMode ? "bg-blue-500/20 text-blue-300" : "bg-blue-100 text-blue-600"
                        }`}
                      >
                        📝
                      </span>
                    </div>
                    <p className={`mt-3 text-2xl font-black ${darkMode ? "text-white" : "text-slate-900"}`}>
                      {cardTotalTests}
                    </p>
                    <p className={`mt-1 text-xs font-medium ${darkMode ? "text-blue-300/90" : "text-blue-700"}`}>
                      {selectedFilterExam === "All" ? "Completed test attempts" : `Completed ${selectedFilterExam} attempts`}
                    </p>
                  </div>

                  {/* 3. Average Accuracy */}
                  <div
                    className={`rounded-2xl border p-5 shadow-sm ${
                      darkMode
                        ? "border-emerald-500/30 bg-[#0d142c]"
                        : "border-emerald-200/80 bg-gradient-to-br from-emerald-50/80 via-white to-emerald-50/40"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={`text-[11px] font-bold uppercase tracking-wider ${
                          darkMode ? "text-emerald-300" : "text-emerald-700"
                        }`}
                      >
                        Average Accuracy
                      </span>
                      <span
                        className={`flex h-8 w-8 items-center justify-center rounded-xl font-bold ${
                          darkMode ? "bg-emerald-500/20 text-emerald-300" : "bg-emerald-100 text-emerald-600"
                        }`}
                      >
                        🎯
                      </span>
                    </div>
                    <p className={`mt-3 text-2xl font-black ${darkMode ? "text-white" : "text-slate-900"}`}>
                      {cardAverageAccuracy}%
                    </p>
                    <p className={`mt-1 text-xs font-medium ${darkMode ? "text-emerald-300/90" : "text-emerald-700"}`}>
                      {selectedFilterExam === "All" ? "Overall average score rate" : `${selectedFilterExam} average score rate`}
                    </p>
                  </div>

                  {/* 4. Exam Breakdown Record */}
                  <div
                    className={`rounded-2xl border p-5 shadow-sm ${
                      darkMode
                        ? "border-purple-500/30 bg-[#0d142c]"
                        : "border-purple-200/80 bg-gradient-to-br from-purple-50/80 via-white to-purple-50/40"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={`text-[11px] font-bold uppercase tracking-wider ${
                          darkMode ? "text-purple-300" : "text-purple-700"
                        }`}
                      >
                        {selectedFilterExam === "All" ? "Target Exam Peak" : `${selectedFilterExam} Peak`}
                      </span>
                      <span
                        className={`flex h-8 w-8 items-center justify-center rounded-xl font-bold ${
                          darkMode ? "bg-purple-500/20 text-purple-300" : "bg-purple-100 text-purple-600"
                        }`}
                      >
                        ⚡
                      </span>
                    </div>
                    <p className={`mt-3 text-lg font-bold truncate ${darkMode ? "text-white" : "text-slate-900"}`}>
                      {selectedFilterExam === "All" ? (profile?.targetExam || "Not set") : selectedFilterExam}
                    </p>
                    <p className={`mt-1 text-xs font-medium ${darkMode ? "text-purple-300/90" : "text-purple-700"}`}>
                      Peak: {getExamPeakScore(selectedFilterExam === "All" ? (profile?.targetExam || "JEE Mains") : selectedFilterExam)} pts
                    </p>
                  </div>
                </div>

                {/* PERFORMANCE GRAPH SECTION */}
                <div className="rounded-3xl border border-slate-200 bg-slate-900 text-white p-6 shadow-xl relative overflow-hidden">

                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="h-3 w-3 rounded-full bg-emerald-400 animate-pulse"></span>
                        <h4 className="text-base font-bold tracking-wide uppercase text-indigo-300">
                          Score Progression Graph
                        </h4>
                      </div>
                      <p className="text-xs text-slate-400 mt-1">
                        Visual trend of test scores across attempts over time
                      </p>
                    </div>

                    <div className="flex items-center gap-4 text-xs">
                      <span className="flex items-center gap-1.5 text-indigo-300 font-medium">
                        <span className="h-2.5 w-2.5 rounded-full bg-indigo-500"></span>
                        Score (%)
                      </span>
                      <span className="flex items-center gap-1.5 text-amber-300 font-medium">
                        <span className="h-0.5 w-4 bg-amber-400"></span>
                        Max Record ({highestScoreInFilter} pts)
                      </span>
                    </div>
                  </div>

                  {/* GRAPH DISPLAY */}
                  {filteredAttempts.length > 0 ? (
                    <div className="space-y-4 pt-4">

                      {/* Selected exam information */}
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/70 px-4 py-3">
                        <div>
                          <p className="text-sm font-bold text-white">
                            {selectedFilterExam === "All"
                              ? "All Exams"
                              : `${selectedFilterExam} Performance`}
                          </p>

                          <p className="mt-0.5 text-[11px] text-slate-400">
                            {cardTotalTests} test
                            {cardTotalTests !== 1 ? "s" : ""} recorded
                          </p>
                        </div>

                        <div className="flex items-center gap-5 text-xs">
                          <span className="text-slate-400">
                            Average:
                            <strong className="ml-1 text-emerald-400">
                              {cardAverageAccuracy}%
                            </strong>
                          </span>

                          <span className="text-slate-400">
                            Peak:
                            <strong className="ml-1 text-amber-400">
                              {highestScoreInFilter}/{maxMarksInFilter}
                            </strong>
                          </span>
                        </div>
                      </div>

                      {/* LINE GRAPH */}
                      <div className="relative h-[330px] w-full overflow-hidden rounded-2xl border border-slate-800 bg-[#080f23] px-2 pt-5 sm:px-4">

                        {(() => {
                          const chartAttempts = filteredAttempts;

                          const chartWidth = 1000;
                          const chartHeight = 250;

                          const maxMarks =
                            Math.max(
                              ...chartAttempts.map((item) => item.maxMarks || 300),
                              300
                            );

                          const highestScore = Math.max(
                            ...chartAttempts.map((item) => item.score)
                          );

                          const points = chartAttempts.map((item, index) => {
                            const x =
                              chartAttempts.length === 1
                                ? chartWidth / 2
                                : (index / (chartAttempts.length - 1)) *
                                (chartWidth - 40) +
                                20;

                            const y =
                              chartHeight -
                              ((item.score / maxMarks) * (chartHeight - 30));

                            return {
                              x,
                              y,
                              item,
                              index,
                            };
                          });

                          const linePath = points
                            .map(
                              (point, index) =>
                                `${index === 0 ? "M" : "L"} ${point.x} ${point.y}`
                            )
                            .join(" ");

                          const areaPath = `
          ${linePath}
          L ${points[points.length - 1].x} ${chartHeight}
          L ${points[0].x} ${chartHeight}
          Z
        `;

                          return (
                            <>
                              {/* Grid lines */}
                              <div className="pointer-events-none absolute inset-x-4 top-5 bottom-10 flex flex-col justify-between">
                                {[100, 75, 50, 25, 0].map((value) => (
                                  <div
                                    key={value}
                                    className="flex items-center gap-2"
                                  >
                                    <span className="w-8 text-right text-[10px] text-slate-500">
                                      {Math.round((value / 100) * maxMarks)}
                                    </span>

                                    <div className="h-px flex-1 border-t border-dashed border-slate-800" />
                                  </div>
                                ))}
                              </div>

                              {/* SVG Chart */}
                              <svg
                                viewBox={`0 0 ${chartWidth} ${chartHeight}`}
                                className="relative z-10 h-full w-full overflow-visible"
                                preserveAspectRatio="none"
                              >
                                {/* Gradient */}
                                <defs>
                                  <linearGradient
                                    id="scoreAreaGradient"
                                    x1="0"
                                    y1="0"
                                    x2="0"
                                    y2="1"
                                  >
                                    <stop
                                      offset="0%"
                                      stopColor="#3b82f6"
                                      stopOpacity="0.35"
                                    />

                                    <stop
                                      offset="100%"
                                      stopColor="#3b82f6"
                                      stopOpacity="0"
                                    />
                                  </linearGradient>
                                </defs>

                                {/* Max score line */}
                                <line
                                  x1="20"
                                  x2={chartWidth - 20}
                                  y1={
                                    chartHeight -
                                    (highestScore / maxMarks) *
                                    (chartHeight - 30)
                                  }
                                  y2={
                                    chartHeight -
                                    (highestScore / maxMarks) *
                                    (chartHeight - 30)
                                  }
                                  stroke="#fbbf24"
                                  strokeWidth="1.5"
                                  strokeDasharray="7 6"
                                  opacity="0.8"
                                />

                                {/* Peak label */}
                                <text
                                  x={chartWidth - 25}
                                  y={
                                    chartHeight -
                                    (highestScore / maxMarks) *
                                    (chartHeight - 30) -
                                    8
                                  }
                                  textAnchor="end"
                                  fill="#fbbf24"
                                  fontSize="11"
                                  fontWeight="700"
                                >
                                  PEAK {highestScore}
                                </text>

                                {/* Area */}
                                <path
                                  d={areaPath}
                                  fill="url(#scoreAreaGradient)"
                                />

                                {/* Main score line */}
                                <path
                                  d={linePath}
                                  fill="none"
                                  stroke="#3b82f6"
                                  strokeWidth="3"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                />

                                {/* Attempts */}
                                {points.map((point) => (
                                  <g key={point.item.id || point.index}>
                                    <circle
                                      cx={point.x}
                                      cy={point.y}
                                      r="6"
                                      fill="#080f23"
                                      stroke="#60a5fa"
                                      strokeWidth="3"
                                      className="cursor-pointer transition-all duration-200 hover:r-8"
                                      onMouseEnter={() =>
                                        setHoveredAttempt(point.item)
                                      }
                                      onMouseLeave={() =>
                                        setHoveredAttempt(null)
                                      }
                                    />

                                    {/* Show score labels only for important points */}
                                    {(point.index === 0 ||
                                      point.index === chartAttempts.length - 1 ||
                                      point.item.score === highestScore) && (
                                        <text
                                          x={point.x}
                                          y={point.y - 12}
                                          textAnchor="middle"
                                          fill="white"
                                          fontSize="11"
                                          fontWeight="700"
                                        >
                                          {point.item.score}
                                        </text>
                                      )}
                                  </g>
                                ))}
                              </svg>

                              {/* X-axis labels */}
                              <div className="absolute bottom-1 left-12 right-5 flex justify-between text-[10px] text-slate-500">
                                {chartAttempts.length <= 10 ? (
                                  chartAttempts.map((_, index) => (
                                    <span key={index}>
                                      #{index + 1}
                                    </span>
                                  ))
                                ) : (
                                  <>
                                    <span>#1</span>

                                    <span>
                                      #{Math.floor(chartAttempts.length * 0.25)}
                                    </span>

                                    <span>
                                      #{Math.floor(chartAttempts.length * 0.5)}
                                    </span>

                                    <span>
                                      #{Math.floor(chartAttempts.length * 0.75)}
                                    </span>

                                    <span>
                                      #{chartAttempts.length}
                                    </span>
                                  </>
                                )}
                              </div>
                            </>
                          );
                        })()}
                      </div>

                      {/* Hover details */}
                      <div className="min-h-[42px] rounded-xl border border-slate-800 bg-slate-950/80 px-4 py-2.5 text-xs">
                        {hoveredAttempt ? (
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <span className="font-bold text-indigo-300">
                              {hoveredAttempt.shiftName}
                            </span>

                            <span className="text-slate-300">
                              Score:
                              <strong className="ml-1 text-emerald-400">
                                {hoveredAttempt.score}
                              </strong>
                              {" / "}
                              {hoveredAttempt.maxMarks}
                            </span>

                            <span className="text-slate-300">
                              Accuracy:
                              <strong className="ml-1 text-blue-400">
                                {hoveredAttempt.percentage}%
                              </strong>
                            </span>

                            <span className="text-slate-400">
                              Correct: {hoveredAttempt.correctCount}
                              {" | "}
                              Wrong: {hoveredAttempt.incorrectCount}
                            </span>
                          </div>
                        ) : (
                          <div className="flex items-center justify-between">
                            <span className="text-slate-500">
                              Hover over a point to see test details
                            </span>

                            <span className="hidden text-slate-500 sm:block">
                              {selectedFilterExam === "All"
                                ? "Showing all exams"
                                : `Showing only ${selectedFilterExam}`}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="py-12 text-center space-y-3">
                      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-800 text-2xl text-slate-400">
                        📊
                      </div>

                      <p className="text-sm font-semibold text-slate-300">
                        No test attempts recorded for {selectedFilterExam}.
                      </p>

                      <p className="mx-auto max-w-sm text-xs text-slate-500">
                        {selectedFilterExam === "All"
                          ? "Attend any mock test from the workspace to start tracking your performance here."
                          : `Attend a ${selectedFilterExam} test from the workspace to start tracking your performance here.`}
                      </p>
                    </div>
                  )}

                  {/* DETAILED TEST ATTEMPTS HISTORY TABLE */}
                  <div
                    className={`rounded-2xl border overflow-hidden shadow-sm ${
                      darkMode
                        ? "border-slate-800 bg-[#0d142c]"
                        : "border-slate-200 bg-white"
                    }`}
                  >
                    <div
                      className={`px-6 py-4 border-b flex items-center justify-between ${
                        darkMode ? "border-slate-800" : "border-slate-100"
                      }`}
                    >
                      <h4
                        className={`font-bold text-sm ${
                          darkMode ? "text-white" : "text-slate-900"
                        }`}
                      >
                        Test Attendance History ({performance?.pagination?.total ?? filteredAttempts.length})
                      </h4>
                      <button
                        onClick={() => router.push("/pages/dashboard")}
                        className="text-xs font-bold text-indigo-400 hover:text-indigo-300 transition cursor-pointer"
                      >
                        + Attend New Test
                      </button>
                    </div>

                    {filteredAttempts.length > 0 ? (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead
                            className={`font-semibold uppercase tracking-wider border-b ${
                              darkMode
                                ? "bg-[#111833] text-slate-400 border-slate-800"
                                : "bg-slate-50 text-slate-500 border-slate-100"
                            }`}
                          >
                            <tr>
                              <th className="px-6 py-3">Test Name / Shift</th>
                              <th className="px-6 py-3">Exam Type</th>
                              <th className="px-6 py-3">Date</th>
                              <th className="px-6 py-3">Score / Max</th>
                              <th className="px-6 py-3">Accuracy %</th>
                              <th className="px-6 py-3 text-right">Action</th>
                            </tr>
                          </thead>
                          <tbody
                            className={`divide-y ${
                              darkMode
                                ? "divide-slate-800 text-slate-300"
                                : "divide-slate-100 text-slate-700"
                            }`}
                          >
                            {filteredAttempts.map((item) => (
                              <tr
                                key={item.id}
                                className={`transition ${
                                  darkMode ? "hover:bg-[#151e3e]" : "hover:bg-slate-50/80"
                                }`}
                              >
                                <td
                                  className={`px-6 py-4 font-bold ${
                                    darkMode ? "text-white" : "text-slate-900"
                                  }`}
                                >
                                  {item.shiftName}
                                </td>
                                <td className="px-6 py-4">
                                  <span
                                    className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                                      darkMode
                                        ? "bg-indigo-500/20 text-indigo-300"
                                        : "bg-blue-50 text-blue-600"
                                    }`}
                                  >
                                    {item.examName}
                                  </span>
                                </td>
                                <td className="px-6 py-4 text-slate-400">
                                  {new Date(item.submittedAt).toLocaleDateString("en-IN", {
                                    day: "numeric",
                                    month: "short",
                                    year: "numeric",
                                  })}
                                </td>
                                <td
                                  className={`px-6 py-4 font-extrabold ${
                                    darkMode ? "text-white" : "text-slate-900"
                                  }`}
                                >
                                  {item.score} <span className="text-slate-400 font-normal">/ {item.maxMarks}</span>
                                </td>
                                <td className="px-6 py-4">
                                  <span
                                    className={`rounded-full px-3 py-1 text-[11px] font-bold ${
                                      item.percentage >= 70
                                        ? darkMode
                                          ? "bg-emerald-500/20 text-emerald-300"
                                          : "bg-emerald-50 text-emerald-600"
                                        : item.percentage >= 40
                                        ? darkMode
                                          ? "bg-amber-500/20 text-amber-300"
                                          : "bg-amber-50 text-amber-600"
                                        : darkMode
                                        ? "bg-rose-500/20 text-rose-300"
                                        : "bg-rose-50 text-rose-600"
                                    }`}
                                  >
                                    {item.percentage}%
                                  </span>
                                </td>
                                <td className="px-6 py-4 text-right">
                                  <button
                                    onClick={() =>
                                      router.push(
                                        `/pages/dashboard/jee-mains/result?attemptId=${encodeURIComponent(
                                          item.id
                                        )}`
                                      )
                                    }
                                    className="text-xs font-semibold text-indigo-400 hover:text-indigo-300 transition cursor-pointer"
                                  >
                                    View Result &rarr;
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <div className="p-8 text-center text-slate-400 text-xs">
                        No test history found. Attend an exam from the dashboard to start tracking!
                      </div>
                    )}
                  </div>

                  <PaginationControls
                    pagination={performance?.pagination}
                    loading={perfLoading}
                    onPageChange={handleAttemptsPageChange}
                    itemLabel="attempts"
                  />

                </div>

                {/* Security / information banner */}
                <div
                  className={`relative mt-7 overflow-hidden rounded-2xl border p-5 sm:p-6 ${
                    darkMode
                      ? "border-indigo-500/30 bg-gradient-to-r from-[#0d142c] to-indigo-950/60"
                      : "border-blue-100 bg-gradient-to-r from-blue-50 to-indigo-50"
                  }`}
                >
                  <div className="relative z-10 flex items-start gap-4">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-sm">
                      <ShieldIcon />
                    </div>

                    <div>
                      <h3 className={`font-semibold ${darkMode ? "text-white" : "text-slate-900"}`}>
                        Your information is secure
                      </h3>

                      <p className={`mt-1 text-sm leading-6 ${darkMode ? "text-slate-400" : "text-slate-500"}`}>
                        Your profile and performance analytics are encrypted and personalized for your learning journey.
                      </p>
                    </div>
                  </div>

                  <div
                    className={`absolute -right-8 -top-8 h-28 w-28 rounded-full ${
                      darkMode ? "bg-indigo-500/10" : "bg-blue-100/60"
                    }`}
                  />
                  <div
                    className={`absolute -bottom-12 right-16 h-24 w-24 rounded-full ${
                      darkMode ? "bg-violet-500/10" : "bg-indigo-100/60"
                    }`}
                  />
                </div>
              </div>
            </>
          )}
        </main>
      </div>
    </div>
  );
}

/* ===============================================================
   HELPER COMPONENTS & ICONS
================================================================ */

function ProfileCard({
  darkMode,
  icon,
  iconBg,
  iconColor,
  label,
  value,
}: {
  darkMode: boolean;
  icon: React.ReactNode;
  iconBg: string;
  iconColor: string;
  label: string;
  value: string;
}) {
  return (
    <article
      className={`group rounded-2xl border p-5 transition duration-200 hover:-translate-y-0.5 ${
        darkMode
          ? "border-slate-800 bg-[#0d142c] hover:border-indigo-500/40"
          : "border-slate-100 bg-white shadow-[0_5px_20px_rgba(15,23,42,0.04)] hover:border-slate-200 hover:shadow-[0_10px_28px_rgba(15,23,42,0.07)]"
      }`}
    >
      <div className="flex items-center gap-4">
        <div
          className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl ${iconBg} ${iconColor}`}
        >
          {icon}
        </div>

        <div className="min-w-0">
          <p className={`text-sm font-medium ${darkMode ? "text-slate-400" : "text-slate-500"}`}>
            {label}
          </p>
          <p className={`mt-1 truncate text-lg font-bold ${darkMode ? "text-white" : "text-slate-900"}`}>
            {value}
          </p>
        </div>
      </div>
    </article>
  );
}

function UserIcon() {
  return (
    <svg width="25" height="25" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c0-4 3.5-7 8-7s8 3 8 7" />
    </svg>
  );
}

function UserSmallIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c0-4 3.5-7 8-7s8 3 8 7" />
    </svg>
  );
}

function TargetIcon() {
  return (
    <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v3M22 12h-3M12 22v-3M2 12h3" />
    </svg>
  );
}

function CalendarIcon() {
  return (
    <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="4" width="18" height="17" rx="3" />
      <path d="M16 2v4M8 2v4M3 10h18" />
    </svg>
  );
}

function SchoolIcon() {
  return (
    <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 10l9-6 9 6" />
      <path d="M5 10v9h14v-9" />
      <path d="M9 19v-5h6v5" />
      <path d="M3 19h18" />
    </svg>
  );
}

function BookIcon() {
  return (
    <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5v-16Z" />
      <path d="M4 5.5v16" />
      <path d="M8 7h8M8 11h8" />
    </svg>
  );
}

function EditIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4L16.5 3.5Z" />
    </svg>
  );
}

function LogoutIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M10 17l5-5-5-5" />
      <path d="M15 12H3" />
      <path d="M21 19V5a2 2 0 0 0-2-2h-5" />
    </svg>
  );
}

function ArrowLeftIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M19 12H5" />
      <path d="M12 19l-7-7 7-7" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="m5 12 4 4L19 6" />
    </svg>
  );
}

function ShieldIcon() {
  return (
    <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3 4 6v5c0 5 3.5 8.5 8 10 4.5-1.5 8-5 8-10V6l-8-3Z" />
      <path d="m9 12 2 2 4-4" />
    </svg>
  );
}

function ErrorIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mt-0.5 shrink-0">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 8v4M12 16h.01" />
    </svg>
  );
}

function ChevronIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

function TrophyIcon({ className = "" }: { className?: string }) {
  return (
    <svg className={className} width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 9H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h2" />
      <path d="M18 9h2a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2h-2" />
      <path d="M4 22h16" />
      <path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22" />
      <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22" />
      <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z" />
    </svg>
  );
}