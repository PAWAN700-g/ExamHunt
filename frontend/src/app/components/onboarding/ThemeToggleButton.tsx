"use client";

import React from "react";
import { Moon, Sun } from "lucide-react";

interface ThemeToggleButtonProps {
  darkMode: boolean;
  onToggle: () => void;
  className?: string;
}

export function ThemeToggleButton({
  darkMode,
  onToggle,
  className = "",
}: ThemeToggleButtonProps) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={darkMode ? "Switch to light mode" : "Switch to dark mode"}
      title={darkMode ? "Switch to light mode" : "Switch to dark mode"}
      className={`inline-flex h-10 w-10 items-center justify-center rounded-xl border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
        darkMode
          ? "border-indigo-500/30 bg-[#111833] text-amber-300 hover:border-indigo-400/60 hover:bg-[#182247]"
          : "border-slate-200 bg-white text-slate-700 hover:border-indigo-300 hover:bg-slate-50"
      } ${className}`}
    >
      {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </button>
  );
}
