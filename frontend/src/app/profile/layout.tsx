import type { Metadata } from "next";
import { NOINDEX_ROBOTS } from "../../lib/seo";
import { StudentAppShell } from "../components/student/StudentAppShell";

export const metadata: Metadata = {
  title: "Student Profile",
  description: "Manage your ExamHunt student profile and attempt history.",
  robots: NOINDEX_ROBOTS,
};

export default function ProfileLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <StudentAppShell>{children}</StudentAppShell>;
}
