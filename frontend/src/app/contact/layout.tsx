import type { Metadata } from "next";
import { DEFAULT_OG_IMAGE, SITE_NAME, SITE_URL } from "../../lib/seo";

const CONTACT_TITLE = "Contact & Student Support";
const CONTACT_DESCRIPTION =
  "Reach ExamHunt support for student account assistance, mock test feedback, or technical inquiries about competitive exam preparation on the platform.";

export const metadata: Metadata = {
  title: CONTACT_TITLE,
  description: CONTACT_DESCRIPTION,
  alternates: {
    canonical: "/contact",
  },
  openGraph: {
    type: "website",
    url: `${SITE_URL}/contact`,
    siteName: SITE_NAME,
    title: `${CONTACT_TITLE} | ${SITE_NAME}`,
    description: CONTACT_DESCRIPTION,
    images: [
      {
        url: DEFAULT_OG_IMAGE,
        alt: "Contact ExamHunt support",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: `${CONTACT_TITLE} | ${SITE_NAME}`,
    description: CONTACT_DESCRIPTION,
    images: [DEFAULT_OG_IMAGE],
  },
};

export default function ContactLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
