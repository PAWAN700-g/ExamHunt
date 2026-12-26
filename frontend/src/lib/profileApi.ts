import { apiRequest, getAuthToken, type PaginationMeta } from "./apiClient";

export type StreakData = {
  currentStreak: number;
  longestStreak: number;
  lastActiveDate: string | null;
  isActiveToday: boolean;
  streakHistory: string[];
};

export type PreparationLevel =
  | "BEGINNER"
  | "INTERMEDIATE"
  | "ADVANCED"
  | "REVISION";

export type PreferredLanguage = "English" | "Hindi" | "Bilingual";

export type TargetExamSummary = {
  id: string;
  slug: string;
  name: string;
  displayName: string;
  categorySlug: string | null;
  categoryName: string | null;
};

export const PREPARATION_LEVEL_OPTIONS: Array<{
  value: PreparationLevel;
  label: string;
  description: string;
}> = [
  {
    value: "BEGINNER",
    label: "Beginner",
    description: "Starting fresh with core syllabus topics and fundamentals.",
  },
  {
    value: "INTERMEDIATE",
    label: "Intermediate",
    description: "Covered core chapters and now building speed and accuracy.",
  },
  {
    value: "ADVANCED",
    label: "Advanced",
    description: "Strong conceptual hold; aiming for top ranks with full mocks.",
  },
  {
    value: "REVISION",
    label: "Revision stage",
    description: "Focused on final syllabus revision, PYQs, and timed analysis.",
  },
];

export const DAILY_STUDY_OPTIONS: Array<{
  minutes: 30 | 60 | 120 | 180 | 240;
  label: string;
  description: string;
}> = [
  { minutes: 30, label: "30 minutes", description: "Quick daily question sprint" },
  { minutes: 60, label: "1 hour", description: "Consistent daily concept practice" },
  { minutes: 120, label: "2 hours", description: "Focused sectional and PYQ drills" },
  { minutes: 180, label: "3 hours", description: "Deep subject mastery & review" },
  { minutes: 240, label: "4+ hours", description: "Full mock simulations & intensive prep" },
];

export const PREFERRED_LANGUAGE_OPTIONS: Array<{
  value: PreferredLanguage;
  label: string;
  description: string;
}> = [
  {
    value: "English",
    label: "English",
    description: "Default study preference for English-medium preparation.",
  },
  {
    value: "Hindi",
    label: "Hindi",
    description: "Saves Hindi as your preferred study language profile setting.",
  },
  {
    value: "Bilingual",
    label: "Bilingual",
    description: "Comfort with both English and Hindi terminology.",
  },
];

export function formatPreparationLevelLabel(level?: string | null): string {
  if (!level) return "Not set";
  const match = PREPARATION_LEVEL_OPTIONS.find((o) => o.value === level);
  return match ? match.label : level;
}

export function formatStudyDurationLabel(minutes?: number | null): string {
  if (!minutes) return "Not set";
  const match = DAILY_STUDY_OPTIONS.find((o) => o.minutes === minutes);
  return match ? match.label : `${minutes} minutes`;
}

export type UserProfile = {
  id: string;
  email: string;
  role?: string;
  fullName: string;
  targetExam: string;
  targetExamSlug?: string | null;
  targetExamSlugs?: string[];
  targetExams?: TargetExamSummary[];
  targetExamDate?: string | null;
  daysRemaining?: number | null;
  preparationLevel?: PreparationLevel | null;
  dailyStudyMinutes?: number | null;
  preferredLanguage?: PreferredLanguage;
  onboardingCompleted?: boolean;
  onboardingStep?: number;
  onboardingCompletedAt?: string | null;
  age: number | null;
  school: string;
  avatarUrl: string | null;
  currentStreak?: number;
  longestStreak?: number;
  lastActiveDate?: string | null;
  streakHistory?: string[];
};

export async function syncUserProfile(data: {
  fullName: string;
  avatarUrl?: string | null;
}): Promise<{ profile: UserProfile }> {
  const result = await apiRequest<{ profile: UserProfile }>(
    "/api/profile/sync",
    {
      method: "POST",
      auth: true,
      body: JSON.stringify(data),
    }
  );
  if (result.profile?.fullName) {
    localStorage.setItem("displayName", result.profile.fullName);
  }
  return result;
}

export async function fetchProfile(): Promise<UserProfile> {
  const result = await apiRequest<{ profile: UserProfile }>("/api/profile", {
    method: "GET",
    auth: true,
  });
  return result.profile;
}

