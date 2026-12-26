"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Compass,
  GraduationCap,
  Languages,
  RefreshCw,
  SkipForward,
  Sparkles,
  Target,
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
} from "../../../lib/examCatalogApi";
import {
  DAILY_STUDY_OPTIONS,
  PREFERRED_LANGUAGE_OPTIONS,
  PREPARATION_LEVEL_OPTIONS,
  fetchProfile,
  formatPreparationLevelLabel,
  formatStudyDurationLabel,
  updateProfile,
  type PreferredLanguage,
  type PreparationLevel,
  type UpdateProfilePayload,
} from "../../../lib/profileApi";
import { useStudentTheme } from "../../../lib/studentTheme";
import { ExamMultiSelectStep } from "./ExamMultiSelectStep";
import { ThemeToggleButton } from "./ThemeToggleButton";
import {
  resolveTourUserKey,
  setPendingOnboardingTour,
} from "../../../lib/studentTour";

const STEP_META = [
  { number: 1, title: "Target Exams", short: "Exams" },
  { number: 2, title: "Preparation Level", short: "Level" },
  { number: 3, title: "Daily Study Goal", short: "Daily Goal" },
  { number: 4, title: "Target Exam Date", short: "Exam Date" },
  { number: 5, title: "Language & Summary", short: "Finish" },
] as const;

function computeClientDaysRemaining(isoDate: string): number | null {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return null;
  const target = new Date(`${isoDate}T00:00:00.000Z`);
  if (Number.isNaN(target.getTime())) return null;
  const now = new Date();
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const targetUtc = Date.UTC(
    target.getUTCFullYear(),
    target.getUTCMonth(),
    target.getUTCDate()
  );
  return Math.round((targetUtc - todayUtc) / (1000 * 60 * 60 * 24));
}

