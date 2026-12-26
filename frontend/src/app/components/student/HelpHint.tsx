"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import { HelpCircle, X } from "lucide-react";

export function HelpHint({
  title,
  explanation,
  darkMode = false,
  align = "right",
}: {
  title: string;
  explanation: string;
  darkMode?: boolean;
  align?: "left" | "right";
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLSpanElement | null>(null);
  const popoverId = useId();

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
      }
    };

    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
    };
  }, [open]);

  return (
    <span ref={containerRef} className="relative inline-flex items-center align-middle">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        aria-expanded={open}
        aria-controls={open ? popoverId : undefined}
        aria-label={`Help: ${title}`}
        title={`About ${title}`}
        className={`inline-flex h-5 w-5 items-center justify-center rounded-full border text-[11px] font-bold transition cursor-pointer ${
          open
            ? "border-indigo-500 bg-indigo-600 text-white"
            : darkMode
            ? "border-slate-700 bg-[#0b1026] text-slate-300 hover:border-indigo-400 hover:text-white"
            : "border-slate-300 bg-white text-slate-500 hover:border-indigo-400 hover:text-indigo-700"
        }`}
      >
        <HelpCircle className="h-3.5 w-3.5" />
      </button>

      {open && (
        <span
          id={popoverId}
          role="dialog"
          aria-label={title}
          onClick={(e) => e.stopPropagation()}
          className={`absolute top-full mt-2 z-50 w-64 max-w-[calc(100vw-2rem)] rounded-2xl border p-3.5 text-left shadow-xl ${
            align === "left" ? "left-0" : "right-0"
          } ${
            darkMode
              ? "border-indigo-500/40 bg-[#111833] text-slate-100"
              : "border-slate-200 bg-white text-slate-900"
          }`}
        >
          <span className="flex items-start justify-between gap-2 mb-1">
            <span className="text-xs font-extrabold leading-tight text-indigo-400">
              {title}
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close help"
              className="rounded p-0.5 text-slate-400 hover:text-indigo-400 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </span>
          <span
            className={`block text-[11px] font-medium leading-relaxed ${
              darkMode ? "text-slate-300" : "text-slate-600"
            }`}
          >
            {explanation}
          </span>
        </span>
      )}
    </span>
  );
}
