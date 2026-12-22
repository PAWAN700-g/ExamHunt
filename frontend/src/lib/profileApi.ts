import { apiRequest, getAuthToken, type PaginationMeta } from "./apiClient";

export type StreakData = {
  currentStreak: number;
  longestStreak: number;
  lastActiveDate: string | null;
  isActiveToday: boolean;
  streakHistory: string[];
};

export type UserProfile = {
  id: string;
  email: string;
  fullName: string;
  targetExam: string;
  targetExamDate?: string | null;
  daysRemaining?: number | null;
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

export async function updateProfile(
  data: Partial<
    Pick<UserProfile, "fullName" | "targetExam" | "targetExamDate" | "age" | "school">
  >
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
