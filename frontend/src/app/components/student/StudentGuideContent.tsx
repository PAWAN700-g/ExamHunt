"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  BookmarkCheck,
  BookOpen,
  CalendarCheck2,
  CheckCircle2,
  ChevronDown,
  Compass,
  FileCheck2,
  Flag,
  HelpCircle,
  Monitor,
  PlayCircle,
  Send,
  SlidersHorizontal,
  Target,
  UserCheck,
} from "lucide-react";

interface GuideTopicItem {
  id: string;
  title: string;
  summary: string;
  actionLabel: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface FaqItem {
  question: string;
  answer: string;
}

const FAQ_ITEMS: FaqItem[] = [
  {
    question: "How do I start my first test?",
    answer:
      "Select your primary target exam from your Student Dashboard (or Onboarding) and click Start Practicing. Inside the Exam Hub, pick any published Mock Test, Previous Year Paper, Subject-wise, Chapter-wise, or Sectional test and confirm the test instructions to launch the CBT workspace.",
  },
  {
    question: "Why are some examination papers unavailable?",
    answer:
      "ExamHunt never displays fabricated test questions. If an exam category or test mode has not had published question papers added by administrators yet, it displays an empty-state notice until verified papers are published.",
  },
  {
    question: "Can I change my target examination?",
    answer:
      "Yes. Use the Target Exam Switcher directly on your Student Home Dashboard hero card or open Onboarding in edit mode anytime from your Profile or Guide to update your target exams and exam date.",
  },
  {
    question: "Can I continue an unfinished test?",
    answer:
      "Yes. Active examination attempts run with PostgreSQL-backed state and server-synced timers. Whenever an active attempt has time remaining, a Continue Unfinished Test card appears on your Home Dashboard and a Continue Test button appears on that paper card in the Exam Hub.",
  },
  {
    question: "Where can I find my results?",
    answer:
      "Right after submitting an exam you are taken to your detailed Scorecard. You can revisit every past submitted scorecard anytime from Performance Analysis -> Submitted Examination History -> View Result, or from your Student Profile.",
  },
  {
    question: "How does the revision system work?",
    answer:
      "Add questions from Saved Questions or Weak Questions to your Revision schedule. Due items appear on your Revision Centre using fixed spaced intervals (1, 3, 7, 14, and 30 days): mark Got It / Mastered to advance to the next interval, or Needs Work to review again tomorrow (1 day). Answer explanations remain protected during active test retakes.",
  },
  {
    question: "How do I change the website theme?",
    answer:
      "Use the Moon / Sun theme button in the desktop sidebar bottom controls, the mobile top header, or your Profile page. Your Dark Navy and Light preference is stored in your browser and synchronized immediately across student pages.",
  },
];

export function StudentGuideContent({
  darkMode,
  primaryExamSlug,
  onRestartTour,
  compact = false,
  headingAs = "h2",
}: {
  darkMode: boolean;
  primaryExamSlug?: string | null;
  onRestartTour?: () => void;
  compact?: boolean;
  headingAs?: "h1" | "h2";
}) {
  const router = useRouter();
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const HeadingTag = headingAs;

  const examHubHref = primaryExamSlug
    ? `/pages/dashboard/exam?slug=${encodeURIComponent(primaryExamSlug)}`
    : "/pages/dashboard#tests-section";

  const guideSteps: GuideTopicItem[] = [
    {
      id: "target-exams",
      title: "1. Selecting & Changing Target Exams",
      summary:
        "Choose one or more competitive exams in Onboarding or switch your primary exam anytime using your dashboard switcher.",
      actionLabel: "Edit Target Exams",
      href: "/onboarding?mode=edit",
      icon: Target,
    },
    {
      id: "finding-papers",
      title: "2. Finding Available Examination Papers",
      summary:
        "Open any Exam Hub and switch between Full Mock Tests, Previous Year Papers, Subject-wise, Chapter-wise, and Sectional tests.",
      actionLabel: "Open Exam Hub",
      href: examHubHref,
      icon: BookOpen,
    },
    {
      id: "starting-mock",
      title: "3. Starting a Mock Test",
      summary:
        "Click Start Test on any published paper, review duration, marking scheme, and rules on the Instructions page, and start your timed session.",
      actionLabel: "Browse Live Tests",
      href: examHubHref,
      icon: PlayCircle,
    },
    {
      id: "workspace",
      title: "4. Understanding the Examination Workspace",
      summary:
        "Navigate questions with the colour-coded question palette, switch subject sections, save answers automatically, and watch your server-synced timer.",
      actionLabel: "Open Tests",
      href: examHubHref,
      icon: Monitor,
    },
    {
      id: "mark-review",
      title: "5. Marking Questions for Review",
      summary:
        "Use Mark for Review inside the test workspace to flag tricky problems cleanly so you can revisit them before final submission.",
      actionLabel: "Practice Workspace",
      href: examHubHref,
      icon: Flag,
    },
    {
      id: "submitting",
      title: "6. Submitting Examinations",
      summary:
        "Click Submit Test once finished (or let auto-submission run at expiry). ExamHunt evaluates your saved responses securely on the backend.",
      actionLabel: "View Test Hub",
      href: examHubHref,
      icon: Send,
    },
    {
      id: "scorecards",
      title: "7. Viewing Scorecards",
      summary:
        "Inspect total score, negative marks, question-level accuracy, and official explanations directly in each submitted test's scorecard.",
      actionLabel: "View Test History",
      href: "/pages/dashboard/analysis",
      icon: FileCheck2,
    },
    {
      id: "analysis",
      title: "8. Understanding Performance Analysis",
      summary:
        "Explore normalized score trends, subject & chapter mastery classifications, time pacing, and rule-based study actions built from your attempts.",
      actionLabel: "Open Analysis",
      href: "/pages/dashboard/analysis",
      icon: BarChart3,
    },
    {
      id: "saved",
      title: "9. Saving Important Questions",
      summary:
        "Bookmark tough or high-yield questions while reviewing papers, add personal formula notes, filter by difficulty, and schedule revisions.",
      actionLabel: "Open Saved Questions",
      href: "/pages/dashboard/saved",
      icon: BookmarkCheck,
    },
    {
      id: "weak",
      title: "10. Practicing Weak Questions",
      summary:
        "Review questions you answered incorrectly in previous submitted tests grouped by subject & chapter, with direct Practice Again links.",
      actionLabel: "Open Weak Questions",
      href: "/pages/dashboard/weak-questions",
      icon: AlertTriangle,
    },
    {
      id: "revision",
      title: "11. Completing Daily Revision",
      summary:
        "Launch Focused Revision mode in the Revision Centre to test recall one question at a time and advance spaced intervals (1–30 days).",
      actionLabel: "Open Revision Centre",
      href: "/pages/dashboard/revision",
      icon: CalendarCheck2,
    },
    {
      id: "profile",
      title: "12. Updating Profile Preferences",
      summary:
        "Manage your study goal minutes, preparation level, preferred language, avatar, target exam date, or restart the interactive tour in Profile.",
      actionLabel: "Open Profile",
      href: "/profile",
      icon: SlidersHorizontal,
    },
  ];

  const cardSurface = darkMode
    ? "border-slate-800 bg-[#111833]"
    : "border-slate-200 bg-white";
  const subSurface = darkMode
    ? "border-slate-800 bg-[#0b1026]"
    : "border-slate-200 bg-slate-50";
  const headingColor = darkMode ? "text-white" : "text-slate-900";
  const mutedColor = darkMode ? "text-slate-400" : "text-slate-500";

  return (
    <div className="space-y-8">
      {/* Header Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-md shadow-indigo-600/20">
            <Compass className="h-5 w-5" />
          </div>
          <div>
            <HeadingTag className={`text-xl sm:text-2xl font-black tracking-tight ${headingColor}`}>
              New to ExamHunt? Complete Student Guide
            </HeadingTag>
            <p className={`text-xs sm:text-sm ${mutedColor}`}>
              Follow these beginner-friendly instructions to set goals, take timed CBT tests, analyze performance, and build revision streaks.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {onRestartTour && (
            <button
              type="button"
              onClick={onRestartTour}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2 text-xs font-bold text-white shadow-md hover:opacity-95 transition cursor-pointer"
            >
              <PlayCircle className="h-3.5 w-3.5" />
              <span>Restart Website Tour</span>
            </button>
          )}
          {compact && (
            <button
              type="button"
              onClick={() => router.push("/pages/dashboard/guide")}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-bold transition cursor-pointer ${
                darkMode
                  ? "border-indigo-500/35 bg-indigo-500/15 text-indigo-200 hover:bg-indigo-500/25"
                  : "border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
              }`}
            >
              <span>Open Full Guide &amp; FAQ</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* 12 Step-by-Step Workflow Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {guideSteps.map((step) => {
          const Icon = step.icon;
          return (
            <div
              key={step.id}
              className={`rounded-2xl border p-4 sm:p-5 flex flex-col justify-between gap-3 ${subSurface}`}
            >
              <div className="space-y-2">
                <div className="flex items-center gap-2.5">
                  <div
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                      darkMode
                        ? "bg-indigo-500/20 text-indigo-300"
                        : "bg-indigo-100 text-indigo-700"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                  <h3 className={`text-sm font-extrabold leading-snug ${headingColor}`}>
                    {step.title}
                  </h3>
                </div>
                <p className={`text-xs leading-relaxed ${mutedColor}`}>{step.summary}</p>
              </div>

              <button
                type="button"
                onClick={() => router.push(step.href)}
                className="inline-flex w-fit items-center gap-1 text-xs font-bold text-indigo-400 hover:underline cursor-pointer"
              >
                <span>{step.actionLabel}</span>
                <ArrowRight className="h-3 w-3" />
              </button>
            </div>
          );
        })}
      </div>

      {/* Quick Verification & Transparency Note */}
      <div
        className={`flex flex-wrap items-center gap-2.5 rounded-2xl border px-4 py-3 text-xs ${cardSurface}`}
      >
        <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
        <span className={mutedColor}>
          Every score, streak, recommendation, and revision card reflects your real PostgreSQL records — answers remain hidden while an active test attempt is open.
        </span>
      </div>

      {/* Frequently Asked Questions */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <HelpCircle className="h-5 w-5 text-violet-400" />
          <h3 className={`text-lg font-black ${headingColor}`}>
            Frequently Asked Questions
          </h3>
        </div>

        <div className="space-y-2.5">
          {FAQ_ITEMS.map((faq, idx) => {
            const isOpen = openFaqIdx === idx;
            return (
              <div
                key={faq.question}
                className={`rounded-2xl border overflow-hidden ${subSurface}`}
              >
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                  className="w-full flex items-center justify-between gap-3 px-4 py-3.5 text-left cursor-pointer"
                >
                  <span className={`text-xs sm:text-sm font-extrabold ${headingColor}`}>
                    {faq.question}
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-indigo-400 transition-transform ${
                      isOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>
                {isOpen && (
                  <div
                    className={`border-t px-4 py-3 text-xs leading-relaxed ${
                      darkMode
                        ? "border-slate-800 text-slate-300"
                        : "border-slate-200 text-slate-600"
                    }`}
                  >
                    {faq.answer}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {!compact && (
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <span className={`inline-flex items-center gap-1.5 text-xs ${mutedColor}`}>
            <UserCheck className="h-4 w-4 text-indigo-400" />
            Ready to apply what you learned?
          </span>
          <button
            type="button"
            onClick={() => router.push("/pages/dashboard")}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2 text-xs font-bold text-white cursor-pointer"
          >
            <span>Return to Student Dashboard</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
