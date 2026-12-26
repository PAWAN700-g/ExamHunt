import type { Metadata } from "next";
import { NOINDEX_ROBOTS } from "../../../lib/seo";
import { StudentAppShell } from "../../components/student/StudentAppShell";

export const metadata: Metadata = {
  title: "Student Dashboard & Exam Workspace",
  description:
    "Authenticated student dashboard, mock exam instructions, live CBT sessions, and performance analytics on ExamHunt.",
  robots: NOINDEX_ROBOTS,
};

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <StudentAppShell>{children}</StudentAppShell>;
}
