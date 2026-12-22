export const SITE_URL = "https://exam-hunt-ybiy.vercel.app";
export const SITE_NAME = "ExamHunt";
export const DEFAULT_OG_IMAGE = "/hero-study.png";
export const DEFAULT_LOGO_URL = `${SITE_URL}/examhunt-logo.svg`;

export const DEFAULT_TITLE =
  "ExamHunt | Competitive Exam Practice & CBT Mock Test Platform";
export const DEFAULT_DESCRIPTION =
  "ExamHunt is a computer-based mock test and competitive exam preparation platform supporting JEE, SSC, Railway, Banking, Defence, Police, Teaching, CUET, and State Government exam categories with structured practice tools and performance analytics.";

export const NOINDEX_ROBOTS = {
  index: false,
  follow: false,
  nocache: true,
  googleBot: {
    index: false,
    follow: false,
    noimageindex: true,
  },
} as const;
