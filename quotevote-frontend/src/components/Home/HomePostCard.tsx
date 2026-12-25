"use client";

import Link from "next/link";
import { ArrowRight, MessageSquare, ThumbsDown, ThumbsUp } from "lucide-react";
import { DisplayAvatar } from "@/components/DisplayAvatar";
import { avatarSeed } from "@/lib/avatar";
import { safePostPath } from "@/lib/utils/homeDiscussions";
import { STANDARD_POST_CARD_THEME } from "@/lib/constants/postCardTheme";
import { cn } from "@/lib/utils";
import type { HomePostCardProps } from "@/types/home";

/**
 * A featured post or a feed post: topic, title, text, author, approvals, rejections, comments
 * and a link. The counts are the post's Approve and Reject, the same as on the post page;
 * passage votes show on the post itself. Both kinds look the same apart from the bottom edge,
 * green for featured posts and blue for the rest (#929).
 */
export function HomePostCard({ post, topic, variant }: HomePostCardProps) {
  const featured = variant === "featured";
  const href = safePostPath(post.url) ?? `/post/x/x/${post._id}`;
  const name = post.creator?.name || post.creator?.username || "";
  const comments = post.discussionCount ?? post.comments?.length ?? 0;
  const approvals = post.approvedBy?.length ?? 0;
  const rejections = post.rejectedBy?.length ?? 0;
  // Every feed card is the standard blue (#380); only featured posts, which are different, are green.
  const accent = featured ? "var(--shell-green)" : STANDARD_POST_CARD_THEME.borderColor;

  return (
    <article
      data-testid={featured ? "home-featured-card" : "home-post-card"}
      data-variant={variant}
      className={cn(
        "qv-home-card @container relative flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border-[length:var(--shell-border-w)] px-5 pt-[22px] pb-2.5 sm:px-7",
        "border-b-[5px] border-[var(--shell-line)] bg-[var(--shell-surface)]"
      )}
      style={{ borderBottomColor: accent }}
    >
      <span
        aria-hidden="true"
        className="qv-home-glow pointer-events-none absolute inset-x-0 bottom-0 h-12 opacity-[0.07]"
        style={{ background: `linear-gradient(to top, ${accent}, transparent)` }}
      />
      {topic && (
        <span className="qv-home-chip absolute top-2 right-4 flex h-6 max-w-[55%] items-center truncate rounded-full bg-[var(--shell-green-soft)] px-2.5 text-[15px] font-medium text-[var(--shell-green)]">
          #{topic}
        </span>
      )}
      {/* Wide cards keep the design: one line, beside the topic chip. Narrow cards give the
          title two lines and move it below the chip. */}
      <h3 className="m-0! mt-4! line-clamp-2 text-[18px]! leading-[23px]! font-black! tracking-[-0.01em]! text-[var(--shell-ink)] @min-[300px]:mt-0! @min-[300px]:line-clamp-1 @min-[300px]:pr-20">
        <Link href={href} title={post.title} className="text-inherit no-underline hover:underline">
          {post.title}
        </Link>
      </h3>
      {post.text && (
        <p className="qv-home-body m-0! mt-[3px]! line-clamp-2! min-h-[44px] text-[17px]! leading-[22px]! font-medium">
          {post.text}
        </p>
      )}
      <div className="mt-auto flex flex-col gap-1 pt-1">
        <div className="flex min-w-0 items-center gap-3.5">
          <DisplayAvatar
            avatar={post.creator?.avatar ?? undefined}
            username={avatarSeed(post.creator?.name, post.creator?.username)}
            size={28}
            className="size-7"
          />
          <span className="truncate text-[15px] font-semibold text-[var(--shell-ink)]">{name}</span>
        </div>
        <div className="relative flex h-6 items-center gap-4 text-lg font-bold @min-[400px]:gap-7">
          <span className="inline-flex items-center gap-1 text-[var(--shell-green)]">
            <ThumbsUp className="size-5" aria-hidden="true" />
            <span className="sr-only">Approvals:</span>
            {approvals}
          </span>
          <span className="inline-flex items-center gap-1 text-[var(--shell-down)]">
            <ThumbsDown className="size-5" aria-hidden="true" />
            <span className="sr-only">Rejections:</span>
            {rejections}
          </span>
          <span className="inline-flex items-center gap-1.5 text-[var(--shell-ink)]">
            <MessageSquare className="size-5" aria-hidden="true" />
            <span className="sr-only">Discussion:</span>
            {comments}
          </span>
          <Link
            href={href}
            className="ml-auto inline-flex shrink-0 items-center gap-1 rounded-md text-[15px] font-semibold whitespace-nowrap text-[var(--shell-blue)] no-underline hover:underline @min-[400px]:text-[17px]"
          >
            Open post
            <ArrowRight className="size-4" aria-hidden="true" />
            <span className="sr-only">: {post.title}</span>
          </Link>
        </div>
      </div>
    </article>
  );
}
