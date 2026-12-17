import type { Metadata } from "next";
import "./globals.css";
import "katex/dist/katex.min.css";
import { Providers } from "./components/Providers";

export const metadata: Metadata = {
  title: {
    default: "ExamHunt | Competitive Exam Practice & CBT Mock Test Platform",
    template: "%s | ExamHunt",
  },
  description:
    "ExamHunt is an independent exam preparation platform for JEE Mains, JEE Advanced, SSC CGL, and SSC CHSL with realistic CBT mock tests, LaTeX equations, and streak analytics.",
  keywords: [
    "ExamHunt",
    "JEE Mains mock test",
    "SSC CGL previous year papers",
    "CBT exam simulator",
    "competitive exam preparation",
  ],
  openGraph: {
    title: "ExamHunt | Competitive Exam Practice & CBT Mock Test Platform",
    description:
      "Prepare smarter with realistic CBT mock exams, instant score evaluation, and daily study streaks on ExamHunt.",
    type: "website",
    siteName: "ExamHunt",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
