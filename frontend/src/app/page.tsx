import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Clock,
  Flame,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { SiteHeader } from "./components/SiteHeader";
import { SiteFooter } from "./components/SiteFooter";
import { DEFAULT_OG_IMAGE, SITE_NAME, SITE_URL } from "../lib/seo";

const HOME_TITLE =
  "ExamHunt | Competitive Exam Practice for JEE, SSC, Railway & Banking";
const HOME_DESCRIPTION =
  "Prepare for JEE, SSC, Railway, Banking, Defence, Police, Teaching, CUET, and State Government exams on ExamHunt with realistic CBT mock testing, LaTeX math support, and performance analytics.";

export const metadata: Metadata = {
  title: {
    absolute: HOME_TITLE,
  },
  description: HOME_DESCRIPTION,
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    url: SITE_URL,
    siteName: SITE_NAME,
    title: HOME_TITLE,
    description: HOME_DESCRIPTION,
    images: [
      {
        url: DEFAULT_OG_IMAGE,
        alt: "ExamHunt student mock test workspace",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: HOME_TITLE,
    description: HOME_DESCRIPTION,
    images: [DEFAULT_OG_IMAGE],
  },
};

export default function HomePage() {
  const features = [
    {
      icon: Clock,
      title: "Realistic CBT Simulator",
      description:
        "Experience official exam interface layouts with per-question timers, section switching, and fullscreen focus mode.",
      color: "bg-blue-50 text-blue-600",
    },
    {
      icon: Sparkles,
      title: "Crisp Math & Diagrams",
      description:
        "KaTeX-powered scientific formulas and clear circuit/geometry diagrams ensure every question reads accurately.",
      color: "bg-indigo-50 text-indigo-600",
    },
    {
      icon: BarChart3,
      title: "Instant Score & Accuracy",
      description:
        "Server-evaluated scoring with positive/negative marking breakdown, attempt history, and personal best tracking.",
      color: "bg-emerald-50 text-emerald-600",
    },
    {
      icon: Flame,
      title: "Daily Study Streaks",
      description:
        "Build exam consistency with automatic streak tracking across every practice shift and daily check-in.",
      color: "bg-amber-50 text-amber-600",
    },
  ];

  const examTracks = [
    {
      title: "JEE Mains",
      tag: "Engineering",
      desc: "Previous year shift papers with Physics, Chemistry, and Mathematics sections.",
      href: "/pages/dashboard/exam?slug=jee-mains",
    },
    {
      title: "JEE Advanced",
      tag: "Engineering",
      desc: "Analytical Paper 1 & Paper 2 practice portal built for deep problem solving.",
      href: "/pages/dashboard/exam?slug=jee-advanced",
    },
    {
      title: "SSC CGL",
      tag: "SSC",
      desc: "Tier-I mock workspace covering Reasoning, General Awareness, Quant, and English.",
      href: "/pages/dashboard/exam?slug=ssc-cgl",
    },
    {
      title: "SSC GD Constable",
      tag: "SSC",
      desc: "Explore full-length, sectional, and chapter-wise mock tests from the Exam Hub.",
      href: "/pages/dashboard/exam?slug=ssc-gd-constable",
    },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <SiteHeader />

      <main className="flex-1">
        {/* Hero */}
        <section className="relative overflow-hidden bg-gradient-to-b from-white via-blue-50/40 to-slate-50 border-b border-slate-200/70">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-24 grid lg:grid-cols-2 gap-12 items-center">
            <div>
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-xs font-bold uppercase tracking-wider mb-6">
                <ShieldCheck className="w-4 h-4" />
                <span>ExamHunt CBT Preparation Engine</span>
              </div>

              <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-slate-900 leading-[1.1] mb-6">
                Practice Smarter.{" "}
                <span className="bg-gradient-to-r from-blue-600 to-indigo-600 bg-clip-text text-transparent">
                  Crack Every Shift.
                </span>
              </h1>

              <p className="text-lg text-slate-600 leading-relaxed mb-8 max-w-xl">
                ExamHunt gives aspirants an authentic computer-based testing workspace with real previous-year shift papers, live answer caching, and instant performance analytics.
              </p>

              <div className="flex flex-wrap items-center gap-4">
                <Link
                  href="/login?mode=register"
                  className="inline-flex items-center gap-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-bold px-7 py-3.5 rounded-xl shadow-lg shadow-blue-600/20 transition"
                >
                  <span>Start Free Practice</span>
                  <ArrowRight className="w-5 h-5" />
                </Link>
                <Link
                  href="/about"
                  className="inline-flex items-center gap-2 bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 font-semibold px-6 py-3.5 rounded-xl transition"
                >
                  <span>How ExamHunt Works</span>
                </Link>
              </div>

              <div className="mt-8 flex flex-wrap gap-5 text-sm text-slate-600">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  Timed Shift Papers
                </span>
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  Server-Side Evaluation
                </span>
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  Streak &amp; Score History
                </span>
              </div>
            </div>

            <div className="relative">
              <div className="rounded-2xl overflow-hidden border border-slate-200 bg-white shadow-2xl shadow-slate-900/10 p-3">
                <img
                  src="/hero-study.png"
                  alt="ExamHunt student mock test workspace"
                  className="w-full h-auto rounded-xl object-cover"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Features */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <h2 className="text-3xl font-extrabold text-slate-900 mb-3">
              Built for Serious Exam Aspirants
            </h2>
            <p className="text-slate-600">
              Every detail of ExamHunt is engineered to replicate real exam pressure while keeping your progress organized.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {features.map((feat) => {
              const Icon = feat.icon;
              return (
                <div
                  key={feat.title}
                  className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm hover:shadow-md transition"
                >
                  <div
                    className={`w-11 h-11 rounded-xl flex items-center justify-center mb-4 ${feat.color}`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="text-lg font-bold text-slate-900 mb-2">
                    {feat.title}
                  </h3>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    {feat.description}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Exam Tracks */}
        <section className="bg-white border-y border-slate-200 py-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
              <div>
                <h2 className="text-3xl font-extrabold text-slate-900 mb-2">
                  Explore Exam Tracks
                </h2>
                <p className="text-slate-600">
                  Choose your target exam and jump straight into previous-year shifts.
                </p>
              </div>
              <Link
                href="/pages/dashboard"
                className="inline-flex items-center gap-1.5 text-sm font-bold text-blue-600 hover:text-blue-700"
              >
                <span>Open Dashboard</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {examTracks.map((exam) => (
                <Link
                  key={exam.title}
                  href={exam.href}
                  className="group rounded-2xl border border-slate-200 bg-slate-50/70 hover:bg-white hover:border-blue-300 p-6 transition shadow-xs hover:shadow-md flex flex-col justify-between"
                >
                  <div>
                    <span className="inline-block text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-md bg-blue-100 text-blue-700 mb-3">
                      {exam.tag}
                    </span>
                    <h3 className="text-xl font-bold text-slate-900 mb-2 flex items-center gap-2">
                      <BookOpen className="w-5 h-5 text-blue-600" />
                      {exam.title}
                    </h3>
                    <p className="text-sm text-slate-600 leading-relaxed">
                      {exam.desc}
                    </p>
                  </div>
                  <div className="mt-5 inline-flex items-center gap-1.5 text-sm font-bold text-blue-600 group-hover:translate-x-1 transition-transform">
                    <span>Launch Papers</span>
                    <ArrowRight className="w-4 h-4" />
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
