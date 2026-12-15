"use client";

import { useCallback } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@apollo/client/react";
import { GET_FEATURED_POSTS, GET_TOP_POSTS, TAGS_QUERY } from "@/graphql/queries";
import { useHomeFilters } from "@/hooks/useHomeFilters";
import { createGraphQLVariables, extractPaginationData } from "@/lib/utils/pagination";
import { safePostPath } from "@/lib/utils/homeDiscussions";
import type { HomeFeaturedData, HomeFeaturedPost, HomePostsResult } from "@/types/home";
import type { PaginatedPostsListData } from "@/types/post";
import type { Tag } from "@/types/components";

/** Six posts a page: two rows of three on desktop. */
/** Feed posts on a page. */
export const HOME_PAGE_SIZE = 9;
/** Feed posts on the first page when the featured posts take its top row. */
export const HOME_FIRST_PAGE_WITH_FEATURED = 6;

/** Which feed posts a page shows. Page 2 starts right after page 1, whatever its size. */
export function homePageWindow(
  page: number,
  firstPageSize: number
): { limit: number; offset: number } {
  if (page <= 1) return { limit: firstPageSize, offset: 0 };
  return { limit: HOME_PAGE_SIZE, offset: firstPageSize + (page - 2) * HOME_PAGE_SIZE };
}

/** How many pages `total` feed posts fill when the first page holds `firstPageSize`. */
export function homeTotalPages(total: number, firstPageSize: number): number {
  if (total <= 0) return 0;
  if (total <= firstPageSize) return 1;
  return 1 + Math.ceil((total - firstPageSize) / HOME_PAGE_SIZE);
}

/** The featured posts with a safe link. Not shown while a search is running. */
function useFeaturedList(q: string): { posts: HomeFeaturedPost[]; loading: boolean } {
  const { data, loading } = useQuery<HomeFeaturedData>(GET_FEATURED_POSTS, {
    variables: { limit: 3, offset: 0 },
    fetchPolicy: "cache-first",
    errorPolicy: "all",
    skip: !!q,
  });
  const posts = q ? [] : (data?.featuredPosts?.entities ?? []).filter((p) => safePostPath(p.url));
  return { posts, loading: !q && loading };
}

/** The home page number, kept in the URL as `?page=`; filters reset it. */
export function useHomePage(): { page: number; setPage: (page: number) => void } {
  const router = useRouter();
  const searchParams = useSearchParams();
  const raw = Number(searchParams.get("page"));
  const page = Number.isInteger(raw) && raw > 1 ? raw : 1;
  const setPage = useCallback(
    (next: number) => {
      const params = new URLSearchParams(searchParams.toString());
      if (next > 1) params.set("page", String(next));
      else params.delete("page");
      const query = params.toString();
      router.replace(query ? `/?${query}` : "/", { scroll: false });
    },
    [router, searchParams]
  );
  return { page, setPage };
}

/**
 * The posts for the current filters and page. The filter bar and the grid share the query.
 * Page 1 shows 6 under the featured posts, or 9 when there are none; later pages show 9.
 */
export function useHomePosts(): HomePostsResult {
  const filters = useHomeFilters();
  const { page } = useHomePage();
  const featured = useFeaturedList(filters.q);
  const firstPageSize = featured.posts.length > 0 ? HOME_FIRST_PAGE_WITH_FEATURED : HOME_PAGE_SIZE;
  const { limit, offset } = homePageWindow(page, firstPageSize);
  const { data, loading, error } = useQuery<PaginatedPostsListData>(GET_TOP_POSTS, {
    variables: {
      ...createGraphQLVariables({
        page: 1,
        pageSize: limit,
        searchKey: filters.q,
        startDateRange: filters.from || undefined,
        endDateRange: filters.to || undefined,
        sortOrder: "desc",
        interactions: filters.sort === "popular",
        friendsOnly: filters.following,
        tagId: filters.tagId || undefined,
      }),
      limit,
      offset,
    },
    fetchPolicy: "cache-and-network",
    errorPolicy: "all",
    // Wait to learn whether there are featured posts, since that sets where pages start.
    skip: featured.loading,
  });
  const extracted = extractPaginationData<HomeFeaturedPost>(
    data as unknown as Record<string, unknown>,
    "posts"
  );
  const total = extracted.pagination?.total ?? 0;
  return {
    posts: extracted.data ?? [],
    total,
    totalPages: homeTotalPages(total, firstPageSize),
    offset,
    pageSize: limit,
    loading: loading || featured.loading,
    error: !!error,
  };
}

/** The featured posts, shown on the first page unless a search is running. */
export function useHomeFeatured(): {
  posts: HomeFeaturedPost[];
  loading: boolean;
  visible: boolean;
} {
  const filters = useHomeFilters();
  const { page } = useHomePage();
  const visible = page === 1 && !filters.q;
  const { posts, loading } = useFeaturedList(filters.q);
  return { posts: visible ? posts : [], loading, visible };
}

/** Public topic titles by id, from one query instead of one per card. */
export function useTopicTitles(): Map<string, string> {
  const { data } = useQuery<{ tags: Tag[] }>(TAGS_QUERY, {
    variables: { limit: 100 },
    errorPolicy: "all",
    fetchPolicy: "cache-first",
  });
  return new Map(
    (data?.tags ?? []).filter((t) => t.privacy !== "private").map((t) => [t._id, t.title])
  );
}
