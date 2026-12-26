"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { ArrowLeft, ArrowRight, CheckCircle2, Compass, X } from "lucide-react";

export interface WebsiteTourStep {
  id: string;
  title: string;
  description: string;
  selectors: string[];
}

export const EXAMHUNT_TOUR_STEPS: WebsiteTourStep[] = [
  {
    id: "target-exam",
    title: "Primary Target Examination & Switcher",
    description:
      "See your main goal exam here, switch quickly between your saved exams, or update your exam date countdown anytime.",
    selectors: ['[data-tour-id="tour-target-exam"]'],
  },
  {
    id: "start-practicing",
    title: "Start Practicing Button",
    description:
      "Jump straight into your primary exam hub in one click to launch Mock Tests, Previous Year Papers, or Topic Tests.",
    selectors: ['[data-tour-id="tour-start-practicing"]'],
  },
  {
    id: "mocks-and-pyq",
    title: "Mock Tests & Previous Year Papers",
    description:
      "Practice timed Full Mock simulations matching official patterns alongside real Previous Year Shift Papers.",
    selectors: [
      '[data-tour-id="tour-card-full-mock"]',
      '[data-tour-id="tour-card-pyq"]',
    ],
  },
  {
    id: "subject-chapter",
    title: "Subject-Wise & Chapter-Wise Tests",
    description:
      "Isolate individual syllabus subjects or drill specific chapters whenever you want focused topic practice.",
    selectors: [
      '[data-tour-id="tour-card-subject"]',
      '[data-tour-id="tour-card-chapter"]',
    ],
  },
  {
    id: "student-analysis",
    title: "Student Performance Analysis",
    description:
      "Track normalized score trends, accuracy across submitted exams, time per question, weak areas, and rule-based study actions.",
    selectors: [
      '[data-tour-id="tour-analysis-link"]',
      '[data-tour-id="nav-analysis"]',
      '[data-tour-id="mobile-nav-analysis"]',
    ],
  },
  {
    id: "saved-questions",
    title: "Saved Questions Library",
    description:
      "Revisit any question you bookmarked during practice, keep personal study notes, and add important problems to revision.",
    selectors: [
      '[data-tour-id="tour-card-saved"]',
      '[data-tour-id="nav-saved"]',
    ],
  },
  {
    id: "weak-questions",
    title: "Weak Questions Review",
    description:
      "Questions answered incorrectly in submitted tests are grouped by subject and chapter here so you can review solutions and retry.",
    selectors: [
      '[data-tour-id="tour-card-weak"]',
      '[data-tour-id="nav-weak"]',
    ],
  },
  {
    id: "revision-centre",
    title: "Smart Revision Centre",
    description:
      "Practice scheduled questions due today using spaced intervals (1, 3, 7, 14, and 30 days) for stronger long-term retention.",
    selectors: [
      '[data-tour-id="tour-card-revision"]',
      '[data-tour-id="nav-revision"]',
    ],
  },
  {
    id: "profile-prefs",
    title: "Student Profile & Preferences",
    description:
      "Manage your personal details, target exams, daily study goal, language, full test history, or restart this website tour anytime.",
    selectors: [
      '[data-tour-id="nav-profile"]',
      '[data-tour-id="mobile-nav-profile"]',
      '[data-tour-id="tour-profile-prefs"]',
    ],
  },
];

function isProtectedExamRoute(pathname: string | null): boolean {
  if (!pathname) return false;
  return (
    pathname.includes("/workspace") ||
    pathname.includes("/instructions") ||
    pathname.includes("/result")
  );
}

function findFirstVisibleTarget(selectors: string[]): HTMLElement | null {
  if (typeof document === "undefined") return null;
  for (const selector of selectors) {
    const el = document.querySelector<HTMLElement>(selector);
    if (!el) continue;
    const rect = el.getBoundingClientRect();
    const style = window.getComputedStyle(el);
    if (
      rect.width > 0 &&
      rect.height > 0 &&
      style.display !== "none" &&
      style.visibility !== "hidden"
    ) {
      return el;
    }
  }
  return null;
}

