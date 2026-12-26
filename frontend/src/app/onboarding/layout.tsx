import type { Metadata } from "next";
import { NOINDEX_ROBOTS } from "../../lib/seo";

export const metadata: Metadata = {
  title: "Student Onboarding Setup",
  description:
    "Configure your ExamHunt target examinations, daily study goals, and preparation preferences.",
  robots: NOINDEX_ROBOTS,
};

export default function OnboardingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
