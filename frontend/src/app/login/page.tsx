import type { Metadata } from "next";
import React, { Suspense } from "react";
import Link from "next/link";
import Login from "../components/Login";
import { NOINDEX_ROBOTS } from "../../lib/seo";

export const metadata: Metadata = {
  title: "Sign In or Create Account",
  description:
    "Sign in, create your student account, or reset your password on ExamHunt.",
  robots: NOINDEX_ROBOTS,
  alternates: {
    canonical: "/login",
  },
};

export default function LoginPage() {
  return (
    <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center relative overflow-hidden px-4 py-10">
      {/* Decorative Background Glow Blobs */}
      <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] rounded-full bg-blue-500/10 blur-[120px] pointer-events-none" />
      <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] rounded-full bg-purple-500/10 blur-[120px] pointer-events-none" />

      <div className="max-w-md w-full bg-slate-900/60 backdrop-blur-xl border border-slate-800 p-8 rounded-2xl shadow-2xl relative z-10 transition-all duration-300">
        <div className="text-center mb-6">
          <h1 className="text-3xl md:text-4xl font-extrabold tracking-wide bg-gradient-to-r from-blue-400 via-indigo-400 to-violet-400 bg-clip-text text-transparent">
            ExamHunt
          </h1>
          <p className="text-slate-400 text-sm mt-2 font-medium">
            Sign in to access your competitive exam workspace
          </p>
        </div>

        <Suspense
          fallback={
            <div className="text-center text-slate-400 text-sm py-8">
              Loading login form...
            </div>
          }
        >
          <Login />
        </Suspense>

        <div className="mt-6 pt-4 border-t border-slate-800/80 text-center">
          <Link
            href="/"
            className="text-xs text-slate-400 hover:text-slate-200 transition"
          >
            &larr; Back to ExamHunt Home
          </Link>
        </div>
      </div>
    </div>
  );
}