export function WebsiteTourOverlay({
  open,
  darkMode,
  onSkip,
  onComplete,
}: {
  open: boolean;
  darkMode: boolean;
  onSkip: () => void;
  onComplete: () => void;
}) {
  const pathname = usePathname();
  const [stepIndex, setStepIndex] = useState(0);
  const [targetRect, setTargetRect] = useState<DOMRect | null>(null);
  const [viewport, setViewport] = useState({ w: 1280, h: 800 });

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const primaryButtonRef = useRef<HTMLButtonElement | null>(null);

  const blockedRoute = isProtectedExamRoute(pathname);
  const currentStep = EXAMHUNT_TOUR_STEPS[stepIndex] || EXAMHUNT_TOUR_STEPS[0];
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === EXAMHUNT_TOUR_STEPS.length - 1;

  // Reset step to 0 whenever tour opens
  useEffect(() => {
    if (open && !blockedRoute) {
      previousFocusRef.current = document.activeElement as HTMLElement | null;
      setStepIndex(0);
    } else if (!open && previousFocusRef.current) {
      previousFocusRef.current.focus?.();
      previousFocusRef.current = null;
    }
  }, [open, blockedRoute]);

  const measureCurrentTarget = useCallback(() => {
    if (!open || blockedRoute) {
      setTargetRect(null);
      return;
    }
    setViewport({ w: window.innerWidth, h: window.innerHeight });
    const el = findFirstVisibleTarget(currentStep.selectors);
    if (el) {
      setTargetRect(el.getBoundingClientRect());
    } else {
      setTargetRect(null);
    }
  }, [open, blockedRoute, currentStep.selectors]);

  // Scroll active step target vertically into view without horizontal drift + measure
  useLayoutEffect(() => {
    if (!open || blockedRoute) return;
    const el = findFirstVisibleTarget(currentStep.selectors);
    if (el) {
      const prefersReduced = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches;
      const rect = el.getBoundingClientRect();
      const targetTop = Math.max(
        0,
        window.scrollY + rect.top - window.innerHeight / 2 + rect.height / 2
      );
      window.scrollTo({
        top: targetTop,
        left: 0,
        behavior: prefersReduced ? "auto" : "smooth",
      });
    }
    measureCurrentTarget();
    const timer = window.setTimeout(measureCurrentTarget, 220);
    return () => window.clearTimeout(timer);
  }, [open, blockedRoute, stepIndex, currentStep.selectors, measureCurrentTarget]);

  // Update highlight rectangle on scroll/resize
  useEffect(() => {
    if (!open || blockedRoute) return;
    window.addEventListener("resize", measureCurrentTarget);
    window.addEventListener("scroll", measureCurrentTarget, true);
    return () => {
      window.removeEventListener("resize", measureCurrentTarget);
      window.removeEventListener("scroll", measureCurrentTarget, true);
    };
  }, [open, blockedRoute, measureCurrentTarget]);

  // Focus dialog button & Escape keyboard handler
  useEffect(() => {
    if (!open || blockedRoute) return;
    primaryButtonRef.current?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onSkip();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, blockedRoute, stepIndex, onSkip]);

  if (!open || blockedRoute) {
    return null;
  }

  // Compute safe viewport-clamped popover placement
  const cardWidth = Math.min(360, Math.max(260, viewport.w - 24));
  const isMobile = viewport.w < 768;
  const bottomSafeMargin = isMobile ? 84 : 20;

  let popoverStyle: React.CSSProperties;
  if (!targetRect) {
    popoverStyle = {
      position: "fixed",
      left: `${Math.max(12, Math.round((viewport.w - cardWidth) / 2))}px`,
      top: "50%",
      transform: "translateY(-50%)",
      width: `${cardWidth}px`,
    };
  } else {
    const clampedLeft = Math.max(
      12,
      Math.min(
        viewport.w - cardWidth - 12,
        Math.round(targetRect.left + targetRect.width / 2 - cardWidth / 2)
      )
    );
    const spaceBelow = viewport.h - targetRect.bottom - bottomSafeMargin;
    const spaceAbove = targetRect.top - 16;

    if (spaceBelow >= 220 || spaceBelow >= spaceAbove) {
      const top = Math.min(viewport.h - 245 - bottomSafeMargin, targetRect.bottom + 12);
      popoverStyle = {
        position: "fixed",
        left: `${clampedLeft}px`,
        top: `${Math.max(16, Math.round(top))}px`,
        width: `${cardWidth}px`,
      };
    } else {
      const bottom = Math.max(
        bottomSafeMargin,
        viewport.h - targetRect.top + 12
      );
      popoverStyle = {
        position: "fixed",
        left: `${clampedLeft}px`,
        bottom: `${Math.round(bottom)}px`,
        width: `${cardWidth}px`,
      };
    }
  }

  return (
    <div
      className="fixed inset-0 z-[70] overflow-hidden pointer-events-auto"
      aria-live="polite"
    >
      {/* Dimmed backdrop when target not found, or subtle overlay with spotlight */}
      <div
        className="fixed inset-0 bg-slate-950/60"
        onClick={onSkip}
        aria-hidden="true"
      />

      {/* Highlight Spotlight Frame */}
      {targetRect && (
        <div
          aria-hidden="true"
          className="fixed rounded-2xl border-2 border-indigo-400 shadow-[0_0_0_9999px_rgba(2,6,23,0.58)] pointer-events-none transition-all duration-200"
          style={{
            left: `${Math.max(4, Math.round(targetRect.left - 4))}px`,
            top: `${Math.max(4, Math.round(targetRect.top - 4))}px`,
            width: `${Math.min(viewport.w - 8, Math.round(targetRect.width + 8))}px`,
            height: `${Math.round(targetRect.height + 8)}px`,
          }}
        />
      )}

      {/* Accessible Tour Card Dialog */}
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="examhunt-tour-title"
        style={popoverStyle}
        className={`z-[80] rounded-2xl border p-5 shadow-2xl space-y-4 ${
          darkMode
            ? "border-indigo-500/45 bg-[#111833] text-slate-100"
            : "border-indigo-200 bg-white text-slate-900"
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/15 border border-indigo-500/30 px-2.5 py-0.5 text-[11px] font-bold text-indigo-400">
            <Compass className="h-3.5 w-3.5" />
            <span>
              Step {stepIndex + 1} of {EXAMHUNT_TOUR_STEPS.length}
            </span>
          </div>

          <button
            type="button"
            onClick={onSkip}
            aria-label="Skip website tour"
            className={`rounded-lg p-1 text-xs font-bold transition cursor-pointer ${
              darkMode
                ? "text-slate-400 hover:bg-slate-800 hover:text-white"
                : "text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            }`}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Progress dots */}
        <div className="flex gap-1" aria-hidden="true">
          {EXAMHUNT_TOUR_STEPS.map((s, idx) => (
            <div
              key={s.id}
              className={`h-1.5 flex-1 rounded-full transition-colors ${
                idx <= stepIndex
                  ? "bg-gradient-to-r from-indigo-500 to-violet-500"
                  : darkMode
                  ? "bg-slate-800"
                  : "bg-slate-200"
              }`}
            />
          ))}
        </div>

        <div className="space-y-1.5">
          <h3 id="examhunt-tour-title" className="text-base font-black leading-snug">
            {currentStep.title}
          </h3>
          <p
            className={`text-xs leading-relaxed ${
              darkMode ? "text-slate-300" : "text-slate-600"
            }`}
          >
            {currentStep.description}
          </p>
          {!targetRect && (
            <p className="text-[11px] font-semibold text-amber-400">
              This section is accessible from your navigation menu or dashboard view.
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={onSkip}
            className={`text-xs font-bold underline cursor-pointer ${
              darkMode
                ? "text-slate-400 hover:text-slate-200"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            Skip Tour
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isFirst}
              onClick={() => setStepIndex((prev) => Math.max(0, prev - 1))}
              className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-bold transition disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed ${
                darkMode
                  ? "border-slate-700 bg-[#0b1026] text-slate-200 hover:border-indigo-400"
                  : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
              }`}
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back</span>
            </button>

            {isLast ? (
              <button
                ref={primaryButtonRef}
                type="button"
                onClick={onComplete}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-indigo-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-md cursor-pointer"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Finish Tour</span>
              </button>
            ) : (
              <button
                ref={primaryButtonRef}
                type="button"
                onClick={() =>
                  setStepIndex((prev) =>
                    Math.min(EXAMHUNT_TOUR_STEPS.length - 1, prev + 1)
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-md cursor-pointer"
              >
                <span>Next</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
