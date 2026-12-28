"use client";

import { BarChart3 } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { useHomeFilters } from "@/hooks/useHomeFilters";
import { useHomePage, useHomePosts, useTopicTitles } from "@/hooks/useHomePosts";
import { parseApiDate } from "@/lib/utils/apiDate";
import { QUICK_RANGES, quickRangeDates } from "@/lib/utils/homeDates";
import type { HomeCardMarker } from "@/types/home";
import { HomePager } from "./HomePager";
import { HomePostCard } from "./HomePostCard";

/** A card's date in the reader's time zone, kept short (#931): "12/6/26 @ 2:17PM". */
export function postDate(value: string | number | null | undefined): string {
  const date = parseApiDate(value ?? null);
  if (!date) return "";
  const day = date.toLocaleDateString("en-US", {
    month: "numeric",
    day: "numeric",
    year: "2-digit",
  });
  // "2:17 PM" comes with a (sometimes narrow) space before PM; the short form drops it.
  const time = date
    .toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })
    .replace(/\s+/g, "");
  return `${day} @ ${time}`;
}

const LINE = "qv-home-line h-px bg-[var(--shell-key-line)]";

/** The date (Latest) or rank (Most popular) on the line above a card. */
function CardMarker({ marker }: { marker: HomeCardMarker }) {
  if (marker.kind === "rank") {
    return (
      <div className="-mr-6 -mb-px ml-[23px] flex items-center" aria-hidden="true">
        <span className="qv-home-rank flex size-8 shrink-0 items-center justify-center rounded-full bg-[var(--shell-primary)] text-base font-bold text-[var(--shell-primary-ink)]">
          {marker.value}
        </span>
        <span className={`${LINE} flex-1`} />
      </div>
    );
  }
  return (
    <div className="-mr-6 mb-2.5 flex h-5 items-center gap-3">
      <span className={`${LINE} w-[78px]`} aria-hidden="true" />
      <span
        className="qv-home-dot size-3 shrink-0 rounded-full bg-[var(--shell-green)]"
        aria-hidden="true"
      />
      <span className="shrink-0 text-base font-semibold text-[var(--shell-ink)]">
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
  const { posts, totalPages, offset, pageSize, loading, error } = useHomePosts();
  const topics = useTopicTitles();
  const popular = filters.sort === "popular";

  const goTo = (n: number) => {
    setPage(n);
    document.getElementById("home-feed")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <section
      id="home-feed"
      // Takes focus when the reader closes Featured posts from the keyboard (#996).
      tabIndex={-1}
      aria-labelledby={popular ? "home-popular" : undefined}
      aria-label={popular ? undefined : "Latest posts"}
      className="flex scroll-mt-24 flex-col gap-2.5 focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--shell-blue)]"
    >
      {popular && (
        <div className="qv-home-band flex flex-wrap items-center gap-x-4 gap-y-1 rounded-[20px] bg-[var(--shell-surface)]/70 px-6 py-1.5">
          <h2
            id="home-popular"
            className="m-0! inline-flex items-center gap-2.5 text-[25px]! leading-tight! font-black! text-[var(--shell-ink)]"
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
          <p className="m-0 text-base text-[var(--shell-ink-2)]">
            The posts with the most engagement{rangePhrase(filters.from, filters.to)}.
          </p>
        </div>
      )}

      {loading && posts.length === 0 ? (
        <ul className="m-0 grid list-none grid-cols-1 gap-x-6 gap-y-[19px] p-0 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: pageSize }).map((_, i) => (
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
          className="m-0 grid list-none grid-cols-1 gap-x-6 gap-y-[19px] p-0 md:grid-cols-2 xl:grid-cols-3"
          data-testid="home-post-grid"
        >
          {posts.map((post, i) => (
            <li
              key={post._id}
              // The marker line runs on into the gap before the next card, except after the
              // last card of a row.
              className="flex min-w-0 flex-col max-md:[&>div:first-child]:mr-0 md:max-xl:[&:nth-child(2n)>div:first-child]:mr-0 xl:[&:nth-child(3n)>div:first-child]:mr-0"
            >
              <CardMarker
                marker={
                  popular
                    ? { kind: "rank", value: offset + i + 1 }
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
              />
            </li>
          ))}
        </ol>
      )}

      <HomePager page={page} totalPages={totalPages} onPage={goTo} />
    </section>
  );
}
