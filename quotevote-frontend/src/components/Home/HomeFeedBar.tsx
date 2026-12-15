"use client";

import { useState, type ReactNode } from "react";
import { CalendarDays, ChevronDown, Tag as TagIcon, X } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useHomeFilters } from "@/hooks/useHomeFilters";
import { useTopicTitles } from "@/hooks/useHomePosts";
import { QUICK_RANGES, quickRangeDates } from "@/lib/utils/homeDates";
import { cn } from "@/lib/utils";
import type { DirectorySort } from "@/types/directory";
import type { HomeFeedBarProps } from "@/types/home";
import { DateRangeOptions } from "./DateRangeOptions";
import { TopicList } from "./TopicList";

const SORTS: Array<{ value: DirectorySort; label: string }> = [
  { value: "latest", label: "Latest" },
  { value: "popular", label: "Most popular" },
];

const PILL =
  "qv-home-pill inline-flex h-[42px] cursor-pointer items-center gap-3 rounded-[14px] border-[length:var(--shell-border-w)] border-[var(--shell-line)] bg-[var(--shell-surface)] px-5 text-[17px] font-semibold text-[var(--shell-ink)] hover:bg-[var(--shell-hover)] data-[state=open]:bg-[var(--shell-hover)]";

function formatDay(iso: string): string {
  const d = new Date(`${iso}T00:00:00`);
  return Number.isNaN(d.getTime())
    ? iso
    : d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

/** "Past month", "Any time" or the picked dates. */
function dateLabel(from: string, to: string): string {
  const quick = QUICK_RANGES.find((r) => {
    const d = quickRangeDates(r);
    return d.from === from && d.to === to;
  });
  if (quick) return quick.label;
  if (from && to) return `${formatDay(from)} – ${formatDay(to)}`;
  if (from) return `From ${formatDay(from)}`;
  if (to) return `Until ${formatDay(to)}`;
  return "Any time";
}

function FilterMenu({
  icon,
  label,
  title,
  children,
}: {
  icon: ReactNode;
  label: string;
  title: string;
  children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" className={PILL} aria-label={`${title}: ${label}`}>
          {icon}
          <span className="max-w-[180px] truncate">{label}</span>
          <ChevronDown className="size-5 text-[var(--shell-ink-2)]" aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="font-redesign w-[300px] rounded-2xl border-[var(--shell-line)] bg-[var(--shell-surface)] p-3"
      >
        {children(() => setOpen(false))}
      </PopoverContent>
    </Popover>
  );
}

/** The row above the feed: sort, topic, date range, following, and how many posts show. */
export function HomeFeedBar({ shown, total }: HomeFeedBarProps) {
  const filters = useHomeFilters();
  const titles = useTopicTitles();
  const topics = Array.from(titles, ([_id, title]) => ({ _id, title }));
  const topicLabel = filters.tagId ? (titles.get(filters.tagId) ?? "Topic") : "All topics";

  return (
    <div
      data-testid="home-feed-bar"
      className="font-redesign flex flex-wrap items-center gap-x-4 gap-y-3 xl:gap-x-[26px]"
    >
      <div
        role="group"
        aria-label="Sort by"
        className="qv-home-segments inline-flex h-[42px] items-center rounded-[16px] border-[length:var(--shell-border-w)] border-[var(--shell-line)] bg-[var(--shell-surface)] p-0.5"
      >
        {SORTS.map((option) => {
          const on = filters.sort === option.value;
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={on}
              onClick={() => filters.setSort(option.value)}
              className={cn(
                "qv-home-segment h-[36px] min-w-[122px] cursor-pointer rounded-[14px] px-6 text-[17px] font-semibold text-[var(--shell-ink-2)] hover:text-[var(--shell-ink)]",
                on && "bg-[var(--shell-green-soft)] text-[var(--shell-ink)]"
              )}
            >
              {option.label}
            </button>
          );
        })}
      </div>
      <span aria-hidden="true" className="h-8 w-px bg-[var(--shell-key-line)]" />

      <FilterMenu
        title="Topic"
        label={topicLabel}
        icon={<TagIcon className="size-[18px]" aria-hidden="true" />}
      >
        {(close) => (
          <div className="max-h-[360px] overflow-y-auto">
            <TopicList
              topics={topics}
              selectedId={filters.tagId}
              onSelect={(id) => {
                filters.setTopic(id);
                close();
              }}
            />
          </div>
        )}
      </FilterMenu>

      <FilterMenu
        title="Date range"
        label={dateLabel(filters.from, filters.to)}
        icon={<CalendarDays className="size-[18px]" aria-hidden="true" />}
      >
        {() => (
          <div className="flex flex-col gap-3">
            <DateRangeOptions from={filters.from} to={filters.to} onChange={filters.setDates} />
            <button
              type="button"
              disabled={!filters.from && !filters.to}
              onClick={() => filters.setDates("", "")}
              className="h-9 cursor-pointer self-start rounded-md px-1 text-[13px] font-bold text-[var(--shell-blue)] hover:underline disabled:cursor-not-allowed disabled:text-[var(--shell-muted)] disabled:no-underline"
            >
              Any time
            </button>
          </div>
        )}
      </FilterMenu>

      <button
        type="button"
        role="switch"
        aria-checked={filters.following}
        onClick={() => filters.setFollowing(!filters.following)}
        className="inline-flex h-[42px] xl:ml-2 cursor-pointer items-center gap-4 rounded-xl px-1 text-[17px] font-semibold text-[var(--shell-ink)]"
      >
        Only people I follow
        <span
          aria-hidden="true"
          className={cn(
            "qv-home-track relative h-7 w-12 shrink-0 rounded-full transition-colors",
            filters.following ? "bg-[var(--shell-green)]" : "bg-[var(--shell-key-line)]"
          )}
        >
          <span
            className={cn(
              "qv-home-knob absolute top-0.5 left-0.5 size-6 rounded-full bg-white shadow transition-transform",
              filters.following && "translate-x-5"
            )}
          />
        </span>
      </button>

      {filters.q && (
        <span className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--shell-blue-soft)] pr-1 pl-3 text-sm font-semibold text-[var(--shell-blue-ink)]">
          Results for “{filters.q}”
          <button
            type="button"
            onClick={() => filters.setSearch("")}
            aria-label="Clear search"
            className="inline-flex size-7 cursor-pointer items-center justify-center rounded-full hover:bg-white/60"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </span>
      )}

      <p
        className="m-0 ml-auto text-[17px] font-semibold text-[var(--shell-ink)]"
        aria-live="polite"
      >
        {shown} of {total} posts
      </p>
    </div>
  );
}
