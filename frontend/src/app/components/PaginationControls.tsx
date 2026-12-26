"use client";

import React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { PaginationMeta } from "../../lib/apiClient";

export function PaginationControls({
  pagination,
  loading = false,
  onPageChange,
  itemLabel = "records",
  darkMode = false,
  className = "",
}: {
  pagination?: PaginationMeta | null;
  loading?: boolean;
  onPageChange: (page: number) => void;
  itemLabel?: string;
  darkMode?: boolean;
  className?: string;
}) {
  if (!pagination || pagination.total <= 0) {
    return null;
  }

  const { page, totalPages, total, hasPrevPage, hasNextPage } = pagination;
  const safeTotalPages = Math.max(1, totalPages || 1);

  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs shadow-xs ${
        darkMode
          ? "border-slate-800 bg-[#111833] text-slate-300"
          : "border-slate-200 bg-white text-slate-600"
      } ${className}`}
    >
      <p className="font-semibold">
        Page{" "}
        <strong className={darkMode ? "text-white" : "text-slate-900"}>
          {page}
        </strong>{" "}
        of{" "}
        <strong className={darkMode ? "text-white" : "text-slate-900"}>
          {safeTotalPages}
        </strong>{" "}
        <span className="text-slate-400">
          ({total} {itemLabel})
        </span>
      </p>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onPageChange(Math.max(1, page - 1))}
          disabled={loading || !hasPrevPage || page <= 1}
          aria-label="Previous page"
          className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 font-bold transition disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer ${
            darkMode
              ? "border-slate-700 bg-slate-900/70 text-slate-200 hover:bg-slate-800"
              : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
          }`}
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          <span>Previous</span>
        </button>

        <button
          type="button"
          onClick={() => onPageChange(Math.min(safeTotalPages, page + 1))}
          disabled={loading || !hasNextPage || page >= safeTotalPages}
          aria-label="Next page"
          className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 font-bold transition disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer ${
            darkMode
              ? "border-slate-700 bg-slate-900/70 text-slate-200 hover:bg-slate-800"
              : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
          }`}
        >
          <span>Next</span>
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