export type UpdateProfilePayload = Partial<
  Pick<
    UserProfile,
    | "fullName"
    | "targetExam"
    | "targetExamSlugs"
    | "targetExamDate"
    | "preparationLevel"
    | "dailyStudyMinutes"
    | "preferredLanguage"
    | "onboardingStep"
    | "onboardingCompleted"
    | "age"
    | "school"
  >
> & {
  skipOnboarding?: boolean;
};

export async function updateProfile(
  data: UpdateProfilePayload
): Promise<UserProfile> {
  const result = await apiRequest<{ profile: UserProfile }>("/api/profile", {
    method: "PATCH",
    auth: true,
    body: JSON.stringify(data),
  });
  localStorage.setItem("displayName", result.profile.fullName);
  return result.profile;
}

export const EXAM_OPTIONS = [
  "JEE Mains",
  "JEE Advanced",
  "SSC CGL",
  "SSC GD Constable",
  "SSC MTS",
  "SSC CPO",
  "RRB NTPC",
  "RRB Group D",
  "RRB ALP",
  "IBPS PO",
  "IBPS Clerk",
  "SBI PO",
  "SBI Clerk",
  "Agniveer Army",
  "Agniveer Navy",
  "Agniveer Air Force",
  "NDA",
  "CDS",
  "AFCAT",
  "CAPF Assistant Commandant",
  "UP Police Constable and SI",
  "Bihar Police Constable and SI",
  "Rajasthan Police Constable and SI",
  "Delhi Police",
  "MP Police Constable and SI",
  "Haryana Police Constable and SI",
  "CTET",
  "State TETs",
  "CUET",
  "UP Lekhpal",
  "Patwari",
  "State PSC Prelims",
];

export type TestAttemptItem = {
  id: string;
  examName: string;
  shiftName: string;
  score: number;
  maxMarks: number;
  percentage: number;
  submittedAt: string;
  correctCount: number;
  incorrectCount: number;
  unattemptedCount: number;
};

export type PerformanceSummary = {
  highestScoresByExam: Record<
    string,
    {
      score: number;
      maxMarks: number;
      percentage: number;
      shiftName: string;
      date: string;
    }
  >;
  overallMaxScore: number;
  totalTestsTaken: number;
  averagePercentage: number;
  availableExams?: string[];
  attempts: TestAttemptItem[];
  pagination?: PaginationMeta;
};

export async function fetchTestPerformance(params?: {
  page?: number;
  limit?: number;
  sort?: "asc" | "desc";
  exam?: string;
}): Promise<PerformanceSummary> {
  if (!getAuthToken()) {
    return {
      highestScoresByExam: {},
      overallMaxScore: 0,
      totalTestsTaken: 0,
      averagePercentage: 0,
      attempts: [],
    };
  }

  const qs = new URLSearchParams();
  if (params?.page) qs.set("page", String(params.page));
  if (params?.limit) qs.set("limit", String(params.limit));
  if (params?.sort) qs.set("sort", params.sort);
  if (params?.exam && params.exam !== "All") qs.set("exam", params.exam);
  const suffix = qs.toString() ? `?${qs.toString()}` : "";

  try {
    const result = await apiRequest<{ performance: PerformanceSummary }>(
      `/api/profile/attempts${suffix}`,
      {
        method: "GET",
        auth: true,
      }
    );
    return result.performance;
  } catch (err) {
    console.warn("Unable to load test performance:", err);
    throw err;
  }
}

export async function fetchStreakData(): Promise<StreakData> {
  if (!getAuthToken()) {
    const todayStr = new Date().toISOString().split("T")[0];
    return {
      currentStreak: 1,
      longestStreak: 1,
      lastActiveDate: new Date().toISOString(),
      isActiveToday: true,
      streakHistory: [todayStr],
    };
  }

  try {
    const result = await apiRequest<{ streak: StreakData }>(
      "/api/profile/streak",
      {
        method: "GET",
        auth: true,
      }
    );
    return result.streak;
  } catch (err) {
    console.warn("Fallback streak data used:", err);
    const todayStr = new Date().toISOString().split("T")[0];
    return {
      currentStreak: 1,
      longestStreak: 1,
      lastActiveDate: new Date().toISOString(),
      isActiveToday: true,
      streakHistory: [todayStr],
    };
  }
}

export async function recordDailyCheckIn(): Promise<StreakData> {
  const result = await apiRequest<{ streak: StreakData }>(
    "/api/profile/streak/check-in",
    {
      method: "POST",
      auth: true,
    }
  );
  return result.streak;
}
