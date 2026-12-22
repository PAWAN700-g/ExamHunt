"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

export default function JeeAdvancedDashboard() {
  const router = useRouter();
  const targetRoute = "/pages/dashboard/exam?slug=jee-advanced";

  useEffect(() => {
    router.replace(targetRoute);
  }, [router]);

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
      <div className="max-w-lg w-full bg-white p-8 rounded-2xl shadow-sm border border-slate-200 text-center space-y-5">
        <div className="inline-flex h-10 w-10 items-center justify-center rounded-full border-2 border-indigo-600 border-t-transparent animate-spin mx-auto" />
        <h1 className="text-2xl font-extrabold text-slate-900">
          Opening JEE Advanced Exam Portal
        </h1>
        <p className="text-sm text-slate-600">
          All JEE Advanced tests, subject filters, and live published papers are managed in the ExamHub workspace.
        </p>
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <Link
            href={targetRoute}
            className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold transition"
          >
            Continue to JEE Advanced
          </Link>
          <Link
            href="/pages/dashboard"
            className="px-5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold transition"
          >
            Back to Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
