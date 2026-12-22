"use client";

import React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { PaginationMeta } from "../../lib/apiClient";

export function PaginationControls({
  pagination,
  loading = false,
  onPageChange,
  itemLabel = "records",
  className = "",
}: {
  pagination?: PaginationMeta | null;
  loading?: boolean;
  onPageChange: (page: number) => void;
  itemLabel?: string;
  className?: string;
}) {
  if (!pagination || pagination.total <= 0) {
    return null;
  }

  const { page, totalPages, total, hasPrevPage, hasNextPage } = pagination;
  const safeTotalPages = Math.max(1, totalPages || 1);

  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-xs shadow-xs ${className}`}
    >
      <p className="font-semibold text-slate-600">
        Page <strong className="text-slate-900">{page}</strong> of{" "}
        <strong className="text-slate-900">{safeTotalPages}</strong>{" "}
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
          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-bold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          <span>Previous</span>
        </button>

        <button
          type="button"
          onClick={() => onPageChange(Math.min(safeTotalPages, page + 1))}
          disabled={loading || !hasNextPage || page >= safeTotalPages}
          aria-label="Next page"
          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-bold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
        >
          <span>Next</span>
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
