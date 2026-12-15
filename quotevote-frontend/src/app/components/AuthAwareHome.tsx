"use client";

import { type ReactElement } from "react";
import { useAppStore } from "@/store";
import { DashboardShell } from "@/components/DashboardShell";
import { LandingPage } from "./Landing/LandingPage";
import { DirectoryToolbar } from "./PublicDirectory/DirectoryToolbar";
import { FeaturedBand } from "@/components/Home/FeaturedBand";
import { HomeFeedBar } from "@/components/Home/HomeFeedBar";
import { HomePostGrid } from "@/components/Home/HomePostGrid";
import { useHomeFeatured, useHomePosts } from "@/hooks/useHomePosts";

export function AuthAwareHome(): ReactElement {
  const user = useAppStore((s) => s.user.data);
  const loggedIn = !!(user?.id || user?._id);

  if (!loggedIn) {
    return <LandingPage />;
  }

  return <AuthenticatedFeed />;
}

/**
 * Signed-in home page: the filter bar, the featured posts on the first page, then the feed
 * in a grid with a pager. Mobile keeps the pinned search and filter toolbar (#487 / #488);
 * DashboardShell already owns the fixed nav, so only the toolbar sits in the non-scrolling chrome.
 */
function AuthenticatedFeed(): ReactElement {
  const { posts, total } = useHomePosts();
  const featured = useHomeFeatured();

  return (
    <DashboardShell>
      <div
        data-testid="authenticated-directory"
        className="font-redesign flex h-full min-h-0 flex-col overflow-hidden md:h-auto md:overflow-visible"
      >
        <div
          data-testid="directory-sticky-chrome"
          className="z-40 shrink-0 bg-background lg:hidden"
        >
          <DirectoryToolbar />
        </div>
        <div
          data-testid="directory-scroll"
          className="min-h-0 w-full flex-1 overflow-y-auto md:overflow-visible"
        >
          <div className="mx-auto flex w-full max-w-[1760px] flex-col gap-3 px-4 pt-4 pb-10 sm:px-6 lg:px-8 2xl:px-[52px]">
            <div className="hidden lg:block">
              <HomeFeedBar shown={posts.length + featured.posts.length} total={total} />
            </div>
            <FeaturedBand />
            <HomePostGrid />
          </div>
        </div>
      </div>
    </DashboardShell>
  );
}
