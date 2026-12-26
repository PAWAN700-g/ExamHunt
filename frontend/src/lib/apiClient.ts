import { getApiBaseUrl } from "./apiConfig";

export const API_BASE = getApiBaseUrl();

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

export type UserRole = "STUDENT" | "ADMIN" | "SUPER_ADMIN";

export type AuthUser = {
  id: string;
  email: string;
  role: UserRole;
  fullName: string;
  targetExam?: string;
  targetExamSlug?: string | null;
  targetExamSlugs?: string[];
  onboardingCompleted?: boolean;
  onboardingStep?: number;
};

export function isAdminRole(role?: string | null): boolean {
  return role === "ADMIN" || role === "SUPER_ADMIN";
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export function getAuthToken(): string | null {
  if (typeof window === "undefined") return null;
  return (
    localStorage.getItem("token") ||
    localStorage.getItem("backendToken") ||
    null
  );
}

export function setAuthSession(token: string, user: Partial<AuthUser>) {
  if (typeof window === "undefined") return;
  localStorage.setItem("token", token);
  localStorage.setItem("backendToken", token);
  if (user.id) localStorage.setItem("userId", user.id);
  if (user.fullName) localStorage.setItem("displayName", user.fullName);
  if (user.email) localStorage.setItem("userEmail", user.email);
  if (user.role) localStorage.setItem("userRole", user.role);
}

export function clearAuthSession() {
  if (typeof window === "undefined") return;
  localStorage.removeItem("token");
  localStorage.removeItem("backendToken");
  localStorage.removeItem("userId");
  localStorage.removeItem("displayName");
  localStorage.removeItem("userEmail");
  localStorage.removeItem("userRole");
}

export async function apiRequest<T = any>(
  path: string,
  options: RequestInit & { auth?: boolean } = {}
): Promise<T> {
  const { auth = false, headers = {}, ...rest } = options;
  const reqHeaders: Record<string, string> = {
    ...(rest.body ? { "Content-Type": "application/json" } : {}),
    ...(headers as Record<string, string>),
  };

  if (auth) {
    const token = getAuthToken();
    if (!token) {
      throw new ApiError("Not authenticated. Please sign in.", 401);
    }
    reqHeaders.Authorization = `Bearer ${token}`;
  }

  const shouldBypassCache = auth || path.includes("/api/exams/by-slug/");

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...rest,
      ...(shouldBypassCache && !rest.cache ? { cache: "no-store" } : {}),
      headers: reqHeaders,
    });
  } catch {
    throw new ApiError(
      `Could not reach ExamHunt API at ${API_BASE}. Make sure the backend server is running.`,
      0
    );
  }

  const contentType = response.headers.get("content-type") || "";
  const isJson = contentType.includes("application/json");
  const data = isJson ? await response.json() : null;

  if (!response.ok) {
    if (response.status === 401 && auth) {
      clearAuthSession();
    }
    throw new ApiError(
      data?.error || `Request failed with status ${response.status}`,
      response.status
    );
  }

  return (data ?? {}) as T;
}

export async function registerUser(payload: {
  fullName: string;
  email: string;
  password: string;
  targetExam?: string;
}): Promise<{ message: string; token: string; user: AuthUser }> {
  const result = await apiRequest<{
    message: string;
    token: string;
    user: AuthUser;
  }>("/api/auth/register", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  setAuthSession(result.token, result.user);
  return result;
}

export async function loginUser(payload: {
  email: string;
  password: string;
}): Promise<{ message: string; token: string; user: AuthUser }> {
  const result = await apiRequest<{
    message: string;
    token: string;
    user: AuthUser;
  }>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  setAuthSession(result.token, result.user);
  return result;
}

export async function logoutUser(): Promise<void> {
  const token = getAuthToken();
  try {
    if (token) {
      await apiRequest("/api/auth/logout", {
        method: "POST",
        auth: true,
      });
    }
  } catch {
    // Always clear client session even if server is unreachable
  } finally {
    clearAuthSession();
  }
}

export function getSafeImageSrc(
  rawUrl?: string | null,
  allowRelativePath = true
): string | null {
  if (!rawUrl || typeof rawUrl !== "string") return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 500) return null;
  if (/[\x00-\x1f\x7f]/.test(trimmed)) return null;

  if (allowRelativePath && trimmed.startsWith("/")) {
    if (
      trimmed.startsWith("//") ||
      trimmed.includes("..") ||
      trimmed.includes(":")
    ) {
      return null;
    }
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:") {
      return trimmed;
    }
  } catch {
    // Reject malformed URLs
  }
  return null;
}

export async function fetchCurrentUser(): Promise<{ user: AuthUser }> {
  return apiRequest<{ user: AuthUser }>("/api/auth/me", {
    method: "GET",
    auth: true,
  });
}

export async function requestPasswordReset(
  email: string
): Promise<{ message: string }> {
  return apiRequest<{ message: string }>("/api/auth/forgot-password", {
    method: "POST",
    body: JSON.stringify({ email }),
  });
}

export async function confirmPasswordReset(payload: {
  email: string;
  otp: string;
  newPassword: string;
}): Promise<{ message: string }> {
  return apiRequest<{ message: string }>("/api/auth/reset-password", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
