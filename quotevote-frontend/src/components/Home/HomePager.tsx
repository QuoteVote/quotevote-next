"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import type { HomePagerProps } from "@/types/home";

const BOX =
  "qv-home-page inline-flex h-11 min-w-11 cursor-pointer items-center justify-center gap-1.5 rounded-xl border-[length:var(--shell-border-w)] border-[var(--shell-line)] bg-[var(--shell-surface)] px-3 text-base font-semibold text-[var(--shell-ink)] hover:bg-[var(--shell-hover)] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-[var(--shell-surface)]";

/** 1 2 3 4 5 … 16: the first pages around the current one, then the last. */
export function pageItems(page: number, totalPages: number): (number | "gap")[] {
  if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i + 1);
  const start = Math.max(1, Math.min(page - 2, totalPages - 5));
  const items: (number | "gap")[] = Array.from({ length: 5 }, (_, i) => start + i);
  if (start > 1) items.unshift(1, ...(start > 2 ? (["gap"] as const) : []));
  const last = items[items.length - 1] as number;
  if (last < totalPages)
    items.push(...(last < totalPages - 1 ? (["gap"] as const) : []), totalPages);
  return items;
}

/** Previous, page numbers and Next under the feed. */
export function HomePager({ page, totalPages, onPage }: HomePagerProps) {
  if (totalPages <= 1) return null;
  return (
    <nav aria-label="Pages" className="flex items-center justify-center gap-2 py-2 sm:gap-4">
      <button
        type="button"
        className={cn(BOX, "px-4 text-[var(--shell-muted)]")}
        disabled={page <= 1}
        onClick={() => onPage(page - 1)}
        aria-label="Previous page"
      >
        <ChevronLeft className="size-4" aria-hidden="true" />
        <span className="hidden sm:inline">Previous</span>
      </button>
      <div className="flex items-center gap-1.5 sm:gap-3">
        {pageItems(page, totalPages).map((n, i) =>
          n === "gap" ? (
            <span
              key={`gap-${i}`}
              aria-hidden="true"
              className="w-6 text-center font-bold max-sm:hidden"
            >
              …
            </span>
          ) : (
            <button
              key={n}
              type="button"
              aria-label={`Page ${n}`}
              aria-current={n === page ? "page" : undefined}
              onClick={() => onPage(n)}
              className={cn(
                BOX,
                "max-sm:hidden",
                n === page &&
                  "border-[var(--shell-primary)] bg-[var(--shell-primary)] text-[var(--shell-primary-ink)] max-sm:inline-flex hover:bg-[var(--shell-primary-hover)]"
              )}
            >
              {n}
            </button>
          )
        )}
        {/* Phones show only the current page, so say how many there are. */}
        <span className="text-base font-semibold whitespace-nowrap text-[var(--shell-ink-2)] sm:hidden">
          of {totalPages}
        </span>
      </div>
      <button
        type="button"
        className={cn(BOX, "px-4 text-[var(--shell-primary)]")}
        disabled={page >= totalPages}
        onClick={() => onPage(page + 1)}
        aria-label="Next page"
      >
        <span className="hidden sm:inline">Next</span>
        <ChevronRight className="size-4" aria-hidden="true" />
      </button>
    </nav>
  );
}
