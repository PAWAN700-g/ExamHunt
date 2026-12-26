"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useStudentTheme } from "../../../../lib/studentTheme";

export default function JeeAdvancedDashboard() {
  const router = useRouter();
  const { darkMode } = useStudentTheme("light");
  const targetRoute = "/pages/dashboard/exam?slug=jee-advanced";

  useEffect(() => {
    router.replace(targetRoute);
  }, [router]);

  return (
    <div
      className={`min-h-screen flex items-center justify-center p-6 transition-colors ${
        darkMode ? "bg-[#090d1f] text-slate-100" : "bg-[#f8fafc] text-slate-900"
      }`}
    >
      <div
        className={`max-w-lg w-full p-8 rounded-3xl shadow-sm border text-center space-y-5 ${
          darkMode
            ? "bg-[#111833] border-indigo-500/25"
            : "bg-white border-slate-200"
        }`}
      >
        <div className="inline-flex h-10 w-10 items-center justify-center rounded-full border-2 border-indigo-500 border-t-transparent animate-spin mx-auto" />
        <h1 className="text-2xl font-extrabold">
          Opening JEE Advanced Exam Hub
        </h1>
        <p className={`text-sm ${darkMode ? "text-slate-300" : "text-slate-600"}`}>
          All JEE Advanced tests, subject filters, and live published papers are managed in the ExamHunt Exam Hub.
        </p>
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <Link
            href={targetRoute}
            className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white text-sm font-bold transition"
          >
            Continue to JEE Advanced
          </Link>
          <Link
            href="/pages/dashboard"
            className={`px-5 py-2.5 rounded-xl border text-sm font-semibold transition ${
              darkMode
                ? "border-slate-700 bg-[#0d142c] text-slate-200 hover:border-indigo-400"
                : "border-slate-200 bg-white hover:bg-slate-50 text-slate-700"
            }`}
          >
            Back to Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
