"use client";

import React from "react";
import Link from "next/link";
import { useStudentTheme } from "../../../../lib/studentTheme";

export default function SscChslDashboard() {
  const { darkMode } = useStudentTheme("light");

  return (
    <div
      className={`min-h-screen flex items-center justify-center p-6 transition-colors ${
        darkMode ? "bg-[#090d1f] text-slate-100" : "bg-[#f8fafc] text-slate-900"
      }`}
    >
      <div
        className={`max-w-xl w-full p-8 rounded-3xl shadow-sm border space-y-6 ${
          darkMode
            ? "bg-[#111833] border-indigo-500/25"
            : "bg-white border-slate-200"
        }`}
      >
        <div className="flex items-center justify-between gap-4">
          <Link
            href="/pages/dashboard"
            className="text-sm font-semibold text-indigo-400 hover:underline inline-flex items-center gap-1"
          >
            &larr; Back to Dashboard
          </Link>
          <span
            className={`text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full ${
              darkMode
                ? "bg-indigo-500/15 text-indigo-300 border border-indigo-500/30"
                : "bg-slate-100 text-slate-600"
            }`}
          >
            SSC Catalog
          </span>
        </div>

        <div className="space-y-2">
          <h1 className="text-2xl sm:text-3xl font-extrabold">
            SSC Exams Have Moved to the Exam Hub
          </h1>
          <p className={`text-sm leading-relaxed ${darkMode ? "text-slate-300" : "text-slate-600"}`}>
            Dedicated SSC CGL, SSC GD Constable, SSC MTS, and SSC CPO portals load directly from PostgreSQL with real published papers. SSC CHSL papers are not published yet.
          </p>
        </div>

        <div className="grid sm:grid-cols-2 gap-3 pt-2">
          <Link
            href="/pages/dashboard/exam?slug=ssc-cgl"
            className="px-5 py-3 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white text-sm font-bold text-center transition"
          >
            Open SSC CGL Hub
          </Link>
          <Link
            href="/pages/dashboard/exam?slug=ssc-gd-constable"
            className={`px-5 py-3 rounded-xl border text-sm font-bold text-center transition ${
              darkMode
                ? "border-slate-700 bg-[#0d142c] text-slate-200 hover:border-indigo-400"
                : "border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800"
            }`}
          >
            Open SSC GD Constable
          </Link>
        </div>
      </div>
    </div>
  );
}
