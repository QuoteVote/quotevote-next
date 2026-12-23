"use client";

import { Suspense, type ReactElement } from "react";
import { useSearchParams } from "next/navigation";
import { AuthAwareHome } from "./AuthAwareHome";
import { DirectorySkeleton } from "./DirectorySkeleton";
import type { HomeContentProps } from "@/types/home";

/**
 * What `/` shows (#87). The proxy serves visitors without a session the static landing route
 * and members `/`, and both render this:
 *
 * - For visitors, the server and the first render in the browser show the landing page, so
 *   it's in the HTML.
 * - For members, the session lives in the browser, so the page is rendered there only: the
 *   server sends the placeholder.
 *
 * After that the browser's session decides, as before: the feed for a member, the landing
 * page otherwise (and the feed once a visitor signs in on it).
 */
export function HomeContent({ visitor }: HomeContentProps): ReactElement {
  if (visitor) return <AuthAwareHome />;
  return (
    <Suspense fallback={<DirectorySkeleton />}>
      <RenderedInBrowser />
    </Suspense>
  );
}

/**
 * Reading the address makes Next.js render this boundary in the browser only, on a static
 * page. React renders it there in interruptible slices, as `/` always did, so the feed's
 * first render doesn't block the page in one long task.
 */
function RenderedInBrowser(): ReactElement {
  useSearchParams();
  return <AuthAwareHome />;
}
