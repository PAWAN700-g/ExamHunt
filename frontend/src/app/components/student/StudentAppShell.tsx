"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  AlertTriangle,
  BarChart3,
  BookmarkCheck,
  CalendarCheck2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Compass,
  GraduationCap,
  Home,
  LogOut,
  Menu,
  ShieldCheck,
  SlidersHorizontal,
  User,
  X,
} from "lucide-react";
import {
  fetchCurrentUser,
  getAuthToken,
  isAdminRole,
  logoutUser,
} from "../../../lib/apiClient";
import { useStudentTheme } from "../../../lib/studentTheme";
import { ThemeToggleButton } from "../onboarding/ThemeToggleButton";

const SIDEBAR_COLLAPSE_KEY = "examhunt_sidebar_collapsed";

const TEST_ROUTES = [
  "/pages/dashboard/exam",
  "/pages/dashboard/jee-mains",
  "/pages/dashboard/jee-advanced",
  "/pages/dashboard/ssc-cgl",
  "/pages/dashboard/ssc-chsl",
];

function isExamSessionPath(pathname: string | null): boolean {
  if (!pathname) return false;
  return (
    pathname.includes("/workspace") ||
    pathname.includes("/instructions") ||
    pathname.includes("/result")
  );
}

export function StudentAppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { darkMode, toggleTheme } = useStudentTheme("light");

  const [collapsed, setCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeHash, setActiveHash] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);
  const [hasToken, setHasToken] = useState(false);

  const hideShell = isExamSessionPath(pathname);

  useEffect(() => {
    if (typeof window === "undefined") return;
    setCollapsed(localStorage.getItem(SIDEBAR_COLLAPSE_KEY) === "true");
    setActiveHash(window.location.hash || "");

    const onHashChange = () => setActiveHash(window.location.hash || "");
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, [pathname]);

  useEffect(() => {
    setMobileMenuOpen(false);
    const token = getAuthToken();
    setHasToken(Boolean(token));
    if (!token || hideShell) return;

    const cachedRole =
      typeof window !== "undefined" ? localStorage.getItem("userRole") : null;
    if (isAdminRole(cachedRole)) {
      setIsAdmin(true);
    }

    fetchCurrentUser()
      .then((res) => {
        setIsAdmin(isAdminRole(res?.user?.role));
      })
      .catch(() => {
        // Ignore transient network failures in navigation shell
      });
  }, [pathname, hideShell]);

  const toggleSidebarCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      if (typeof window !== "undefined") {
        localStorage.setItem(SIDEBAR_COLLAPSE_KEY, String(next));
      }
      return next;
    });
  };

  const handleLogout = async () => {
    setMobileMenuOpen(false);
    await logoutUser();
    router.push("/login");
  };

  const navigateToSection = (sectionHash: string) => {
    setMobileMenuOpen(false);
    if (pathname === "/pages/dashboard") {
      window.history.replaceState(null, "", `/pages/dashboard${sectionHash}`);
      setActiveHash(sectionHash);
      const targetId = sectionHash.replace(/^#/, "");
      const el = document.getElementById(targetId);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "start" });
      }
      return;
    }
    router.push(`/pages/dashboard${sectionHash}`);
  };

  const navigateHome = () => {
    setMobileMenuOpen(false);
    if (pathname === "/pages/dashboard") {
      window.history.replaceState(null, "", "/pages/dashboard");
      setActiveHash("");
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    router.push("/pages/dashboard");
  };

  if (hideShell || !hasToken) {
    return <>{children}</>;
  }

  const isTestsActive =
    TEST_ROUTES.some((prefix) => pathname?.startsWith(prefix)) ||
    (pathname === "/pages/dashboard" && activeHash === "#tests-section");
  const isGuideActive =
    pathname === "/pages/dashboard" && activeHash === "#guide-section";
  const isHomeActive =
    pathname === "/pages/dashboard" && !isTestsActive && !isGuideActive;
  const isAnalysisActive = pathname?.startsWith("/pages/dashboard/analysis");
  const isSavedActive = pathname?.startsWith("/pages/dashboard/saved");
  const isRevisionActive = pathname?.startsWith("/pages/dashboard/revision");
  const isProfileActive = pathname?.startsWith("/profile");

  const desktopNavItems = [
    {
      key: "home",
      label: "Home",
      icon: Home,
      active: isHomeActive,
      onClick: navigateHome,
    },
    {
      key: "tests",
      label: "Tests",
      icon: ClipboardList,
      active: isTestsActive,
      onClick: () => navigateToSection("#tests-section"),
    },
    {
      key: "analysis",
      label: "Analysis",
      icon: BarChart3,
      active: Boolean(isAnalysisActive),
      onClick: () => router.push("/pages/dashboard/analysis"),
    },
    {
      key: "saved",
      label: "Saved Questions",
      icon: BookmarkCheck,
      active: Boolean(isSavedActive),
      onClick: () => router.push("/pages/dashboard/saved"),
    },
    {
      key: "revision",
      label: "Revision",
      icon: CalendarCheck2,
      active: Boolean(isRevisionActive),
      onClick: () => router.push("/pages/dashboard/revision"),
    },
    {
      key: "guide",
      label: "Guide",
      icon: Compass,
      active: isGuideActive,
      onClick: () => navigateToSection("#guide-section"),
    },
    {
      key: "profile",
      label: "Profile",
      icon: User,
      active: Boolean(isProfileActive),
      onClick: () => router.push("/profile"),
    },
  ];

  const mobileBottomItems = [
    { key: "home", label: "Home", icon: Home, active: isHomeActive, onClick: navigateHome },
    {
      key: "tests",
      label: "Tests",
      icon: ClipboardList,
      active: isTestsActive,
      onClick: () => navigateToSection("#tests-section"),
    },
    {
      key: "guide",
      label: "Guide",
      icon: Compass,
      active: isGuideActive,
      onClick: () => navigateToSection("#guide-section"),
    },
    {
      key: "analysis",
      label: "Analysis",
      icon: BarChart3,
      active: Boolean(isAnalysisActive),
      onClick: () => router.push("/pages/dashboard/analysis"),
    },
    {
      key: "profile",
      label: "Profile",
      icon: User,
      active: Boolean(isProfileActive),
      onClick: () => router.push("/profile"),
    },
  ];

  const currentPageTitle = isAnalysisActive
    ? "Performance Analysis"
    : isSavedActive
    ? "Saved Questions"
    : isRevisionActive
    ? "Daily Revision"
    : isProfileActive
    ? "Student Profile"
    : isTestsActive
    ? "Tests & Catalogue"
    : isGuideActive
    ? "Student Guide"
    : "Dashboard";

  return (
    <div
      className={`eh-student-shell min-h-screen flex flex-col md:flex-row transition-colors duration-200 ${
        darkMode ? "bg-[#090d1f] text-slate-100" : "bg-[#f8fafc] text-slate-900"
      }`}
    >
      {/* DESKTOP COLLAPSIBLE SIDEBAR */}
      <aside
        aria-label="Primary student sidebar navigation"
        className={`eh-student-sidebar hidden md:flex md:flex-col md:sticky md:top-0 md:h-screen shrink-0 border-r transition-all duration-200 z-30 ${
          collapsed ? "w-20" : "w-64"
        } ${
          darkMode
            ? "border-indigo-500/20 bg-[#0b1026]"
            : "border-slate-200 bg-white"
        }`}
      >
        <div
          className={`flex items-center justify-between h-16 px-4 border-b ${
            darkMode ? "border-indigo-500/20" : "border-slate-100"
          }`}
        >
          <Link
            href="/pages/dashboard"
            className={`flex items-center gap-2.5 min-w-0 ${collapsed ? "mx-auto" : ""}`}
            title="ExamHunt Home"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-md shadow-indigo-600/25">
              <GraduationCap className="h-5 w-5" />
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <span className="text-base font-extrabold tracking-tight block leading-none">
                  Exam<span className="text-indigo-500">Hunt</span>
                </span>
                <span
                  className={`text-[10px] font-semibold uppercase tracking-wider ${
                    darkMode ? "text-slate-400" : "text-slate-500"
                  }`}
                >
                  Student Workspace
                </span>
              </div>
            )}
          </Link>

          {!collapsed && (
            <button
              type="button"
              onClick={toggleSidebarCollapsed}
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
              className={`rounded-lg p-1.5 border transition cursor-pointer ${
                darkMode
                  ? "border-slate-800 bg-[#111833] text-slate-400 hover:text-white"
                  : "border-slate-200 bg-slate-50 text-slate-500 hover:text-slate-900"
              }`}
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          )}
        </div>

        {collapsed && (
          <div className="flex justify-center pt-3">
            <button
              type="button"
              onClick={toggleSidebarCollapsed}
              aria-label="Expand sidebar"
              title="Expand sidebar"
              className={`rounded-lg p-1.5 border transition cursor-pointer ${
                darkMode
                  ? "border-slate-800 bg-[#111833] text-slate-400 hover:text-white"
                  : "border-slate-200 bg-slate-50 text-slate-500 hover:text-slate-900"
              }`}
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1.5">
          {desktopNavItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.key}
                type="button"
                data-tour-id={`nav-${item.key}`}
                onClick={item.onClick}
                title={collapsed ? item.label : undefined}
                aria-current={item.active ? "page" : undefined}
                className={`w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition-all cursor-pointer ${
                  collapsed ? "justify-center" : ""
                } ${
                  item.active
                    ? "bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-md shadow-indigo-600/20"
                    : darkMode
                    ? "text-slate-300 hover:bg-[#111833] hover:text-white"
                    : "text-slate-600 hover:bg-indigo-50/70 hover:text-indigo-700"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>

        <div
          className={`p-3 border-t space-y-2 ${
            darkMode ? "border-indigo-500/20" : "border-slate-100"
          }`}
        >
          {isAdmin && (
            <button
              type="button"
              onClick={() => router.push("/admin")}
              title={collapsed ? "Admin Console" : undefined}
              className={`w-full flex items-center gap-2.5 rounded-xl border px-3 py-2 text-xs font-bold transition cursor-pointer ${
                collapsed ? "justify-center" : ""
              } ${
                darkMode
                  ? "border-indigo-500/35 bg-indigo-500/15 text-indigo-300 hover:bg-indigo-500/25"
                  : "border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
              }`}
            >
              <ShieldCheck className="h-4 w-4 shrink-0" />
              {!collapsed && <span>Admin Console</span>}
            </button>
          )}

          <div
            className={`flex items-center gap-2 ${
              collapsed ? "flex-col" : "justify-between"
            }`}
          >
            <ThemeToggleButton darkMode={darkMode} onToggle={toggleTheme} />
            <button
              type="button"
              onClick={handleLogout}
              title="Sign out"
              className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold transition cursor-pointer ${
                collapsed ? "w-10 h-10 p-0" : "flex-1"
              } ${
                darkMode
                  ? "border-slate-800 bg-[#111833] text-slate-300 hover:border-rose-500/40 hover:text-rose-300"
                  : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-rose-50 hover:text-rose-600"
              }`}
            >
              <LogOut className="h-4 w-4 shrink-0" />
              {!collapsed && <span>Logout</span>}
            </button>
          </div>
        </div>
      </aside>

      {/* MOBILE COMPACT TOP HEADER */}
      <header
        className={`eh-student-topbar md:hidden sticky top-0 z-40 h-14 border-b backdrop-blur-md transition-colors ${
          darkMode
            ? "border-indigo-500/20 bg-[#090d1f]/95 text-slate-100"
            : "border-slate-200 bg-white/95 text-slate-900"
        }`}
      >
        <div className="flex h-full items-center justify-between gap-2 px-3">
          <div className="flex items-center gap-2 min-w-0">
            <Link
              href="/pages/dashboard"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white"
            >
              <GraduationCap className="h-4 w-4" />
            </Link>
            <div className="min-w-0">
              <span className="text-sm font-extrabold truncate block">
                {currentPageTitle}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <ThemeToggleButton
              darkMode={darkMode}
              onToggle={toggleTheme}
              className="h-9 w-9"
            />
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-expanded={mobileMenuOpen}
              aria-label="Open additional navigation menu"
              className={`inline-flex items-center gap-1.5 h-9 rounded-xl border px-3 text-xs font-bold cursor-pointer transition ${
                darkMode
                  ? "border-indigo-500/30 bg-[#111833] text-slate-200"
                  : "border-slate-200 bg-slate-50 text-slate-700"
              }`}
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
              <span>Menu</span>
            </button>
          </div>
        </div>

        {/* MOBILE ADDITIONAL FEATURES DRAWER */}
        {mobileMenuOpen && (
          <div
            className={`border-b px-4 py-3 shadow-xl space-y-2 ${
              darkMode
                ? "border-indigo-500/25 bg-[#111833]"
                : "border-slate-200 bg-white"
            }`}
          >
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  router.push("/pages/dashboard/saved");
                }}
                className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-bold text-left ${
                  darkMode
                    ? "border-slate-800 bg-[#0d142c] text-slate-200"
                    : "border-slate-200 bg-slate-50 text-slate-700"
                }`}
              >
                <BookmarkCheck className="h-4 w-4 text-indigo-400 shrink-0" />
                <span>Saved Questions</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  router.push("/pages/dashboard/revision");
                }}
                className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-bold text-left ${
                  darkMode
                    ? "border-slate-800 bg-[#0d142c] text-slate-200"
                    : "border-slate-200 bg-slate-50 text-slate-700"
                }`}
              >
                <CalendarCheck2 className="h-4 w-4 text-emerald-400 shrink-0" />
                <span>Revision Queue</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  router.push("/pages/dashboard/weak-questions");
                }}
                className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-bold text-left ${
                  darkMode
                    ? "border-slate-800 bg-[#0d142c] text-slate-200"
                    : "border-slate-200 bg-slate-50 text-slate-700"
                }`}
              >
                <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0" />
                <span>Weak Questions</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  router.push("/onboarding?mode=edit");
                }}
                className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-bold text-left ${
                  darkMode
                    ? "border-slate-800 bg-[#0d142c] text-slate-200"
                    : "border-slate-200 bg-slate-50 text-slate-700"
                }`}
              >
                <SlidersHorizontal className="h-4 w-4 text-violet-400 shrink-0" />
                <span>Edit Preferences</span>
              </button>
            </div>

            <div className="flex items-center gap-2 pt-1">
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    router.push("/admin");
                  }}
                  className="flex-1 flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-bold text-white"
                >
                  <ShieldCheck className="h-4 w-4" />
                  <span>Admin Panel</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleLogout}
                className="flex-1 flex items-center justify-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-bold text-rose-400"
              >
                <LogOut className="h-4 w-4" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        )}
      </header>

      {/* MAIN CONTENT AREA WITH SAFE MOBILE BOTTOM PADDING */}
      <div className="flex-1 min-w-0 pb-20 md:pb-0">{children}</div>

      {/* MOBILE BOTTOM NAVIGATION */}
      <nav
        aria-label="Mobile student navigation"
        className={`eh-student-bottomnav md:hidden fixed bottom-0 inset-x-0 z-40 h-16 border-t backdrop-blur-md transition-colors ${
          darkMode
            ? "border-indigo-500/25 bg-[#0b1026]/95 text-slate-300"
            : "border-slate-200 bg-white/95 text-slate-600"
        }`}
      >
        <div className="grid h-full grid-cols-5">
          {mobileBottomItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.key}
                type="button"
                data-tour-id={`mobile-nav-${item.key}`}
                onClick={item.onClick}
                aria-current={item.active ? "page" : undefined}
                className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold transition cursor-pointer ${
                  item.active
                    ? darkMode
                      ? "text-violet-300"
                      : "text-indigo-600"
                    : darkMode
                    ? "text-slate-400"
                    : "text-slate-500"
                }`}
              >
                <div
                  className={`rounded-xl px-2.5 py-1 transition ${
                    item.active
                      ? darkMode
                        ? "bg-indigo-500/25 text-violet-200"
                        : "bg-indigo-50 text-indigo-600"
                      : ""
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </div>
                <span className="truncate max-w-full px-1">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