export function OnboardingWizard() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isEditMode = searchParams.get("mode") === "edit";

  const { darkMode, toggleTheme } = useStudentTheme("dark");

  const [initializing, setInitializing] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [lastFailedAction, setLastFailedAction] = useState<{
    payload: UpdateProfilePayload;
    nextStep?: number;
    redirectToDashboard?: boolean;
  } | null>(null);

  const [categories, setCategories] = useState<CatalogCategoryGroup[]>([]);
  const [studentName, setStudentName] = useState("Student");
  const [userKey, setUserKey] = useState<string | null>(null);
  const [step, setStep] = useState(1);

  const [selectedSlugs, setSelectedSlugs] = useState<string[]>([]);
  const [preparationLevel, setPreparationLevel] = useState<PreparationLevel | null>(null);
  const [dailyStudyMinutes, setDailyStudyMinutes] = useState<number | null>(null);
  const [targetExamDate, setTargetExamDate] = useState<string>("");
  const [preferredLanguage, setPreferredLanguage] = useState<PreferredLanguage>("English");
  const [alreadyCompleted, setAlreadyCompleted] = useState(false);

  const loadInitialState = useCallback(async () => {
    const token = getAuthToken();
    if (!token) {
      router.replace("/login");
      return;
    }

    setInitializing(true);
    setLoadError("");
    try {
      const [me, profile, catalog] = await Promise.all([
        fetchCurrentUser(),
        fetchProfile(),
        fetchExamCatalog(),
      ]);

      if (isAdminRole(me?.user?.role)) {
        router.replace("/admin");
        return;
      }

      setCategories(catalog.categories || []);
      setStudentName(profile.fullName || me?.user?.fullName || "Student");
      setUserKey(
        resolveTourUserKey(me?.user?.id || profile.id, me?.user?.email || profile.email)
      );
      setAlreadyCompleted(Boolean(profile.onboardingCompleted));

      const initialSlugs = Array.isArray(profile.targetExamSlugs)
        ? profile.targetExamSlugs
        : [];
      setSelectedSlugs(initialSlugs);
      setPreparationLevel(profile.preparationLevel ?? null);
      setDailyStudyMinutes(profile.dailyStudyMinutes ?? null);
      setTargetExamDate(profile.targetExamDate || "");
      setPreferredLanguage(profile.preferredLanguage || "English");

      if (isEditMode) {
        setStep(1);
      } else if (!profile.onboardingCompleted) {
        const savedStep = Number(profile.onboardingStep);
        setStep(savedStep >= 1 && savedStep <= 5 ? savedStep : 1);
      } else {
        setStep(1);
      }
    } catch (err) {
      if ((err as { status?: number })?.status === 401 || !getAuthToken()) {
        router.replace("/login");
        return;
      }
      setLoadError(
        err instanceof Error
          ? err.message
          : "Unable to load your onboarding setup. Please try again."
      );
    } finally {
      setInitializing(false);
    }
  }, [router, isEditMode]);

  useEffect(() => {
    loadInitialState();
  }, [loadInitialState]);

  const examBySlug = useMemo(() => {
    const map = new Map<string, CatalogExamSummary>();
    for (const cat of categories) {
      for (const ex of cat.exams) {
        if (ex.slug) map.set(ex.slug, ex);
      }
    }
    return map;
  }, [categories]);

  const primaryExamName = useMemo(() => {
    if (selectedSlugs.length === 0) return "Not selected yet";
    const match = examBySlug.get(selectedSlugs[0]);
    return match?.displayName || selectedSlugs[0];
  }, [selectedSlugs, examBySlug]);

  const daysRemaining = useMemo(
    () => computeClientDaysRemaining(targetExamDate),
    [targetExamDate]
  );

  const persistProgress = async (
    payload: UpdateProfilePayload,
    options?: { nextStep?: number; redirectToDashboard?: boolean }
  ) => {
    setSaving(true);
    setSaveError("");
    setLastFailedAction(null);
    try {
      const updated = await updateProfile(payload);
      setSelectedSlugs(updated.targetExamSlugs || []);
      setPreparationLevel(updated.preparationLevel ?? null);
      setDailyStudyMinutes(updated.dailyStudyMinutes ?? null);
      setTargetExamDate(updated.targetExamDate || "");
      setPreferredLanguage(updated.preferredLanguage || "English");
      setAlreadyCompleted(Boolean(updated.onboardingCompleted));

      if (options?.redirectToDashboard) {
        if (!isEditMode && !alreadyCompleted) {
          setPendingOnboardingTour(userKey || resolveTourUserKey());
        }
        router.push("/pages/dashboard");
        return;
      }
      if (options?.nextStep) {
        setStep(options.nextStep);
      }
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : "Failed to save your preferences."
      );
      setLastFailedAction({
        payload,
        nextStep: options?.nextStep,
        redirectToDashboard: options?.redirectToDashboard,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleRetrySave = () => {
    if (!lastFailedAction) return;
    persistProgress(lastFailedAction.payload, {
      nextStep: lastFailedAction.nextStep,
      redirectToDashboard: lastFailedAction.redirectToDashboard,
    });
  };

  const handleContinue = () => {
    setSaveError("");
    if (step === 1) {
      if (selectedSlugs.length === 0) {
        setSaveError(
          "Please select at least one target examination, or click Skip this step to decide later."
        );
        return;
      }
      persistProgress(
        { targetExamSlugs: selectedSlugs, onboardingStep: 2 },
        { nextStep: 2 }
      );
      return;
    }

    if (step === 2) {
      if (!preparationLevel) {
        setSaveError("Select your current preparation stage, or click Skip this step.");
        return;
      }
      persistProgress(
        { preparationLevel, onboardingStep: 3 },
        { nextStep: 3 }
      );
      return;
    }

    if (step === 3) {
      if (!dailyStudyMinutes) {
        setSaveError("Choose a daily study target, or click Skip this step.");
        return;
      }
      persistProgress(
        { dailyStudyMinutes, onboardingStep: 4 },
        { nextStep: 4 }
      );
      return;
    }

    if (step === 4) {
      persistProgress(
        {
          targetExamDate: targetExamDate.trim() ? targetExamDate.trim() : null,
          onboardingStep: 5,
        },
        { nextStep: 5 }
      );
      return;
    }

    persistProgress(
      {
        targetExamSlugs: selectedSlugs,
        preparationLevel,
        dailyStudyMinutes,
        targetExamDate: targetExamDate.trim() ? targetExamDate.trim() : null,
        preferredLanguage,
        onboardingCompleted: true,
        onboardingStep: 5,
      },
      { redirectToDashboard: true }
    );
  };

  const handleSkipCurrentStep = () => {
    setSaveError("");
    if (step >= 5) return;
    const nextStep = step + 1;
    persistProgress({ onboardingStep: nextStep }, { nextStep });
  };

  const handleSkipSetup = () => {
    setSaveError("");
    persistProgress({ skipOnboarding: true }, { redirectToDashboard: true });
  };

  const handleBack = () => {
    setSaveError("");
    setLastFailedAction(null);
    if (step > 1) {
      setStep((s) => s - 1);
    }
  };

  if (initializing) {
    return (
      <div
        className={`min-h-screen flex items-center justify-center p-6 transition-colors ${
          darkMode ? "bg-[#090d1f] text-slate-100" : "bg-[#f8fafc] text-slate-900"
        }`}
      >
        <div
          className={`flex items-center gap-3 rounded-2xl border px-6 py-4 shadow-lg ${
            darkMode
              ? "border-indigo-500/25 bg-[#111833]"
              : "border-slate-200 bg-white"
          }`}
        >
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-violet-500 border-t-transparent" />
          <span className="text-sm font-semibold">
            Preparing your ExamHunt setup...
          </span>
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div
        className={`min-h-screen flex items-center justify-center p-6 ${
          darkMode ? "bg-[#090d1f] text-slate-100" : "bg-[#f8fafc] text-slate-900"
        }`}
      >
        <div
          className={`max-w-md w-full rounded-3xl border p-6 text-center space-y-4 ${
            darkMode
              ? "border-red-500/30 bg-[#111833]"
              : "border-red-200 bg-white"
          }`}
        >
          <AlertCircle className="h-10 w-10 text-red-400 mx-auto" />
          <h1 className="text-lg font-extrabold">Unable to Load Setup</h1>
          <p className={`text-sm ${darkMode ? "text-slate-300" : "text-slate-600"}`}>
            {loadError}
          </p>
          <div className="flex justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={loadInitialState}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-2.5 text-sm font-bold text-white cursor-pointer"
            >
              <RefreshCw className="h-4 w-4" />
              Retry
            </button>
            <button
              type="button"
              onClick={() => router.push("/pages/dashboard")}
              className={`rounded-xl border px-4 py-2.5 text-sm font-semibold cursor-pointer ${
                darkMode
                  ? "border-slate-700 text-slate-300 hover:bg-slate-800"
                  : "border-slate-200 text-slate-700 hover:bg-slate-100"
              }`}
            >
              Dashboard
            </button>
          </div>
        </div>
      </div>
    );
  }

  const progressPercentage = Math.round((step / 5) * 100);

  return (
    <div
      className={`min-h-screen flex flex-col transition-colors duration-200 ${
        darkMode ? "bg-[#090d1f] text-slate-100" : "bg-[#f8fafc] text-slate-900"
      }`}
    >
      {/* Top Bar */}
      <header
        className={`sticky top-0 z-30 border-b backdrop-blur-md transition-colors ${
          darkMode
            ? "border-indigo-500/20 bg-[#090d1f]/90"
            : "border-slate-200 bg-white/90"
        }`}
      >
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-2.5 sm:gap-4 px-4 sm:px-6 py-3.5">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
            <div className="flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-md shadow-indigo-600/25">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <span className="text-sm sm:text-base font-extrabold tracking-tight">
                  ExamHunt
                </span>
                <span
                  className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                    darkMode
                      ? "bg-indigo-500/20 text-indigo-300 border border-indigo-500/30"
                      : "bg-indigo-50 text-indigo-700 border border-indigo-200"
                  }`}
                >
                  {isEditMode || alreadyCompleted ? "Edit Preferences" : "Guided Setup"}
                </span>
              </div>
              <p
                className={`hidden sm:block text-xs truncate ${
                  darkMode ? "text-slate-400" : "text-slate-500"
                }`}
              >
                Hi {studentName} — personalize your exam preparation
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <ThemeToggleButton darkMode={darkMode} onToggle={toggleTheme} />
            <button
              type="button"
              disabled={saving}
              onClick={
                isEditMode || alreadyCompleted
                  ? () => router.push("/pages/dashboard")
                  : handleSkipSetup
              }
              className={`whitespace-nowrap rounded-xl border px-3 sm:px-3.5 py-2 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 ${
                darkMode
                  ? "border-slate-700 bg-[#111833] text-slate-300 hover:border-indigo-400/50 hover:text-white"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
              }`}
            >
              {isEditMode || alreadyCompleted ? (
                <>
                  <span className="sm:hidden">Dashboard</span>
                  <span className="hidden sm:inline">Back to Dashboard</span>
                </>
              ) : (
                "Skip setup"
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-between px-4 sm:px-6 py-6 sm:py-8">
        <div className="space-y-6">
          {/* Progress Header */}
          <section
            className={`rounded-2xl border p-4 sm:p-5 ${
              darkMode
                ? "border-indigo-500/20 bg-[#111833]"
                : "border-slate-200 bg-white shadow-xs"
            }`}
          >
            <div className="flex items-center justify-between gap-2 mb-3">
              <span
                className={`text-xs font-bold uppercase tracking-wider ${
                  darkMode ? "text-indigo-300" : "text-indigo-700"
                }`}
              >
                Step {step} of 5 &mdash; {STEP_META[step - 1].title}
              </span>
              <span
                className={`text-xs font-extrabold ${
                  darkMode ? "text-violet-300" : "text-indigo-600"
                }`}
              >
                {progressPercentage}%
              </span>
            </div>

            <div
              className={`h-2 w-full overflow-hidden rounded-full ${
                darkMode ? "bg-slate-800" : "bg-slate-100"
              }`}
            >
              <div
                className="h-full rounded-full bg-gradient-to-r from-indigo-500 via-violet-500 to-purple-500 transition-all duration-300"
                style={{ width: `${progressPercentage}%` }}
              />
            </div>

            <div className="mt-4 grid grid-cols-5 gap-2">
              {STEP_META.map((item) => {
                const isCurrent = item.number === step;
                const isPast = item.number < step;
                const canJump = isPast || isEditMode || alreadyCompleted;
                return (
                  <button
                    key={item.number}
                    type="button"
                    disabled={!canJump || saving}
                    onClick={() => canJump && setStep(item.number)}
                    className={`flex items-center justify-center sm:justify-start gap-2 rounded-xl border px-2.5 py-2 text-xs font-semibold transition-colors ${
                      isCurrent
                        ? darkMode
                          ? "border-violet-400/70 bg-indigo-500/25 text-white"
                          : "border-indigo-500 bg-indigo-50 text-indigo-700"
                        : isPast
                        ? darkMode
                          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300 cursor-pointer"
                          : "border-emerald-200 bg-emerald-50 text-emerald-700 cursor-pointer"
                        : darkMode
                        ? "border-slate-800 bg-[#0d142c] text-slate-400"
                        : "border-slate-200 bg-slate-50 text-slate-500"
                    } ${canJump && !isCurrent ? "cursor-pointer hover:border-indigo-400" : ""}`}
                  >
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                        isPast
                          ? "bg-emerald-500 text-white"
                          : isCurrent
                          ? "bg-gradient-to-r from-indigo-500 to-violet-600 text-white"
                          : darkMode
                          ? "bg-slate-800 text-slate-400"
                          : "bg-slate-200 text-slate-600"
                      }`}
                    >
                      {isPast ? <Check className="h-3 w-3" /> : item.number}
                    </span>
                    <span className="hidden sm:inline truncate">{item.short}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Error & Retry Banner */}
          {saveError && (
            <div
              role="alert"
              className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4 text-sm ${
                darkMode
                  ? "border-red-500/40 bg-red-950/40 text-red-200"
                  : "border-red-200 bg-red-50 text-red-700"
              }`}
            >
              <div className="flex items-center gap-2.5">
                <AlertCircle className="h-5 w-5 shrink-0 text-red-400" />
                <span>{saveError}</span>
              </div>
              {lastFailedAction && (
                <button
                  type="button"
                  onClick={handleRetrySave}
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-red-700 transition cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Retry Save
                </button>
              )}
            </div>
          )}

          {/* Step Content Card */}
          <section
            className={`rounded-3xl border p-5 sm:p-8 shadow-xl ${
              darkMode
                ? "border-indigo-500/20 bg-[#111833] shadow-black/30"
                : "border-slate-200 bg-white shadow-slate-200/50"
            }`}
          >
            {/* STEP 1 */}
            {step === 1 && (
              <div className="space-y-5">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-violet-400">
                    <Target className="h-4 w-4" />
                    <span>Step 1 &bull; Target Examinations</span>
                  </div>
                  <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                    Which examinations are you preparing for?
                  </h1>
                  <p className={`text-sm ${darkMode ? "text-slate-300" : "text-slate-600"}`}>
                    Pick one or more exams from the ExamHunt catalogue. Your first selected
                    exam becomes your primary focus.
                  </p>
                </div>

                <ExamMultiSelectStep
                  categories={categories}
                  selectedSlugs={selectedSlugs}
                  onChangeSelectedSlugs={setSelectedSlugs}
                  darkMode={darkMode}
                />
              </div>
            )}

            {/* STEP 2 */}
            {step === 2 && (
              <div className="space-y-6">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-violet-400">
                    <Compass className="h-4 w-4" />
                    <span>Step 2 &bull; Preparation Stage</span>
                  </div>
                  <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                    What is your current preparation level?
                  </h1>
                  <p className={`text-sm ${darkMode ? "text-slate-300" : "text-slate-600"}`}>
                    This helps organize your dashboard overview around where you are today.
                  </p>
                </div>

                <div
                  role="radiogroup"
                  aria-label="Preparation level"
                  className="grid gap-4 sm:grid-cols-2"
                >
                  {PREPARATION_LEVEL_OPTIONS.map((opt) => {
                    const selected = preparationLevel === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => setPreparationLevel(opt.value)}
                        className={`rounded-2xl border p-5 text-left transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 ${
                          selected
                            ? darkMode
                              ? "border-violet-400 bg-gradient-to-br from-indigo-950/90 to-[#191d46] ring-1 ring-violet-400/50"
                              : "border-indigo-500 bg-indigo-50/80 ring-1 ring-indigo-500/40"
                            : darkMode
                            ? "border-slate-800 bg-[#0d142c] hover:border-indigo-500/50"
                            : "border-slate-200 bg-white hover:border-indigo-300"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-base font-extrabold">{opt.label}</span>
                          {selected && (
                            <CheckCircle2 className="h-5 w-5 text-violet-400 shrink-0" />
                          )}
                        </div>
                        <p
                          className={`mt-2 text-xs leading-relaxed ${
                            darkMode ? "text-slate-400" : "text-slate-500"
                          }`}
                        >
                          {opt.description}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* STEP 3 */}
            {step === 3 && (
              <div className="space-y-6">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-violet-400">
                    <Clock className="h-4 w-4" />
                    <span>Step 3 &bull; Daily Study Commitment</span>
                  </div>
                  <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                    How much time can you dedicate daily?
                  </h1>
                  <p className={`text-sm ${darkMode ? "text-slate-300" : "text-slate-600"}`}>
                    Choose a realistic daily practice goal to stay consistent with your streak.
                  </p>
                </div>

                <div
                  role="radiogroup"
                  aria-label="Daily study goal"
                  className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3"
                >
                  {DAILY_STUDY_OPTIONS.map((opt) => {
                    const selected = dailyStudyMinutes === opt.minutes;
                    return (
                      <button
                        key={opt.minutes}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => setDailyStudyMinutes(opt.minutes)}
                        className={`rounded-2xl border p-5 text-left transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 ${
                          selected
                            ? darkMode
                              ? "border-violet-400 bg-gradient-to-br from-indigo-950/90 to-[#191d46] ring-1 ring-violet-400/50"
                              : "border-indigo-500 bg-indigo-50/80 ring-1 ring-indigo-500/40"
                            : darkMode
                            ? "border-slate-800 bg-[#0d142c] hover:border-indigo-500/50"
                            : "border-slate-200 bg-white hover:border-indigo-300"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-lg font-extrabold">{opt.label}</span>
                          {selected && (
                            <CheckCircle2 className="h-5 w-5 text-violet-400 shrink-0" />
                          )}
                        </div>
                        <p
                          className={`mt-1.5 text-xs leading-relaxed ${
                            darkMode ? "text-slate-400" : "text-slate-500"
                          }`}
                        >
                          {opt.description}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* STEP 4 */}
            {step === 4 && (
              <div className="space-y-6">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-violet-400">
                    <Calendar className="h-4 w-4" />
                    <span>Step 4 &bull; Optional Countdown</span>
                  </div>
                  <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                    When is your expected examination date?
                  </h1>
                  <p className={`text-sm ${darkMode ? "text-slate-300" : "text-slate-600"}`}>
                    Optional: add your target attempt date to unlock a live countdown on your
                    dashboard. You can also skip this step.
                  </p>
                </div>

                <div
                  className={`rounded-2xl border p-5 sm:p-6 space-y-4 ${
                    darkMode
                      ? "border-indigo-500/25 bg-[#0d142c]"
                      : "border-slate-200 bg-slate-50"
                  }`}
                >
                  <label
                    htmlFor="onboarding-exam-date"
                    className="block text-xs font-bold uppercase tracking-wider text-indigo-400"
                  >
                    Expected Exam Date (Optional)
                  </label>
                  <div className="flex flex-wrap items-center gap-3">
                    <input
                      id="onboarding-exam-date"
                      type="date"
                      value={targetExamDate}
                      onChange={(e) => setTargetExamDate(e.target.value)}
                      className={`rounded-xl border px-4 py-3 text-sm font-semibold outline-none transition focus:ring-2 ${
                        darkMode
                          ? "border-slate-700 bg-[#111833] text-white focus:border-violet-400 focus:ring-violet-500/25"
                          : "border-slate-200 bg-white text-slate-900 focus:border-indigo-500 focus:ring-indigo-500/20"
                      }`}
                    />
                    {targetExamDate && (
                      <button
                        type="button"
                        onClick={() => setTargetExamDate("")}
                        className={`rounded-xl border px-3.5 py-2.5 text-xs font-bold cursor-pointer ${
                          darkMode
                            ? "border-slate-700 text-slate-300 hover:bg-slate-800"
                            : "border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                        }`}
                      >
                        Clear Date
                      </button>
                    )}
                  </div>

                  <div
                    className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold ${
                      daysRemaining === null
                        ? darkMode
                          ? "border-slate-800 bg-[#111833] text-slate-400"
                          : "border-slate-200 bg-white text-slate-500"
                        : darkMode
                        ? "border-amber-500/35 bg-amber-500/15 text-amber-300"
                        : "border-amber-200 bg-amber-50 text-amber-800"
                    }`}
                  >
                    <Clock className="h-4 w-4" />
                    <span>
                      {daysRemaining === null
                        ? "No countdown date selected yet"
                        : daysRemaining > 0
                        ? `${daysRemaining} ${daysRemaining === 1 ? "day" : "days"} remaining until your target exam`
                        : daysRemaining === 0
                        ? "Selected date is today!"
                        : `Selected date was ${Math.abs(daysRemaining)} days ago`}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* STEP 5 */}
            {step === 5 && (
              <div className="space-y-6">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-violet-400">
                    <Languages className="h-4 w-4" />
                    <span>Step 5 &bull; Language &amp; Summary</span>
                  </div>
                  <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                    Preferred study language &amp; review
                  </h1>
                  <p className={`text-sm ${darkMode ? "text-slate-300" : "text-slate-600"}`}>
                    Select your preferred study language and review your preparation plan.
                  </p>
                </div>

                <div
                  role="radiogroup"
                  aria-label="Preferred study language"
                  className="grid gap-3.5 sm:grid-cols-3"
                >
                  {PREFERRED_LANGUAGE_OPTIONS.map((opt) => {
                    const selected = preferredLanguage === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => setPreferredLanguage(opt.value)}
                        className={`rounded-2xl border p-4 text-left transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 ${
                          selected
                            ? darkMode
                              ? "border-violet-400 bg-gradient-to-br from-indigo-950/90 to-[#191d46] ring-1 ring-violet-400/50"
                              : "border-indigo-500 bg-indigo-50/80 ring-1 ring-indigo-500/40"
                            : darkMode
                            ? "border-slate-800 bg-[#0d142c] hover:border-indigo-500/50"
                            : "border-slate-200 bg-white hover:border-indigo-300"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-base font-extrabold">{opt.label}</span>
                          {selected && (
                            <CheckCircle2 className="h-4 w-4 text-violet-400 shrink-0" />
                          )}
                        </div>
                        <p
                          className={`mt-1.5 text-xs leading-relaxed ${
                            darkMode ? "text-slate-400" : "text-slate-500"
                          }`}
                        >
                          {opt.description}
                        </p>
                      </button>
                    );
                  })}
                </div>

                <p className={`text-xs ${darkMode ? "text-slate-400" : "text-slate-500"}`}>
                  Note: Your language preference is saved on your profile. Examination papers
                  are presented in their published test language.
                </p>

                {/* Completion Summary */}
                <div
                  className={`rounded-2xl border p-5 space-y-4 ${
                    darkMode
                      ? "border-indigo-500/30 bg-[#0d142c]"
                      : "border-indigo-100 bg-indigo-50/40"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-violet-400" />
                    <h2 className="text-sm font-extrabold uppercase tracking-wider">
                      Your Preparation Summary
                    </h2>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <SummaryItem
                      darkMode={darkMode}
                      label="Primary Target Exam"
                      value={primaryExamName}
                      subValue={
                        selectedSlugs.length > 1
                          ? `+${selectedSlugs.length - 1} additional exam(s): ${selectedSlugs
                              .slice(1)
                              .map((s) => examBySlug.get(s)?.displayName || s)
                              .join(", ")}`
                          : undefined
                      }
                      onEdit={() => setStep(1)}
                    />
                    <SummaryItem
                      darkMode={darkMode}
                      label="Preparation Level"
                      value={formatPreparationLevelLabel(preparationLevel)}
                      onEdit={() => setStep(2)}
                    />
                    <SummaryItem
                      darkMode={darkMode}
                      label="Daily Study Goal"
                      value={formatStudyDurationLabel(dailyStudyMinutes)}
                      onEdit={() => setStep(3)}
                    />
                    <SummaryItem
                      darkMode={darkMode}
                      label="Target Exam Date"
                      value={targetExamDate || "Skipped (Not set)"}
                      subValue={
                        daysRemaining !== null && daysRemaining >= 0
                          ? `${daysRemaining} days remaining`
                          : undefined
                      }
                      onEdit={() => setStep(4)}
                    />
                    <SummaryItem
                      darkMode={darkMode}
                      label="Preferred Language"
                      value={preferredLanguage}
                    />
                  </div>
                </div>
              </div>
            )}
          </section>
        </div>

        {/* Persistent Footer Navigation Bar */}
        <footer
          className={`mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4 ${
            darkMode
              ? "border-indigo-500/20 bg-[#111833]"
              : "border-slate-200 bg-white shadow-xs"
          }`}
        >
          <div>
            {step > 1 ? (
              <button
                type="button"
                onClick={handleBack}
                disabled={saving}
                className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-bold transition-colors cursor-pointer disabled:opacity-50 ${
                  darkMode
                    ? "border-slate-700 bg-[#0d142c] text-slate-200 hover:border-indigo-400/50"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Back</span>
              </button>
            ) : (
              <span className={`text-xs font-medium ${darkMode ? "text-slate-400" : "text-slate-500"}`}>
                <BookOpen className="inline h-3.5 w-3.5 mr-1" />
                Progress saves automatically as you advance
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {step < 5 && (
              <button
                type="button"
                onClick={handleSkipCurrentStep}
                disabled={saving}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-4 py-2.5 text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                  darkMode
                    ? "border-slate-700 text-slate-300 hover:bg-slate-800"
                    : "border-slate-200 text-slate-600 hover:bg-slate-50"
                }`}
              >
                <SkipForward className="h-4 w-4" />
                <span>Skip this step</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleContinue}
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 via-violet-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 px-6 py-2.5 text-sm font-bold text-white shadow-lg shadow-indigo-600/25 transition-all cursor-pointer disabled:opacity-60"
            >
              {saving ? (
                <>
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  <span>Saving...</span>
                </>
              ) : step === 5 ? (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  <span>
                    {isEditMode || alreadyCompleted
                      ? "Save Preferences & Return"
                      : "Complete Setup & Go to Dashboard"}
                  </span>
                </>
              ) : (
                <>
                  <span>Continue</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </div>
        </footer>
      </main>
    </div>
  );
}

function SummaryItem({
  darkMode,
  label,
  value,
  subValue,
  onEdit,
}: {
  darkMode: boolean;
  label: string;
  value: string;
  subValue?: string;
  onEdit?: () => void;
}) {
  return (
    <div
      className={`rounded-xl border p-3.5 flex items-start justify-between gap-3 ${
        darkMode ? "border-slate-800 bg-[#111833]" : "border-slate-200 bg-white"
      }`}
    >
      <div className="min-w-0">
        <p className={`text-[11px] font-bold uppercase tracking-wider ${darkMode ? "text-slate-400" : "text-slate-500"}`}>
          {label}
        </p>
        <p className="mt-1 text-sm font-extrabold truncate">{value}</p>
        {subValue && (
          <p className={`mt-0.5 text-xs ${darkMode ? "text-indigo-300" : "text-indigo-600"}`}>
            {subValue}
          </p>
        )}
      </div>
      {onEdit && (
        <button
          type="button"
          onClick={onEdit}
          className={`shrink-0 text-xs font-bold cursor-pointer hover:underline ${
            darkMode ? "text-violet-300" : "text-indigo-600"
          }`}
        >
          Edit
        </button>
      )}
    </div>
  );
}
