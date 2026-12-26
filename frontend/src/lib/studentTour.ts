export type TourLifecycleStatus = "completed" | "dismissed";

export interface StoredTourRecord {
  status: TourLifecycleStatus;
  updatedAt: string;
  version: number;
}

const TOUR_STATUS_PREFIX = "examhunt_tour_v1_status:";
const TOUR_PENDING_PREFIX = "examhunt_tour_v1_pending:";
const TOUR_FORCE_KEY = "examhunt_tour_v1_force";
export const TOUR_START_EVENT = "examhunt-start-website-tour";

export function resolveTourUserKey(
  userId?: string | null,
  email?: string | null
): string | null {
  const cleanId = typeof userId === "string" ? userId.trim() : "";
  if (cleanId) return `id:${cleanId}`;

  const cleanEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
  if (cleanEmail) return `email:${cleanEmail}`;

  if (typeof window === "undefined") return null;
  const storedId = localStorage.getItem("userId")?.trim();
  if (storedId) return `id:${storedId}`;
  const storedEmail = localStorage.getItem("userEmail")?.trim().toLowerCase();
  if (storedEmail) return `email:${storedEmail}`;

  return null;
}

export function getTourStatus(userKey: string | null): StoredTourRecord | null {
  if (typeof window === "undefined" || !userKey) return null;
  try {
    const raw = localStorage.getItem(`${TOUR_STATUS_PREFIX}${userKey}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredTourRecord;
    if (
      parsed &&
      (parsed.status === "completed" || parsed.status === "dismissed")
    ) {
      return parsed;
    }
  } catch {
    // Ignore malformed local state
  }
  return null;
}

export function saveTourStatus(
  userKey: string | null,
  status: TourLifecycleStatus
): void {
  if (typeof window === "undefined" || !userKey) return;
  try {
    const record: StoredTourRecord = {
      status,
      updatedAt: new Date().toISOString(),
      version: 1,
    };
    localStorage.setItem(
      `${TOUR_STATUS_PREFIX}${userKey}`,
      JSON.stringify(record)
    );
    localStorage.removeItem(`${TOUR_PENDING_PREFIX}${userKey}`);
  } catch {
    // Ignore storage quota errors
  }
}

export function setPendingOnboardingTour(userKey: string | null): void {
  if (typeof window === "undefined" || !userKey) return;
  try {
    if (getTourStatus(userKey)) return;
    localStorage.setItem(`${TOUR_PENDING_PREFIX}${userKey}`, "true");
  } catch {
    // Ignore storage quota errors
  }
}

export function hasPendingOnboardingTour(userKey: string | null): boolean {
  if (typeof window === "undefined" || !userKey) return false;
  try {
    if (getTourStatus(userKey)) return false;
    return localStorage.getItem(`${TOUR_PENDING_PREFIX}${userKey}`) === "true";
  } catch {
    return false;
  }
}

export function clearPendingOnboardingTour(userKey: string | null): void {
  if (typeof window === "undefined" || !userKey) return;
  try {
    localStorage.removeItem(`${TOUR_PENDING_PREFIX}${userKey}`);
  } catch {
    // Ignore
  }
}

export function clearTourStatusForRestart(userKey: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (userKey) {
      localStorage.removeItem(`${TOUR_STATUS_PREFIX}${userKey}`);
      localStorage.removeItem(`${TOUR_PENDING_PREFIX}${userKey}`);
    }
    localStorage.setItem(TOUR_FORCE_KEY, "true");
  } catch {
    // Ignore
  }
}

export function hasForceTourStart(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return localStorage.getItem(TOUR_FORCE_KEY) === "true";
  } catch {
    return false;
  }
}

export function clearForceTourStart(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(TOUR_FORCE_KEY);
  } catch {
    // Ignore
  }
}

export function triggerManualTourRestart(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(TOUR_START_EVENT));
}
