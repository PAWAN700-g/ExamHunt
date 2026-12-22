"use client";

import React from "react";
import Link from "next/link";

export default function SscChslDashboard() {
  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
      <div className="max-w-xl w-full bg-white p-8 rounded-2xl shadow-sm border border-slate-200 space-y-6">
        <div className="flex items-center justify-between gap-4">
          <Link
            href="/pages/dashboard"
            className="text-sm font-semibold text-blue-600 hover:text-blue-800 inline-flex items-center gap-1"
          >
            &larr; Back to Dashboard
          </Link>
          <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-slate-100 text-slate-600">
            SSC Catalog
          </span>
        </div>

        <div className="space-y-2">
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
            SSC Exams Have Moved to the Exam Hub
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            Dedicated SSC CGL, SSC GD Constable, SSC MTS, and SSC CPO portals now load directly from PostgreSQL with real published papers. SSC CHSL papers are not published yet.
          </p>
        </div>

        <div className="grid sm:grid-cols-2 gap-3 pt-2">
          <Link
            href="/pages/dashboard/exam?slug=ssc-cgl"
            className="px-5 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold text-center transition"
          >
            Open SSC CGL Portal
          </Link>
          <Link
            href="/pages/dashboard/exam?slug=ssc-gd-constable"
            className="px-5 py-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 text-sm font-bold text-center transition"
          >
            Open SSC GD Constable
          </Link>
        </div>
      </div>
    </div>
  );
}
