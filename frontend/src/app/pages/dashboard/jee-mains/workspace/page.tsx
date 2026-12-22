"use client";

import React, { useEffect, useRef, useState, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { Bookmark, BookmarkCheck } from "lucide-react";
import { getApiBaseUrl } from "../../../../../lib/apiConfig";
import { getSafeImageSrc } from "../../../../../lib/apiClient";
import {
  bookmarkQuestion,
  fetchSavedQuestions,
  unbookmarkQuestion,
} from "../../../../../lib/studentApi";
import { useTest } from "../../../../context/TestContext";
import { LatexRenderer } from "../../../../components/LatexRenderer";

function TestWorkspacePageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const shiftId = searchParams.get("shiftId") || "";
  const name = searchParams.get("name") || "ExamHunt Paper";
  const year = parseInt(searchParams.get("year") || "2026", 10);
  const returnToParam = searchParams.get("returnTo") || "";
  const safeReturnTo = returnToParam.startsWith("/pages/dashboard")
    ? returnToParam
    : "";

  const {
    questions,
    currentQuestionIndex,
    setCurrentQuestionIndex,
    answers,
    markedForReview,
    visitedMap,
    selectOption,
    clearResponse,
    toggleMarkForReview,
    markVisited,
    saveAndNext,
    examTimeLeft,
    questionTimers,
    setQuestionTimers,
    isFullscreen,
    setIsFullscreen,
    submitFinalExam,
    loading,
    error: loadError,
    saveStatus,
    isSessionInitialized,
    isSessionRestored,
    isSessionExpired,
    submittedAttemptId,
    loadShift,
    isExamActive,
    setIsExamActive,
  } = useTest();

  const [selectedSubject, setSelectedSubject] = useState<string>("Physics");
  const [showSubmitModal, setShowSubmitModal] = useState<boolean>(false);
  const [showExitModal, setShowExitModal] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string>("");

  // Proctoring states
  const [violationsCount, setViolationsCount] = useState<number>(0);
  const [showViolationModal, setShowViolationModal] = useState<boolean>(false);
  const [violationReason, setViolationReason] = useState<string>("");
  const [showAutoSubmitModal, setShowAutoSubmitModal] = useState<boolean>(false);
  const [autoSubmitReason, setAutoSubmitReason] = useState<string>("");

  // Pre-check states
  const [showPreCheck, setShowPreCheck] = useState<boolean>(true);
  const [internetStatus, setInternetStatus] = useState<
    "checking" | "connected" | "limited" | "disconnected"
  >("checking");
  const [extensionStatus, setExtensionStatus] = useState<
    "checking" | "clean" | "warning"
  >("checking");
  const [detectedExts, setDetectedExts] = useState<string[]>([]);
  const [savedIds, setSavedIds] = useState<Record<string, boolean>>({});
  const [bookmarkBusy, setBookmarkBusy] = useState<boolean>(false);

  useEffect(() => {
    fetchSavedQuestions()
      .then((res) => {
        const map: Record<string, boolean> = {};
        (res.savedQuestionIds || []).forEach((id) => {
          map[id] = true;
        });
        setSavedIds(map);
      })
      .catch(() => {});
  }, []);

  const handleToggleQuestionBookmark = async (questionId: string) => {
    if (bookmarkBusy) return;
    setBookmarkBusy(true);
    try {
      if (savedIds[questionId]) {
        await unbookmarkQuestion(questionId);
        setSavedIds((prev) => {
          const next = { ...prev };
          delete next[questionId];
          return next;
        });
      } else {
        await bookmarkQuestion(questionId);
        setSavedIds((prev) => ({ ...prev, [questionId]: true }));
      }
    } catch (err) {
      console.warn("Bookmark toggle error:", err);
    } finally {
      setBookmarkBusy(false);
    }
  };

  const autoSubmittedRef = useRef<boolean>(false);

  const handleFinalSubmit = async (isAuto = false, reasonText = "") => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    setSubmitError("");
    if (isAuto && reasonText) {
      setAutoSubmitReason(reasonText);
      setShowAutoSubmitModal(true);
    }

    try {
      const resData = await submitFinalExam();
      if (document.fullscreenElement) {
        await document.exitFullscreen().catch(() => {});
      }
      if (resData?.attemptId) {
        const resultParams = new URLSearchParams({
          attemptId: resData.attemptId,
        });
        if (safeReturnTo) {
          resultParams.set("returnTo", safeReturnTo);
        }
        router.push(`/pages/dashboard/jee-mains/result?${resultParams.toString()}`);
      } else {
        router.push(safeReturnTo || "/pages/dashboard/jee-mains?type=mains");
      }
    } catch (err: any) {
      console.error("Failed to submit exam:", err);
      const errMsg =
        err instanceof Error
          ? err.message
          : "Failed to submit exam. Please try again.";
      setSubmitError(errMsg);
      setShowAutoSubmitModal(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  const runPreChecks = async () => {
    setInternetStatus("checking");
    setExtensionStatus("checking");

    const online = navigator.onLine;
    let pingOk = false;
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3000);
      const res = await fetch(`${getApiBaseUrl()}/health`, {
        method: "GET",
        signal: controller.signal,
      });
      clearTimeout(timeoutId);
      if (res.ok) pingOk = true;
    } catch {
      pingOk = false;
    }
    setInternetStatus(
      online && pingOk ? "connected" : online ? "limited" : "disconnected"
    );

    const detectedExtensions: string[] = [];
    if (typeof document !== "undefined") {
      const scripts = Array.from(document.querySelectorAll("script"));
      const hasExtensionUrl = (src: string) =>
        src &&
        (src.includes("chrome-extension://") ||
          src.includes("moz-extension://"));

      scripts.forEach((s) => {
        if (hasExtensionUrl(s.src)) detectedExtensions.push("Script Injector");
      });

      if (
        document.querySelector("grammarly-extension") ||
        document.querySelector("[data-gr-ext-installed]")
      ) {
        detectedExtensions.push("Grammarly");
      }

      if (document.documentElement.querySelector('style[class*="darkreader"]')) {
        detectedExtensions.push("DarkReader");
      }
    }

    setDetectedExts(detectedExtensions);
    setExtensionStatus(detectedExtensions.length > 0 ? "warning" : "clean");
  };

  // 1. Load shift questions & restore snapshot on mount
  useEffect(() => {
    if (shiftId) {
      autoSubmittedRef.current = false;
      loadShift(shiftId, name, year);
    }
  }, [shiftId]);

  // Skip pre-check if session was restored after a browser refresh
  useEffect(() => {
    if (isSessionRestored) {
      setShowPreCheck(false);
    }
  }, [isSessionRestored]);

  // Redirect directly to scorecard if this session was already submitted
  useEffect(() => {
    if (submittedAttemptId) {
      router.push(
        `/pages/dashboard/jee-mains/result?attemptId=${encodeURIComponent(
          submittedAttemptId
        )}`
      );
    }
  }, [submittedAttemptId, router]);

  useEffect(() => {
    if (questions.length > 0 && isSessionInitialized && !isExamActive && !isSessionRestored) {
      runPreChecks();
    }
  }, [questions, isSessionInitialized, isExamActive, isSessionRestored]);

  // Fullscreen & proctoring restrictions
  useEffect(() => {
    const handleFullscreenChange = () => {
      const isCurrentlyFullscreen = !!document.fullscreenElement;
      setIsFullscreen(isCurrentlyFullscreen);

      if (
        isExamActive &&
        !isCurrentlyFullscreen &&
        !showSubmitModal &&
        !showExitModal &&
        !isSubmitting &&
        violationsCount < 5
      ) {
        setViolationsCount((prev) => prev + 1);
        setViolationReason("Exited fullscreen mode");
        setShowViolationModal(true);
      }
    };
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
    };
  }, [
    isExamActive,
    showSubmitModal,
    showExitModal,
    isSubmitting,
    violationsCount,
    setIsFullscreen,
  ]);

  useEffect(() => {
    if (!isExamActive || violationsCount >= 5) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (violationsCount >= 5) return;
      const isCopy = (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "c";
      const isPaste = (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "v";
      const isCut = (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "x";
      const isPrintScreen = e.key === "PrintScreen" || e.keyCode === 44;

      if (isCopy || isPaste || isCut || isPrintScreen) {
        e.preventDefault();
        setViolationsCount((prev) => prev + 1);
        setViolationReason("Attempted restricted clipboard/screenshot shortcut");
        setShowViolationModal(true);
      }
    };

    const handleContextMenu = (e: MouseEvent) => {
      if (violationsCount >= 5) return;
      e.preventDefault();
      setViolationsCount((prev) => prev + 1);
      setViolationReason("Attempted right-click (Context Menu)");
      setShowViolationModal(true);
    };

    const handleBlur = () => {
      if (violationsCount >= 5 || isSubmitting || showSubmitModal || showExitModal)
        return;
      setViolationsCount((prev) => prev + 1);
      setViolationReason("Window focus lost");
      setShowViolationModal(true);
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("contextmenu", handleContextMenu);
    window.addEventListener("blur", handleBlur);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("contextmenu", handleContextMenu);
      window.removeEventListener("blur", handleBlur);
    };
  }, [isExamActive, violationsCount, isSubmitting, showSubmitModal, showExitModal]);

  useEffect(() => {
    if (
      isExamActive &&
      violationsCount >= 5 &&
      !autoSubmittedRef.current &&
      !isSubmitting
    ) {
      autoSubmittedRef.current = true;
      handleFinalSubmit(true, "Maximum security violations (5/5) reached.");
    }
  }, [violationsCount, isExamActive, isSubmitting]);

  // Auto-submit automatically when countdown expires
  useEffect(() => {
    if (
      isExamActive &&
      (examTimeLeft <= 0 || isSessionExpired) &&
      !autoSubmittedRef.current &&
      !isSubmitting
    ) {
      autoSubmittedRef.current = true;
      handleFinalSubmit(true, "Examination time expired.");
    }
  }, [examTimeLeft, isSessionExpired, isExamActive, isSubmitting]);

  // Sync subject tab & mark visited on question change
  useEffect(() => {
    if (questions.length > 0 && questions[currentQuestionIndex]) {
      const activeQ = questions[currentQuestionIndex];
      if (activeQ.subject !== selectedSubject) {
        setSelectedSubject(activeQ.subject);
      }
      if (isExamActive) {
        markVisited(activeQ.id);
      }
    }
  }, [currentQuestionIndex, questions, isExamActive]);

  // Per-question elapsed timer
  useEffect(() => {
    if (
      questions.length === 0 ||
      loading ||
      examTimeLeft <= 0 ||
      !isExamActive ||
      isSubmitting
    )
      return;

    const interval = setInterval(() => {
      if (questions[currentQuestionIndex]) {
        const qId = questions[currentQuestionIndex].id;
        setQuestionTimers((prev) => ({
          ...prev,
          [qId]: (prev[qId] || 0) + 1,
        }));
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [currentQuestionIndex, questions, loading, examTimeLeft, isExamActive, isSubmitting]);

  const handleResumeFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    }
    setShowViolationModal(false);
  };

  const startExamAndEnableFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    }
    setIsExamActive(true);
    setShowPreCheck(false);
    if (questions[0]) {
      markVisited(questions[0].id);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-900 flex flex-col items-center justify-center text-white">
        <div className="animate-spin rounded-full h-14 w-14 border-t-4 border-b-4 border-blue-500 mb-4" />
        <p className="text-base font-semibold tracking-wider">
          Loading Examination Workspace...
        </p>
      </div>
    );
  }

  if (!shiftId || questions.length === 0) {
    return (
      <div className="min-h-screen bg-slate-900 flex flex-col items-center justify-center text-white p-6 text-center">
        <h2 className="text-2xl font-bold text-amber-400 mb-2">
          Paper not available yet.
        </h2>
        <p className="text-gray-400 mb-6 max-w-md text-sm">
          {loadError ||
            "No questions are currently available for this paper in the database."}
        </p>
        <button
          onClick={() => router.push("/pages/dashboard/jee-mains?type=mains")}
          className="bg-blue-600 hover:bg-blue-500 text-white font-bold py-2.5 px-6 rounded-xl transition cursor-pointer"
        >
          Return to JEE Mains Workspace
        </button>
      </div>
    );
  }

  if (!isSessionInitialized) {
    const instrParams = new URLSearchParams({
      shiftId,
      shift: name,
      year: String(year),
    });
    return (
      <div className="min-h-screen bg-slate-900 flex flex-col items-center justify-center text-white p-6 text-center">
        <h2 className="text-2xl font-bold text-indigo-400 mb-2">
          Start Examination from Instructions
        </h2>
        <p className="text-slate-300 mb-6 max-w-md text-sm">
          To start a timed server-verified attempt, please review the paper instructions and confirm your examination start first.
        </p>
        <button
          onClick={() =>
            router.push(
              `/pages/dashboard/jee-mains/instructions?${instrParams.toString()}`
            )
          }
          className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-3 px-6 rounded-xl transition cursor-pointer"
        >
          Go to Exam Instructions
        </button>
      </div>
    );
  }

  if (showPreCheck) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans select-none items-center justify-center p-6">
        <div className="max-w-2xl w-full bg-slate-900 border border-slate-800 rounded-2xl p-8 shadow-2xl space-y-8">
          <div className="text-center space-y-2">
            <h1 className="text-2xl font-black tracking-wide text-slate-100 uppercase">
              System Readiness Check
            </h1>
            <p className="text-sm text-slate-400">
              Your timed session is initialized. Complete the system readiness check to enter the test screen.
            </p>
          </div>

          <div className="space-y-4">
            <div className="bg-slate-950/60 border border-slate-800 p-4 rounded-xl flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-200">
                  Server &amp; Internet Connectivity
                </h3>
                <p className="text-xs text-slate-500">
                  {internetStatus === "checking" && "Checking backend connectivity..."}
                  {internetStatus === "connected" && "Connected to ExamHunt backend."}
                  {internetStatus === "limited" && "Network online; slow backend ping."}
                  {internetStatus === "disconnected" && "No internet connection detected."}
                </p>
              </div>
              <span
                className={`text-xs font-bold px-2.5 py-1 rounded-full ${
                  internetStatus === "connected"
                    ? "bg-emerald-500/10 text-emerald-400"
                    : internetStatus === "checking"
                    ? "bg-slate-800 text-slate-400"
                    : "bg-amber-500/10 text-amber-400"
                }`}
              >
                {internetStatus === "connected"
                  ? "Passed"
                  : internetStatus === "checking"
                  ? "Checking..."
                  : internetStatus}
              </span>
            </div>

            <div className="bg-slate-950/60 border border-slate-800 p-4 rounded-xl flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-200">
                  Browser Integrity (Extensions)
                </h3>
                <p className="text-xs text-slate-500">
                  {extensionStatus === "clean"
                    ? "No interfering extension styles detected."
                    : extensionStatus === "checking"
                    ? "Scanning..."
                    : `Detected: ${detectedExts.join(", ")}`}
                </p>
              </div>
              <span
                className={`text-xs font-bold px-2.5 py-1 rounded-full ${
                  extensionStatus === "clean"
                    ? "bg-emerald-500/10 text-emerald-400"
                    : "bg-amber-500/10 text-amber-400"
                }`}
              >
                {extensionStatus === "clean" ? "Passed" : extensionStatus}
              </span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-4 border-t border-slate-800">
            <button
              onClick={runPreChecks}
              disabled={internetStatus === "checking"}
              className="flex-1 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-300 font-semibold py-3 px-4 rounded-xl border border-slate-700 transition cursor-pointer"
            >
              Refresh Checks
            </button>
            <button
              onClick={startExamAndEnableFullscreen}
              disabled={internetStatus === "disconnected"}
              className="flex-[2] bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-bold py-3 px-6 rounded-xl shadow-lg shadow-indigo-600/20 transition cursor-pointer"
            >
              Proceed &amp; Enter Examination &rarr;
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Palette & summary computations (5 states)
  const subjects = Array.from(new Set(questions.map((q) => q.subject)));
  const subjectQuestions = questions.filter(
    (q) => q.subject === selectedSubject
  );
  const activeQuestion = questions[currentQuestionIndex];
  const currentSubjectPos =
    subjectQuestions.findIndex((q) => q.id === activeQuestion.id) + 1;

  const getQuestionState = (qId: string) => {
    const isAnswered = Boolean(answers[qId] && answers[qId].trim() !== "");
    const isMarked = Boolean(markedForReview[qId]);
    const isVisited = Boolean(visitedMap[qId]);

    if (isAnswered && isMarked) return "answered_marked";
    if (isAnswered) return "answered";
    if (isMarked) return "marked";
    if (isVisited) return "not_answered";
    return "not_visited";
  };

  const globalCounts = {
    answered: 0,
    notAnswered: 0,
    marked: 0,
    answeredMarked: 0,
    notVisited: 0,
  };

  questions.forEach((q) => {
    const st = getQuestionState(q.id);
    if (st === "answered") globalCounts.answered++;
    else if (st === "not_answered") globalCounts.notAnswered++;
    else if (st === "marked") globalCounts.marked++;
    else if (st === "answered_marked") globalCounts.answeredMarked++;
    else globalCounts.notVisited++;
  });

  const totalAnsweredForSubmit =
    globalCounts.answered + globalCounts.answeredMarked;
  const totalUnansweredForSubmit =
    questions.length - totalAnsweredForSubmit;
  const totalMarkedForSubmit =
    globalCounts.marked + globalCounts.answeredMarked;

  const formatTime = (seconds: number) => {
    const safe = Math.max(0, seconds);
    const hrs = Math.floor(safe / 3600);
    const mins = Math.floor((safe % 3600) / 60);
    const secs = safe % 60;
    return `${hrs.toString().padStart(2, "0")}:${mins
      .toString()
      .padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  const handleToggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
    }
  };

  const handleSubjectTabClick = (sub: string) => {
    setSelectedSubject(sub);
    const firstIndex = questions.findIndex((q) => q.subject === sub);
    if (firstIndex !== -1) {
      setCurrentQuestionIndex(firstIndex);
    }
  };

  const handleGridQuestionClick = (qId: string) => {
    const globalIdx = questions.findIndex((item) => item.id === qId);
    if (globalIdx !== -1) {
      setCurrentQuestionIndex(globalIdx);
    }
  };

  const handlePrevQuestion = () => {
    if (currentQuestionIndex > 0) {
      setCurrentQuestionIndex(currentQuestionIndex - 1);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans select-none">
      {/* Top Navbar */}
      <header className="bg-slate-900 border-b border-slate-800 px-4 sm:px-6 py-3 flex flex-wrap justify-between items-center gap-3 shrink-0">
        <div className="min-w-0">
          <div className="flex items-center space-x-3">
            <button
              type="button"
              onClick={() => setShowExitModal(true)}
              className="text-slate-400 hover:text-white transition text-xs font-semibold uppercase tracking-wider cursor-pointer"
            >
              &larr; Exit Exam
            </button>
            <span className="text-slate-700">|</span>
            <span className="bg-indigo-500/10 text-indigo-400 text-xs font-bold px-2 py-0.5 rounded border border-indigo-500/20">
              {year} Attempt
            </span>
            <span
              className={`text-[11px] font-semibold px-2 py-0.5 rounded ${
                saveStatus === "saving"
                  ? "bg-amber-500/10 text-amber-400"
                  : saveStatus === "offline"
                  ? "bg-orange-500/10 text-orange-400"
                  : saveStatus === "error"
                  ? "bg-rose-500/10 text-rose-400"
                  : "bg-emerald-500/10 text-emerald-400"
              }`}
            >
              {saveStatus === "saving"
                ? "Saving..."
                : saveStatus === "offline"
                ? "Offline (queued)"
                : saveStatus === "error"
                ? "Sync warning"
                : "Auto-saved"}
            </span>
          </div>
          <h1 className="text-base sm:text-lg font-bold text-slate-100 mt-1 truncate">
            {name}
          </h1>
        </div>

        <div className="flex items-center gap-3 sm:gap-5">
          <div className="bg-slate-950/90 border border-slate-800 px-3 sm:px-4 py-2 rounded-xl flex items-center space-x-2.5">
            <span className="text-slate-400 text-[11px] font-semibold uppercase tracking-wider hidden sm:inline">
              Time Left:
            </span>
            <span
              data-testid="exam-countdown-timer"
              className={`font-mono text-lg sm:text-xl font-bold tracking-widest ${
                examTimeLeft < 300
                  ? "text-red-500 animate-pulse"
                  : "text-emerald-400"
              }`}
            >
              {formatTime(examTimeLeft)}
            </span>
          </div>

          {!isFullscreen && (
            <button
              type="button"
              onClick={handleToggleFullscreen}
              className="hidden sm:inline-flex p-2.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 hover:text-white rounded-lg transition cursor-pointer"
              title="Toggle Fullscreen"
            >
              <svg
                className="w-5 h-5"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M4 8V4m0 0h4M4 4l5 5m11-5h-4m4 0v4m0-4l-5 5M4 20v-4m0 4h4m-4 0l5-5m11 5l-5-5m5 5v-4m0 4h-4"
                />
              </svg>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setSubmitError("");
              setShowSubmitModal(true);
            }}
            className="bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-500 hover:to-rose-500 text-white font-bold py-2 px-4 sm:px-6 rounded-lg shadow-lg transition cursor-pointer text-sm"
          >
            Submit Exam
          </button>
        </div>
      </header>

      {/* Responsive Workspace Split */}
      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden w-full">
        {/* Main Question Area */}
        <main className="flex-1 flex flex-col bg-slate-950 lg:border-r border-slate-900 min-w-0">
          {/* Subject Tabs */}
          <div className="bg-slate-900/50 border-b border-slate-900 px-4 sm:px-6 py-2.5 flex flex-wrap gap-2 shrink-0">
            {subjects.map((sub) => {
              const isActive = selectedSubject === sub;
              return (
                <button
                  key={sub}
                  type="button"
                  onClick={() => handleSubjectTabClick(sub)}
                  className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-bold tracking-wide uppercase transition cursor-pointer ${
                    isActive
                      ? "bg-indigo-600 text-white shadow-lg shadow-indigo-600/10"
                      : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/40"
                  }`}
                >
                  {sub === "Math" ? "Mathematics" : sub}
                </button>
              );
            })}
          </div>

          {/* Question Content */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-8 space-y-6">
            <div className="max-w-4xl mx-auto space-y-6">
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 sm:p-6 shadow-md">
                <div className="flex flex-wrap justify-between items-center gap-2 border-b border-slate-800 pb-3 mb-4">
                  <div className="flex items-center gap-2.5">
                    <span className="text-indigo-400 font-bold text-sm tracking-wide uppercase">
                      Question {currentQuestionIndex + 1} of {questions.length}
                    </span>
                    <span className="text-xs text-slate-500">
                      ({selectedSubject} #{currentSubjectPos})
                    </span>
                    {markedForReview[activeQuestion.id] && (
                      <span className="rounded-full bg-violet-500/15 border border-violet-500/30 px-2.5 py-0.5 text-[11px] font-bold text-violet-300">
                        Marked for Review
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400">
                    <button
                      type="button"
                      disabled={bookmarkBusy}
                      onClick={() => handleToggleQuestionBookmark(activeQuestion.id)}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                        savedIds[activeQuestion.id]
                          ? "border-amber-500/40 bg-amber-500/15 text-amber-300"
                          : "border-slate-700 bg-slate-800/60 text-slate-300 hover:border-indigo-500/40 hover:text-white"
                      }`}
                    >
                      {savedIds[activeQuestion.id] ? (
                        <BookmarkCheck className="h-3.5 w-3.5" />
                      ) : (
                        <Bookmark className="h-3.5 w-3.5" />
                      )}
                      <span>{savedIds[activeQuestion.id] ? "Saved" : "Bookmark"}</span>
                    </button>
                    <span>
                      Marks:{" "}
                      <strong className="text-emerald-400">
                        +{activeQuestion.positiveMarks ?? 4}
                      </strong>{" "}
                      /{" "}
                      <strong className="text-red-400">
                        {activeQuestion.negativeMarks ?? -1}
                      </strong>
                    </span>
                    <span>&bull;</span>
                    <span>
                      Time:{" "}
                      <strong className="text-slate-200">
                        {questionTimers[activeQuestion.id] || 0}s
                      </strong>
                    </span>
                  </div>
                </div>

                <div className="text-slate-100 text-base leading-relaxed whitespace-pre-line">
                  <LatexRenderer text={activeQuestion.questionText} />
                </div>

                {(() => {
                  const normalizedImage =
                    activeQuestion.imageUrl &&
                    !activeQuestion.imageUrl.startsWith("http") &&
                    !activeQuestion.imageUrl.startsWith("/")
                      ? `/${activeQuestion.imageUrl}`
                      : activeQuestion.imageUrl;
                  const safeImg = getSafeImageSrc(normalizedImage, true);
                  if (!safeImg) return null;
                  return (
                    <div className="mt-4 border border-slate-800 rounded-lg p-4 bg-slate-950 flex justify-center">
                      <img
                        src={safeImg}
                        alt="Question Diagram"
                        className="max-h-72 object-contain"
                      />
                    </div>
                  );
                })()}
              </div>

              {/* Options or Numerical */}
              {(() => {
                const getNumericVal = (str?: string | null) => {
                  if (!str) return "";
                  const match = str
                    .toString()
                    .match(/\(?[1-4]?\)?\s*(-?\d+(\.\d+)?)/);
                  return match ? match[1] : str.toString().trim();
                };

                const isNumerical =
                  !activeQuestion.optionA ||
                  !activeQuestion.optionB ||
                  !activeQuestion.optionC ||
                  !activeQuestion.optionD ||
                  getNumericVal(activeQuestion.optionA) ===
                    getNumericVal(activeQuestion.optionB);

                if (isNumerical) {
                  return (
                    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
                      <label className="text-sm font-bold text-indigo-300 uppercase tracking-wider block">
                        Numerical Answer Input
                      </label>
                      <input
                        type="text"
                        value={answers[activeQuestion.id] || ""}
                        onChange={(e) =>
                          selectOption(activeQuestion.id, e.target.value)
                        }
                        placeholder="Enter numerical response..."
                        className="w-full sm:w-80 bg-slate-950 border border-slate-700 focus:border-indigo-500 rounded-xl px-4 py-3 text-slate-100 text-lg font-mono outline-none transition"
                      />
                    </div>
                  );
                }

                return (
                  <div className="space-y-3">
                    {[
                      { key: "A", value: activeQuestion.optionA },
                      { key: "B", value: activeQuestion.optionB },
                      { key: "C", value: activeQuestion.optionC },
                      { key: "D", value: activeQuestion.optionD },
                    ].map((opt) => {
                      const isSelected = answers[activeQuestion.id] === opt.key;
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => selectOption(activeQuestion.id, opt.key)}
                          className={`w-full text-left group flex items-center p-4 rounded-xl border cursor-pointer transition-all duration-150 ${
                            isSelected
                              ? "bg-indigo-950/50 border-indigo-500 shadow-md"
                              : "bg-slate-900 border-slate-800 hover:border-slate-700"
                          }`}
                        >
                          <span
                            className={`h-8 w-8 rounded-lg font-bold flex items-center justify-center mr-4 shrink-0 transition ${
                              isSelected
                                ? "bg-indigo-600 text-white"
                                : "bg-slate-950 text-slate-400 group-hover:bg-slate-800 group-hover:text-slate-200"
                            }`}
                          >
                            {opt.key}
                          </span>
                          <div
                            className={`text-sm ${
                              isSelected
                                ? "text-indigo-100 font-semibold"
                                : "text-slate-300"
                            }`}
                          >
                            <LatexRenderer text={opt.value} />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                );
              })()}
            </div>
          </div>

          {/* Action Footer */}
          <footer className="bg-slate-900 border-t border-slate-800 px-4 sm:px-6 py-3.5 flex flex-wrap justify-between items-center gap-2.5 shrink-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handlePrevQuestion}
                disabled={currentQuestionIndex === 0}
                className="px-4 py-2.5 border border-slate-700 text-slate-300 hover:text-white hover:bg-slate-800 disabled:opacity-30 disabled:pointer-events-none rounded-lg text-xs sm:text-sm font-semibold transition cursor-pointer"
              >
                &larr; Previous
              </button>

              <button
                type="button"
                onClick={() => clearResponse(activeQuestion.id)}
                disabled={!answers[activeQuestion.id]}
                className="px-4 py-2.5 border border-red-500/30 text-red-400 hover:bg-red-500/10 disabled:opacity-30 disabled:pointer-events-none rounded-lg text-xs sm:text-sm font-semibold transition cursor-pointer"
              >
                Clear Response
              </button>

              <button
                type="button"
                onClick={() => toggleMarkForReview(activeQuestion.id)}
                className={`px-4 py-2.5 border rounded-lg text-xs sm:text-sm font-semibold transition cursor-pointer ${
                  markedForReview[activeQuestion.id]
                    ? "bg-violet-600 border-violet-500 text-white"
                    : "border-violet-500/30 text-violet-300 hover:bg-violet-500/10"
                }`}
              >
                {markedForReview[activeQuestion.id]
                  ? "Unmark Review"
                  : "Mark for Review"}
              </button>
            </div>

            <button
              type="button"
              onClick={saveAndNext}
              disabled={currentQuestionIndex >= questions.length - 1}
              className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white disabled:opacity-40 disabled:pointer-events-none rounded-lg text-xs sm:text-sm font-bold shadow-md transition cursor-pointer"
            >
              Save &amp; Next &rarr;
            </button>
          </footer>
        </main>

        {/* Right Side Panel: 5-State Question Palette */}
        <aside className="w-full lg:w-80 shrink-0 bg-slate-900 border-t lg:border-t-0 border-slate-800 flex flex-col">
          {/* 5-State Counters & Legend */}
          <div className="p-4 sm:p-5 border-b border-slate-800 space-y-3">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
              Question Palette Status
            </h3>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="flex items-center gap-2 bg-slate-950/70 px-2.5 py-2 rounded-lg border border-slate-800">
                <span className="h-3 w-3 rounded bg-emerald-600 shrink-0" />
                <span className="text-slate-300 truncate">Answered</span>
                <strong className="ml-auto text-emerald-400">
                  {globalCounts.answered}
                </strong>
              </div>

              <div className="flex items-center gap-2 bg-slate-950/70 px-2.5 py-2 rounded-lg border border-slate-800">
                <span className="h-3 w-3 rounded bg-rose-600 shrink-0" />
                <span className="text-slate-300 truncate">Not Answered</span>
                <strong className="ml-auto text-rose-400">
                  {globalCounts.notAnswered}
                </strong>
              </div>

              <div className="flex items-center gap-2 bg-slate-950/70 px-2.5 py-2 rounded-lg border border-slate-800">
                <span className="h-3 w-3 rounded bg-violet-600 shrink-0" />
                <span className="text-slate-300 truncate">Marked</span>
                <strong className="ml-auto text-violet-400">
                  {globalCounts.marked}
                </strong>
              </div>

              <div className="flex items-center gap-2 bg-slate-950/70 px-2.5 py-2 rounded-lg border border-slate-800">
                <span className="relative h-3 w-3 rounded bg-violet-600 shrink-0">
                  <span className="absolute -right-0.5 -bottom-0.5 h-1.5 w-1.5 rounded-full bg-emerald-400" />
                </span>
                <span className="text-slate-300 truncate">Ans &amp; Marked</span>
                <strong className="ml-auto text-violet-300">
                  {globalCounts.answeredMarked}
                </strong>
              </div>

              <div className="col-span-2 flex items-center gap-2 bg-slate-950/70 px-2.5 py-2 rounded-lg border border-slate-800">
                <span className="h-3 w-3 rounded bg-slate-950 border border-slate-700 shrink-0" />
                <span className="text-slate-300">Not Visited</span>
                <strong className="ml-auto text-slate-400">
                  {globalCounts.notVisited}
                </strong>
              </div>
            </div>
          </div>

          {/* All Questions Palette Grid */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-5">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
              All Questions ({questions.length})
            </h4>

            <div className="grid grid-cols-5 sm:grid-cols-6 lg:grid-cols-4 gap-2.5">
              {questions.map((q, idx) => {
                const isCurrent = currentQuestionIndex === idx;
                const state = getQuestionState(q.id);

                let bgClass =
                  "bg-slate-950 hover:bg-slate-800 text-slate-400 border border-slate-800";
                if (state === "answered") {
                  bgClass =
                    "bg-emerald-600 text-white font-semibold border-emerald-500";
                } else if (state === "not_answered") {
                  bgClass =
                    "bg-rose-600 text-white font-semibold border-rose-500";
                } else if (state === "marked") {
                  bgClass =
                    "bg-violet-600 text-white font-semibold border-violet-500";
                } else if (state === "answered_marked") {
                  bgClass =
                    "bg-violet-600 text-white font-semibold border-emerald-400";
                }

                if (isCurrent) {
                  bgClass +=
                    " ring-2 ring-indigo-400 ring-offset-2 ring-offset-slate-900";
                }

                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => handleGridQuestionClick(q.id)}
                    title={`Question ${idx + 1} (${state.replace("_", " ")})`}
                    className={`relative h-10 rounded-lg text-sm font-bold flex items-center justify-center transition cursor-pointer ${bgClass}`}
                  >
                    {idx + 1}
                    {state === "answered_marked" && (
                      <span className="absolute -right-1 -bottom-1 h-3 w-3 rounded-full bg-emerald-400 border-2 border-slate-900" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </aside>
      </div>

      {/* Submit Confirmation Modal */}
      {showSubmitModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-5">
            <h3 className="text-lg font-bold text-slate-100">
              Are you sure you want to submit?
            </h3>

            <p className="text-sm text-slate-400">
              Once submitted, your answers will be evaluated and locked on the ExamHunt server.
            </p>

            <div className="bg-slate-950/60 border border-slate-800 rounded-xl divide-y divide-slate-800 text-sm">
              <div className="flex justify-between items-center p-3">
                <span className="text-slate-400">Total Questions:</span>
                <span className="font-bold text-slate-200">
                  {questions.length}
                </span>
              </div>
              <div className="flex justify-between items-center p-3">
                <span className="text-slate-400">Answered:</span>
                <span className="font-extrabold text-emerald-400">
                  {totalAnsweredForSubmit}
                </span>
              </div>
              <div className="flex justify-between items-center p-3">
                <span className="text-slate-400">Unanswered:</span>
                <span className="font-extrabold text-rose-400">
                  {totalUnansweredForSubmit}
                </span>
              </div>
              <div className="flex justify-between items-center p-3">
                <span className="text-slate-400">Marked for Review:</span>
                <span className="font-extrabold text-violet-400">
                  {totalMarkedForSubmit}
                </span>
              </div>
            </div>

            {submitError && (
              <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs font-medium text-red-400">
                {submitError}
              </div>
            )}

            <div className="flex space-x-3 pt-2">
              <button
                type="button"
                onClick={() => setShowSubmitModal(false)}
                disabled={isSubmitting}
                className="flex-1 bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold py-2.5 px-4 rounded-xl border border-slate-700 transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleFinalSubmit(false)}
                disabled={isSubmitting}
                className="flex-1 bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-500 hover:to-rose-500 text-white font-bold py-2.5 px-4 rounded-xl shadow-lg transition flex items-center justify-center space-x-2 cursor-pointer"
              >
                {isSubmitting ? (
                  <>
                    <div className="animate-spin rounded-full h-4 w-4 border-t-2 border-b-2 border-white" />
                    <span>Submitting...</span>
                  </>
                ) : (
                  <span>Yes, Submit Exam</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Inline Exit Confirmation Modal */}
      {showExitModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-5">
            <h3 className="text-lg font-bold text-slate-100">
              Exit Examination?
            </h3>
            <p className="text-sm text-slate-400">
              Your saved responses remain preserved while the server timer continues running. You can resume from the paper instructions before time expires.
            </p>
            <div className="flex space-x-3 pt-2">
              <button
                type="button"
                onClick={() => setShowExitModal(false)}
                className="flex-1 bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold py-2.5 px-4 rounded-xl border border-slate-700 transition cursor-pointer"
              >
                Stay in Exam
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowExitModal(false);
                  if (document.fullscreenElement) {
                    document.exitFullscreen().catch(() => {});
                  }
                  router.push("/pages/dashboard/jee-mains?type=mains");
                }}
                className="flex-1 bg-amber-600 hover:bg-amber-500 text-white font-bold py-2.5 px-4 rounded-xl transition cursor-pointer"
              >
                Exit to Papers
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Security Violation Modal */}
      {showViolationModal && isExamActive && !showAutoSubmitModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/90 backdrop-blur-md">
          <div className="bg-slate-900 border-2 border-red-500 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-5 text-center">
            <h3 className="text-xl font-black text-red-500 tracking-wider uppercase">
              Exam Security Warning
            </h3>
            <p className="text-sm text-slate-300">
              {violationReason} (Violation {violationsCount} of 5)
            </p>
            <button
              type="button"
              onClick={handleResumeFullscreen}
              className="w-full bg-red-600 hover:bg-red-500 text-white font-bold py-3 px-4 rounded-xl transition cursor-pointer"
            >
              Resume Exam &amp; Re-enable Fullscreen
            </button>
          </div>
        </div>
      )}

      {/* Auto-Submit Overlay */}
      {showAutoSubmitModal && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-slate-950/95 backdrop-blur-md">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-md w-full p-8 text-center space-y-4">
            <div className="animate-spin rounded-full h-12 w-12 border-t-4 border-b-4 border-red-500 mx-auto" />
            <h3 className="text-xl font-black text-red-400">
              Auto-Submitting Examination
            </h3>
            <p className="text-sm text-slate-300">
              {autoSubmitReason || "Finalizing and grading your attempt..."}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

export default function TestWorkspacePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-900 flex flex-col items-center justify-center text-white">
          <div className="animate-spin rounded-full h-14 w-14 border-t-4 border-b-4 border-blue-500 mb-4" />
          <p className="text-base font-semibold">
            Loading Examination Workspace...
          </p>
        </div>
      }
    >
      <TestWorkspacePageContent />
    </Suspense>
  );
}
