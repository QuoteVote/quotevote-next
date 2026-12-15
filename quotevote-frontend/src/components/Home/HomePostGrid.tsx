"use client";

import { BarChart3 } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { useHomeFilters } from "@/hooks/useHomeFilters";
import { HOME_PAGE_SIZE, useHomePage, useHomePosts, useTopicTitles } from "@/hooks/useHomePosts";
import { parseApiDate } from "@/lib/utils/apiDate";
import { QUICK_RANGES, quickRangeDates } from "@/lib/utils/homeDates";
import type { HomeCardMarker } from "@/types/home";
import { HomePager } from "./HomePager";
import { HomePostCard } from "./HomePostCard";

/** "Dec 6, 2026 · 2:17 PM". */
function postDate(value: string | number | null | undefined): string {
  const date = parseApiDate(value ?? null);
  if (!date) return "";
  const day = date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  const time = date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  return `${day} · ${time}`;
}

const LINE = "h-px bg-[var(--shell-key-line)]";

/** The date (Latest) or rank (Most popular) on the line above a card. */
function CardMarker({ marker }: { marker: HomeCardMarker }) {
  if (marker.kind === "rank") {
    return (
      <div className="-mx-3 mb-2 flex items-center" aria-hidden="true">
        <span className={`${LINE} w-6`} />
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[var(--shell-primary)] text-[15px] font-bold text-[var(--shell-primary-ink)]">
          {marker.value}
        </span>
        <span className={`${LINE} flex-1`} />
      </div>
    );
  }
  return (
    <div className="-mx-3 mb-2 flex items-center gap-2.5">
      <span className={`${LINE} w-[16%]`} aria-hidden="true" />
      <span className="size-2.5 shrink-0 rounded-full bg-[var(--shell-green)]" aria-hidden="true" />
      <span className="shrink-0 text-[15px] font-semibold text-[var(--shell-ink-2)]">
        {marker.value}
      </span>
      <span className={`${LINE} flex-1`} aria-hidden="true" />
    </div>
  );
}

/** "in the past month" when a quick range is on, so the heading matches the filter. */
function rangePhrase(from: string, to: string): string {
  const quick = QUICK_RANGES.find((r) => {
    const d = quickRangeDates(r);
    return d.from === from && d.to === to;
  });
  if (quick) return ` in the ${quick.label.toLowerCase()}`;
  return from || to ? " in the dates you picked" : "";
}

/** The feed: cards in a grid with their date or rank, then the pager. */
export function HomePostGrid() {
  const filters = useHomeFilters();
  const { page, setPage } = useHomePage();
  const { posts, totalPages, loading, error } = useHomePosts();
  const topics = useTopicTitles();
  const popular = filters.sort === "popular";

  const goTo = (n: number) => {
    setPage(n);
    document.getElementById("home-feed")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <section
      id="home-feed"
      aria-labelledby={popular ? "home-popular" : undefined}
      aria-label={popular ? undefined : "Latest posts"}
      className="flex scroll-mt-24 flex-col gap-4"
    >
      {popular && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-[20px] bg-[var(--shell-surface)]/70 px-4 py-3">
          <h2
            id="home-popular"
            className="m-0! inline-flex items-center gap-2 text-[22px]! leading-tight! font-extrabold! text-[var(--shell-ink)]"
          >
            <BarChart3
              className="size-6 text-[var(--shell-green)]"
              strokeWidth={3}
              aria-hidden="true"
            />
            Most popular
          </h2>
          <span
            aria-hidden="true"
            className="hidden h-6 w-px bg-[var(--shell-key-line)] md:block"
          />
          <p className="m-0 text-[15px] text-[var(--shell-muted)]">
            The posts with the most engagement{rangePhrase(filters.from, filters.to)}.
          </p>
        </div>
      )}

      {loading && posts.length === 0 ? (
        <ul className="m-0 grid list-none grid-cols-1 gap-x-6 gap-y-5 p-0 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: HOME_PAGE_SIZE }).map((_, i) => (
            <li key={i}>
              <Skeleton className="h-[200px] rounded-2xl" />
            </li>
          ))}
        </ul>
      ) : posts.length === 0 ? (
        <p className="py-16 text-center text-base text-[var(--shell-muted)]">
          {error ? "Posts couldn't load. Try again in a moment." : "No posts match these filters."}
        </p>
      ) : (
        <ol
          className="m-0 grid list-none grid-cols-1 gap-x-6 gap-y-5 p-0 md:grid-cols-2 xl:grid-cols-3"
          data-testid="home-post-grid"
        >
          {posts.map((post, i) => (
            <li key={post._id} className="flex min-w-0 flex-col">
              <CardMarker
                marker={
                  popular
                    ? { kind: "rank", value: (page - 1) * HOME_PAGE_SIZE + i + 1 }
                    : {
                        kind: "date",
                        value: postDate(post.created),
                      }
                }
              />
              <HomePostCard
                post={post}
                topic={post.tagId ? topics.get(post.tagId) : undefined}
                variant="feed"
                index={i}
              />
            </li>
          ))}
        </ol>
      )}

      <HomePager page={page} totalPages={totalPages} onPage={goTo} />
    </section>
  );
}
