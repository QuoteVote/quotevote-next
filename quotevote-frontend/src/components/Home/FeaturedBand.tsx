"use client";

import { Info, Star } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { useHomeFeatured, useTopicTitles } from "@/hooks/useHomePosts";
import { HomePostCard } from "./HomePostCard";

/** "Featured posts": up to three cards above the feed, on the first page. */
export function FeaturedBand() {
  const { posts, loading, visible } = useHomeFeatured();
  const topics = useTopicTitles();
  if (!visible || (!loading && posts.length === 0)) return null;

  return (
    <section
      aria-labelledby="home-featured"
      data-testid="home-featured"
      className="qv-home-band rounded-[20px] bg-[var(--shell-surface)]/70 px-4 pt-2.5 pb-4"
    >
      <div className="mb-3.5 flex flex-wrap items-center gap-x-4 gap-y-1 pl-2">
        <h2
          id="home-featured"
          className="m-0! inline-flex items-center gap-2.5 text-[25px]! leading-tight! font-extrabold! text-[var(--shell-ink)]"
        >
          <Star
            className="size-[26px] fill-[var(--shell-green)] text-[var(--shell-green)]"
            aria-hidden="true"
          />
          Featured posts
        </h2>
        <span aria-hidden="true" className="hidden h-6 w-px bg-[var(--shell-key-line)] md:block" />
        <p className="m-0 text-base text-[var(--shell-ink-2)]">
          Noteworthy discussions, exemplary dialogue and platform updates.
        </p>
        <Popover>
          <PopoverTrigger asChild>
            <button
              type="button"
              className="ml-auto inline-flex cursor-pointer items-center gap-1.5 rounded-md text-base font-medium text-[var(--shell-blue)] hover:underline"
            >
              How featured posts are selected
              <Info className="size-[18px]" aria-hidden="true" />
            </button>
          </PopoverTrigger>
          <PopoverContent
            align="end"
            className="font-redesign w-[320px] rounded-2xl border-[var(--shell-line)] bg-[var(--shell-surface)] p-4 text-sm leading-[1.5] text-[var(--shell-ink-2)]"
          >
            Admins pick up to three posts to feature here: noteworthy discussions, exemplary
            dialogue and platform updates.
          </PopoverContent>
        </Popover>
      </div>
      <ul className="m-0 grid list-none grid-cols-1 gap-x-6 gap-y-4 p-0 md:grid-cols-2 xl:grid-cols-3 md:max-xl:[&>li:last-child:nth-child(odd)]:col-span-2">
        {loading && posts.length === 0
          ? Array.from({ length: 3 }).map((_, i) => (
              <li key={i}>
                <Skeleton className="h-[206px] rounded-2xl" />
              </li>
            ))
          : posts.map((post) => (
              <li key={post._id}>
                <HomePostCard
                  post={post}
                  topic={post.tagId ? topics.get(post.tagId) : undefined}
                  variant="featured"
                />
              </li>
            ))}
      </ul>
    </section>
  );
}
