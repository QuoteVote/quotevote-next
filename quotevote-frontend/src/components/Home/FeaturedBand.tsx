"use client";

import type { MouseEvent } from "react";
import { Info, Star, X } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useFeaturedDismissed } from "@/hooks/useFeaturedDismissed";
import { useHomeFeatured, useTopicTitles } from "@/hooks/useHomePosts";
import { HomePostCard } from "./HomePostCard";

/**
 * "Featured posts": up to three cards above the feed, on the first page. Nothing shows until at
 * least one post is available, and the reader can close it for the session (#996).
 */
export function FeaturedBand() {
  const { posts, visible } = useHomeFeatured();
  const { dismiss } = useFeaturedDismissed();
  const topics = useTopicTitles();
  if (!visible || posts.length === 0) return null;

  const close = (event: MouseEvent<HTMLButtonElement>) => {
    // A click from Enter or Space has no pointer detail. Keyboard focus would be lost with the
    // section, so it moves to the feed.
    const fromKeyboard = event.detail === 0;
    dismiss();
    if (fromKeyboard) document.getElementById("home-feed")?.focus();
  };

  return (
    <section
      aria-labelledby="home-featured"
      data-testid="home-featured"
      className="qv-home-band rounded-[20px] bg-[var(--shell-surface)]/70 px-4 pt-2.5 pb-4"
    >
      <div className="mb-3.5 flex items-start gap-2 pl-2">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-1">
          <h2
            id="home-featured"
            className="m-0! inline-flex items-center gap-2.5 text-[25px]! leading-tight! font-black! text-[var(--shell-ink)]"
          >
            <Star
              className="size-[26px] fill-[var(--shell-green)] text-[var(--shell-green)]"
              aria-hidden="true"
            />
            Featured posts
          </h2>
          <span
            aria-hidden="true"
            className="hidden h-6 w-px bg-[var(--shell-key-line)] md:block"
          />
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
              className="font-feed w-[320px] rounded-2xl border-[var(--shell-line)] bg-[var(--shell-surface)] p-4 text-sm leading-[1.5] text-[var(--shell-ink-2)]"
            >
              Admins pick up to three posts to feature here: noteworthy discussions, exemplary
              dialogue and platform updates.
            </PopoverContent>
          </Popover>
        </div>
        <button
          type="button"
          onClick={close}
          aria-label="Dismiss featured posts"
          title="Dismiss featured posts"
          className="-mr-2 inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--shell-ink-2)] hover:bg-[var(--shell-key-line)]/40 hover:text-[var(--shell-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--shell-blue)]"
        >
          <X className="size-5" aria-hidden="true" />
        </button>
      </div>
      <ul className="m-0 grid list-none grid-cols-1 gap-x-6 gap-y-4 p-0 md:grid-cols-2 xl:grid-cols-3 md:max-xl:[&>li:last-child:nth-child(odd)]:col-span-2">
        {posts.map((post) => (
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
