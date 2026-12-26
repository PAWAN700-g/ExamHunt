"use client";

import React, { useMemo, useState } from "react";
import {
  Check,
  CheckCircle2,
  Clock,
  Layers,
  Lock,
  Search,
  Sparkles,
  Star,
  X,
} from "lucide-react";
import type {
  CatalogCategoryGroup,
  CatalogExamSummary,
} from "../../../lib/examCatalogApi";

export const MAX_TARGET_EXAMS = 10;

interface ExamMultiSelectStepProps {
  categories: CatalogCategoryGroup[];
  selectedSlugs: string[];
  onChangeSelectedSlugs: (next: string[]) => void;
  darkMode: boolean;
  maxSelections?: number;
}

export function ExamMultiSelectStep({
  categories,
  selectedSlugs,
  onChangeSelectedSlugs,
  darkMode,
  maxSelections = MAX_TARGET_EXAMS,
}: ExamMultiSelectStepProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [onlyLive, setOnlyLive] = useState(false);
  const [limitNotice, setLimitNotice] = useState("");

  const examBySlug = useMemo(() => {
    const map = new Map<string, CatalogExamSummary>();
    for (const cat of categories) {
      for (const exam of cat.exams) {
        if (exam.slug) map.set(exam.slug, exam);
      }
    }
    return map;
  }, [categories]);

  const filteredCategories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return categories
      .filter((cat) => selectedCategory === "all" || cat.slug === selectedCategory)
      .map((cat) => ({
        ...cat,
        exams: cat.exams.filter((exam) => {
          if (onlyLive && !exam.isAvailable) return false;
          if (!q) return true;
          return `${exam.displayName} ${exam.name} ${cat.name} ${exam.description || ""}`
            .toLowerCase()
            .includes(q);
        }),
      }))
      .filter((cat) => cat.exams.length > 0);
  }, [categories, selectedCategory, searchQuery, onlyLive]);

  const toggleExam = (slug: string) => {
    if (!slug) return;
    setLimitNotice("");
    if (selectedSlugs.includes(slug)) {
      onChangeSelectedSlugs(selectedSlugs.filter((s) => s !== slug));
      return;
    }
    if (selectedSlugs.length >= maxSelections) {
      setLimitNotice(`You can select up to ${maxSelections} examinations at a time.`);
      return;
    }
    onChangeSelectedSlugs([...selectedSlugs, slug]);
  };

  const makePrimary = (slug: string) => {
    if (!selectedSlugs.includes(slug) || selectedSlugs[0] === slug) return;
    onChangeSelectedSlugs([slug, ...selectedSlugs.filter((s) => s !== slug)]);
  };

  return (
    <div className="space-y-5">
      {/* Selected Order Queue */}
      <div
        className={`rounded-2xl border p-4 transition-colors ${
          darkMode
            ? "border-indigo-500/25 bg-[#0d142c]"
            : "border-indigo-100 bg-indigo-50/50"
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
          <div className="flex items-center gap-2">
            <Sparkles
              className={`h-4 w-4 ${darkMode ? "text-violet-400" : "text-indigo-600"}`}
            />
            <span
              className={`text-xs font-bold uppercase tracking-wider ${
                darkMode ? "text-slate-200" : "text-slate-700"
              }`}
            >
              Selected Target Exams ({selectedSlugs.length}/{maxSelections})
            </span>
          </div>
          {selectedSlugs.length > 1 && (
            <span
              className={`text-xs ${darkMode ? "text-slate-400" : "text-slate-500"}`}
            >
              Click any secondary badge to set it as your primary target
            </span>
          )}
        </div>

        {selectedSlugs.length === 0 ? (
          <p className={`text-xs ${darkMode ? "text-slate-400" : "text-slate-500"}`}>
            Select one or more examinations below. Your first selection becomes your
            primary dashboard focus.
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {selectedSlugs.map((slug, idx) => {
              const exam = examBySlug.get(slug);
              const label = exam?.displayName || slug;
              const isPrimary = idx === 0;
              return (
                <div
                  key={slug}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all ${
                    isPrimary
                      ? darkMode
                        ? "border-violet-400/70 bg-gradient-to-r from-indigo-600/40 to-violet-600/40 text-white shadow-sm shadow-violet-500/20"
                        : "border-indigo-500 bg-indigo-600 text-white shadow-xs"
                      : darkMode
                      ? "border-slate-700 bg-[#111833] text-slate-200 hover:border-indigo-400/60"
                      : "border-slate-200 bg-white text-slate-700 hover:border-indigo-300"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => !isPrimary && makePrimary(slug)}
                    title={
                      isPrimary
                        ? "Primary Target Exam"
                        : `Make ${label} your primary target`
                    }
                    className={`inline-flex items-center gap-1.5 text-left ${
                      isPrimary ? "cursor-default" : "cursor-pointer"
                    }`}
                  >
                    {isPrimary ? (
                      <Star className="h-3.5 w-3.5 fill-amber-300 text-amber-300" />
                    ) : (
                      <span className="opacity-60">#{idx + 1}</span>
                    )}
                    <span>{label}</span>
                    {isPrimary && (
                      <span
                        className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                          darkMode
                            ? "bg-violet-500/40 text-violet-100"
                            : "bg-white/20 text-white"
                        }`}
                      >
                        Primary
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleExam(slug)}
                    aria-label={`Remove ${label}`}
                    className={`ml-0.5 rounded-md p-0.5 transition cursor-pointer ${
                      isPrimary
                        ? "hover:bg-white/20"
                        : darkMode
                        ? "text-slate-400 hover:bg-slate-800 hover:text-white"
                        : "text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                    }`}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {limitNotice && (
          <p className="mt-2.5 text-xs font-semibold text-amber-400" role="alert">
            {limitNotice}
          </p>
        )}
      </div>

      {/* Search & Filter Bar */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search
            className={`pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 ${
              darkMode ? "text-slate-400" : "text-slate-400"
            }`}
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search exams (e.g., JEE, SSC CGL, RRB, IBPS, NDA, CUET)..."
            aria-label="Search examinations"
            className={`w-full rounded-xl border py-2.5 pl-10 pr-4 text-sm outline-none transition-colors focus:ring-2 ${
              darkMode
                ? "border-indigo-500/25 bg-[#111833] text-slate-100 placeholder:text-slate-400 focus:border-violet-400 focus:ring-violet-500/25"
                : "border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-indigo-500/20"
            }`}
          />
        </div>

        <button
          type="button"
          onClick={() => setOnlyLive((prev) => !prev)}
          aria-pressed={onlyLive}
          className={`inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
            onlyLive
              ? "border-emerald-500/60 bg-emerald-500/15 text-emerald-400"
              : darkMode
              ? "border-indigo-500/25 bg-[#111833] text-slate-300 hover:border-indigo-400/50"
              : "border-slate-200 bg-white text-slate-700 hover:border-indigo-300"
          }`}
        >
          <CheckCircle2 className="h-4 w-4" />
          <span>With Live Papers Only</span>
        </button>
      </div>

      {/* Category Filter Pills */}
      <div
        className="flex flex-wrap items-center gap-2"
        role="tablist"
        aria-label="Examination categories"
      >
        <button
          type="button"
          role="tab"
          aria-selected={selectedCategory === "all"}
          onClick={() => setSelectedCategory("all")}
          className={`shrink-0 rounded-xl border px-3.5 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
            selectedCategory === "all"
              ? "border-violet-500 bg-gradient-to-r from-indigo-600 to-violet-600 text-white"
              : darkMode
              ? "border-slate-800 bg-[#111833] text-slate-300 hover:border-indigo-500/40"
              : "border-slate-200 bg-white text-slate-600 hover:border-indigo-300"
          }`}
        >
          All Categories
        </button>
        {categories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            role="tab"
            aria-selected={selectedCategory === cat.slug}
            onClick={() => setSelectedCategory(cat.slug)}
            className={`shrink-0 rounded-xl border px-3.5 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
              selectedCategory === cat.slug
                ? "border-violet-500 bg-gradient-to-r from-indigo-600 to-violet-600 text-white"
                : darkMode
                ? "border-slate-800 bg-[#111833] text-slate-300 hover:border-indigo-500/40"
                : "border-slate-200 bg-white text-slate-600 hover:border-indigo-300"
            }`}
          >
            {cat.name}
          </button>
        ))}
      </div>

      {/* Grouped Catalog Exam Cards */}
      {filteredCategories.length === 0 ? (
        <div
          className={`rounded-2xl border p-8 text-center ${
            darkMode
              ? "border-slate-800 bg-[#111833] text-slate-400"
              : "border-slate-200 bg-white text-slate-500"
          }`}
        >
          <p className="text-sm font-semibold">No matching examinations found.</p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery("");
              setSelectedCategory("all");
              setOnlyLive(false);
            }}
            className="mt-3 text-xs font-bold text-indigo-400 hover:underline cursor-pointer"
          >
            Reset search &amp; filters
          </button>
        </div>
      ) : (
        <div className="space-y-6 max-h-[420px] overflow-y-auto pr-1">
          {filteredCategories.map((cat) => (
            <div key={cat.id} className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3
                  className={`text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5 ${
                    darkMode ? "text-indigo-300" : "text-indigo-700"
                  }`}
                >
                  <Layers className="h-3.5 w-3.5" />
                  <span>{cat.name}</span>
                </h3>
                <span
                  className={`text-[11px] font-medium ${
                    darkMode ? "text-slate-400" : "text-slate-500"
                  }`}
                >
                  {cat.exams.length} {cat.exams.length === 1 ? "exam" : "exams"}
                </span>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {cat.exams.map((exam) => {
                  const selectedIndex = selectedSlugs.indexOf(exam.slug);
                  const isSelected = selectedIndex !== -1;
                  const isPrimary = selectedIndex === 0;

                  return (
                    <button
                      key={exam.id}
                      type="button"
                      role="checkbox"
                      aria-checked={isSelected}
                      onClick={() => toggleExam(exam.slug)}
                      className={`group text-left rounded-2xl border p-4 transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 flex flex-col justify-between gap-3 ${
                        isSelected
                          ? darkMode
                            ? "border-violet-400 bg-gradient-to-br from-indigo-950/90 to-[#191d46] ring-1 ring-violet-400/50 shadow-md shadow-indigo-950/50"
                            : "border-indigo-500 bg-indigo-50/80 ring-1 ring-indigo-500/40 shadow-xs"
                          : darkMode
                          ? "border-slate-800 bg-[#111833] hover:border-indigo-500/50 hover:bg-[#151e3e]"
                          : "border-slate-200 bg-white hover:border-indigo-300 hover:bg-slate-50/70"
                      }`}
                    >
                      <div className="space-y-2 w-full">
                        <div className="flex items-start justify-between gap-2">
                          <span
                            className={`text-sm font-bold leading-snug ${
                              darkMode ? "text-white" : "text-slate-900"
                            }`}
                          >
                            {exam.displayName}
                          </span>
                          <span
                            className={`shrink-0 flex h-5 w-5 items-center justify-center rounded-md border transition-colors ${
                              isSelected
                                ? "border-violet-400 bg-gradient-to-br from-indigo-500 to-violet-600 text-white"
                                : darkMode
                                ? "border-slate-700 bg-slate-900/60"
                                : "border-slate-300 bg-slate-50"
                            }`}
                          >
                            {isSelected && <Check className="h-3.5 w-3.5" />}
                          </span>
                        </div>

                        {exam.description && (
                          <p
                            className={`text-xs line-clamp-2 leading-relaxed ${
                              darkMode ? "text-slate-400" : "text-slate-500"
                            }`}
                          >
                            {exam.description}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1 w-full">
                        <span
                          className={`inline-flex items-center gap-1 text-[11px] font-medium ${
                            darkMode ? "text-slate-400" : "text-slate-500"
                          }`}
                        >
                          <Clock className="h-3 w-3" />
                          {exam.defaultDurationMinutes}m
                        </span>

                        <div className="flex items-center gap-1.5">
                          {isPrimary && (
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                darkMode
                                  ? "bg-violet-500/30 text-violet-200 border border-violet-400/40"
                                  : "bg-indigo-600 text-white"
                              }`}
                            >
                              Primary
                            </span>
                          )}
                          {exam.isAvailable ? (
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                darkMode
                                  ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                                  : "bg-emerald-50 text-emerald-700 border border-emerald-200"
                              }`}
                            >
                              {exam.publishedPapersCount} Live
                            </span>
                          ) : (
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                darkMode
                                  ? "bg-slate-800 text-slate-400"
                                  : "bg-slate-100 text-slate-500"
                              }`}
                            >
                              <Lock className="h-2.5 w-2.5" />
                              Catalog
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
