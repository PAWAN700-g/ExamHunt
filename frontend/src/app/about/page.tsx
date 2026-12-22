import type { Metadata } from "next";
import Link from "next/link";
import { Award, CheckCircle2, Cpu, Database, Shield, Target } from "lucide-react";
import { SiteHeader } from "../components/SiteHeader";
import { SiteFooter } from "../components/SiteFooter";
import { DEFAULT_OG_IMAGE, SITE_NAME, SITE_URL } from "../../lib/seo";

const ABOUT_TITLE = "About Our CBT Platform & Architecture";
const ABOUT_DESCRIPTION =
  "Learn how ExamHunt delivers distraction-free computer-based test practice, server-verified scoring, and analytics across Engineering, SSC, Railway, Banking, and other exam categories.";

export const metadata: Metadata = {
  title: ABOUT_TITLE,
  description: ABOUT_DESCRIPTION,
  alternates: {
    canonical: "/about",
  },
  openGraph: {
    type: "website",
    url: `${SITE_URL}/about`,
    siteName: SITE_NAME,
    title: `${ABOUT_TITLE} | ${SITE_NAME}`,
    description: ABOUT_DESCRIPTION,
    images: [
      {
        url: DEFAULT_OG_IMAGE,
        alt: "ExamHunt testing architecture overview",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: `${ABOUT_TITLE} | ${SITE_NAME}`,
    description: ABOUT_DESCRIPTION,
    images: [DEFAULT_OG_IMAGE],
  },
};

export default function AboutPage() {
  const pillars = [
    {
      icon: Target,
      title: "Authentic CBT Practice",
      description:
        "ExamHunt mirrors real computer-based examination rooms with section palettes, question timers, and automated submission.",
    },
    {
      icon: Cpu,
      title: "High-Speed Answer Caching",
      description:
        "Every option selection and timer increment is backed by fast server-side state so accidental refreshes never cost your progress.",
    },
    {
      icon: Database,
      title: "Verified Score Evaluation",
      description:
        "Answer keys stay securely on the ExamHunt backend and are scored accurately against official positive and negative marking rules.",
    },
    {
      icon: Shield,
      title: "Independent & Private",
      description:
        "Your account, attempts, and study streaks live in our dedicated PostgreSQL database with encrypted password security.",
    },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <SiteHeader />

      <main className="flex-1">
        <section className="bg-white border-b border-slate-200 py-16">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 text-center">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 text-blue-700 text-xs font-bold uppercase tracking-wider mb-4">
              <Award className="w-4 h-4" /> About ExamHunt
            </span>
            <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-slate-900 mb-5">
              Empowering Aspirants With Focused Mock Practice
            </h1>
            <p className="text-lg text-slate-600 leading-relaxed">
              ExamHunt was built to give students preparing for JEE Mains, JEE Advanced, SSC CGL, and SSC CHSL a distraction-free, reliable testing environment paired with measurable progress tracking.
            </p>
          </div>
        </section>

        <section className="max-w-6xl mx-auto px-4 sm:px-6 py-16">
          <div className="grid md:grid-cols-2 gap-6">
            {pillars.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="bg-white rounded-2xl border border-slate-200 p-7 shadow-sm"
                >
                  <div className="w-11 h-11 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center mb-4">
                    <Icon className="w-5 h-5" />
                  </div>
                  <h2 className="text-xl font-bold text-slate-900 mb-2">
                    {item.title}
                  </h2>
                  <p className="text-slate-600 leading-relaxed text-sm">
                    {item.description}
                  </p>
                </div>
              );
            })}
          </div>

          <div className="mt-12 rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 text-white p-8 sm:p-10 flex flex-col md:flex-row items-center justify-between gap-6">
            <div>
              <h2 className="text-2xl font-extrabold mb-2">
                Ready to start your next shift test?
              </h2>
              <p className="text-blue-100 text-sm flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                Create your free ExamHunt student account in seconds.
              </p>
            </div>
            <Link
              href="/login?mode=register"
              className="bg-white text-blue-700 hover:bg-blue-50 font-bold px-6 py-3 rounded-xl shadow-md transition shrink-0"
            >
              Create Account
            </Link>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
