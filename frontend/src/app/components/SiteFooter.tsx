import React from "react";
import Link from "next/link";
import { Target } from "lucide-react";

export function SiteFooter() {
  return (
    <footer className="bg-slate-950 text-slate-300 border-t border-slate-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8 mb-10">
          <div className="md:col-span-2">
            <Link href="/" className="inline-flex items-center gap-2.5 mb-3">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 flex items-center justify-center">
                <Target className="w-5 h-5 text-white" />
              </div>
              <span className="text-xl font-extrabold tracking-tight text-white">
                Exam<span className="text-blue-400">Hunt</span>
              </span>
            </Link>
            <p className="text-sm text-slate-400 max-w-md leading-relaxed">
              ExamHunt is an independent competitive exam preparation platform offering timed CBT mock tests, LaTeX-rendered previous year papers, and real-time performance analytics for JEE &amp; SSC aspirants.
            </p>
          </div>

          <div>
            <h3 className="text-sm font-bold text-white uppercase tracking-wider mb-3">
              Platform
            </h3>
            <ul className="space-y-2 text-sm text-slate-400">
              <li>
                <Link href="/" className="hover:text-white transition">
                  Home
                </Link>
              </li>
              <li>
                <Link href="/about" className="hover:text-white transition">
                  About ExamHunt
                </Link>
              </li>
              <li>
                <Link href="/contact" className="hover:text-white transition">
                  Contact &amp; Support
                </Link>
              </li>
              <li>
                <Link href="/login" className="hover:text-white transition">
                  Student Login
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-bold text-white uppercase tracking-wider mb-3">
              Exam Tracks
            </h3>
            <ul className="space-y-2 text-sm text-slate-400">
              <li>
                <Link
                  href="/pages/dashboard/exam?slug=jee-mains"
                  className="hover:text-white transition"
                >
                  JEE Mains
                </Link>
              </li>
              <li>
                <Link
                  href="/pages/dashboard/exam?slug=jee-advanced"
                  className="hover:text-white transition"
                >
                  JEE Advanced
                </Link>
              </li>
              <li>
                <Link
                  href="/pages/dashboard/exam?slug=ssc-cgl"
                  className="hover:text-white transition"
                >
                  SSC CGL
                </Link>
              </li>
              <li>
                <Link
                  href="/pages/dashboard/exam?slug=ssc-gd-constable"
                  className="hover:text-white transition"
                >
                  SSC GD Constable
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="border-t border-slate-800 pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <p>&copy; {new Date().getFullYear()} ExamHunt. All rights reserved.</p>
          <p>Independent Exam Preparation Platform</p>
        </div>
      </div>
    </footer>
  );
}
