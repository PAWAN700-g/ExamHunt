import type { Metadata } from "next";
import { NOINDEX_ROBOTS } from "../../lib/seo";

export const metadata: Metadata = {
  title: "Admin Panel",
  description: "ExamHunt examination and question bank administration workspace.",
  robots: NOINDEX_ROBOTS,
};

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
