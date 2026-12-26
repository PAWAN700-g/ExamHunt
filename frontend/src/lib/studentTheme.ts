"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type StudentTheme = "dark" | "light";

const THEME_STORAGE_KEY = "examhunt_student_theme";
const THEME_EVENT_NAME = "examhunt-theme-change";

export function getStoredStudentTheme(defaultTheme: StudentTheme = "dark"): StudentTheme {
  if (typeof window === "undefined") return defaultTheme;
  const saved = localStorage.getItem(THEME_STORAGE_KEY);
  if (saved === "dark" || saved === "light") return saved;
  return defaultTheme;
}

export function setStoredStudentTheme(nextTheme: StudentTheme) {
  if (typeof window === "undefined") return;
  localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
  document.documentElement.setAttribute("data-student-theme", nextTheme);
  window.dispatchEvent(new CustomEvent<StudentTheme>(THEME_EVENT_NAME, { detail: nextTheme }));
}

export function useStudentTheme(defaultTheme: StudentTheme = "dark") {
  const [theme, setThemeState] = useState<StudentTheme>(defaultTheme);
  const themeRef = useRef<StudentTheme>(defaultTheme);

  useEffect(() => {
    const initial = getStoredStudentTheme(defaultTheme);
    themeRef.current = initial;
    document.documentElement.setAttribute("data-student-theme", initial);
    setThemeState(initial);

    const handleStorage = (event: StorageEvent) => {
      if (event.key === THEME_STORAGE_KEY && (event.newValue === "dark" || event.newValue === "light")) {
        themeRef.current = event.newValue;
        document.documentElement.setAttribute("data-student-theme", event.newValue);
        setThemeState(event.newValue);
      }
    };

    const handleCustom = (event: Event) => {
      const detail = (event as CustomEvent<StudentTheme>).detail;
      if (detail === "dark" || detail === "light") {
        themeRef.current = detail;
        document.documentElement.setAttribute("data-student-theme", detail);
        setThemeState(detail);
      }
    };

    window.addEventListener("storage", handleStorage);
    window.addEventListener(THEME_EVENT_NAME, handleCustom);
    return () => {
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener(THEME_EVENT_NAME, handleCustom);
    };
  }, [defaultTheme]);

  const setTheme = useCallback((next: StudentTheme) => {
    themeRef.current = next;
    setThemeState(next);
    setStoredStudentTheme(next);
  }, []);

  const toggleTheme = useCallback(() => {
    const next: StudentTheme = themeRef.current === "dark" ? "light" : "dark";
    themeRef.current = next;
    setThemeState(next);
    setStoredStudentTheme(next);
  }, []);

  return {
    theme,
    darkMode: theme === "dark",
    setTheme,
    toggleTheme,
  };
}
