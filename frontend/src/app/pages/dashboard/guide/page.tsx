"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getAuthToken } from "../../../../lib/apiClient";
import { fetchStudentDashboardOverview } from "../../../../lib/studentApi";
import { useStudentTheme } from "../../../../lib/studentTheme";
import {
  clearTourStatusForRestart,
  resolveTourUserKey,
} from "../../../../lib/studentTour";
import { StudentGuideContent } from "../../../components/student/StudentGuideContent";

export default function StudentGuidePage() {
  const router = useRouter();
  const { darkMode } = useStudentTheme("light");
  const [primaryExamSlug, setPrimaryExamSlug] = useState<string | null>(null);

  useEffect(() => {
    if (!getAuthToken()) {
      router.push("/login");
      return;
    }

    fetchStudentDashboardOverview()
      .then((res) => {
        setPrimaryExamSlug(res?.welcome?.targetExamSlug || null);
      })
      .catch(() => {
        // Safe fallback to general dashboard test hub
      });
  }, [router]);

  const handleRestartTour = () => {
    const userKey = resolveTourUserKey();
    clearTourStatusForRestart(userKey);
    router.push("/pages/dashboard?tour=start");
  };

  return (
    <div
      className={`eh-student-shell min-h-screen transition-colors ${
        darkMode ? "bg-[#090d1f] text-slate-100" : "bg-[#f8fafc] text-slate-900"
      }`}
    >
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-8 space-y-6">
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
        </div>

        <section
          className={`eh-student-card rounded-3xl border p-6 sm:p-8 shadow-xs ${
            darkMode
              ? "border-indigo-500/25 bg-[#111833]"
              : "border-slate-200 bg-white"
          }`}
        >
          <StudentGuideContent
            darkMode={darkMode}
            primaryExamSlug={primaryExamSlug}
            onRestartTour={handleRestartTour}
            headingAs="h1"
          />
        </section>
      </div>
    </div>
  );
}
