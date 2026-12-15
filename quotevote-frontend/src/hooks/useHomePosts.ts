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
export const HOME_PAGE_SIZE = 6;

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

/** The posts for the current filters and page. The filter bar and the grid share the query. */
export function useHomePosts(): HomePostsResult {
  const filters = useHomeFilters();
  const { page } = useHomePage();
  const { data, loading, error } = useQuery<PaginatedPostsListData>(GET_TOP_POSTS, {
    variables: createGraphQLVariables({
      page,
      pageSize: HOME_PAGE_SIZE,
      searchKey: filters.q,
      startDateRange: filters.from || undefined,
      endDateRange: filters.to || undefined,
      sortOrder: "desc",
      interactions: filters.sort === "popular",
      friendsOnly: filters.following,
      tagId: filters.tagId || undefined,
    }),
    fetchPolicy: "cache-and-network",
    errorPolicy: "all",
  });
  const extracted = extractPaginationData<HomeFeaturedPost>(
    data as unknown as Record<string, unknown>,
    "posts"
  );
  return {
    posts: extracted.data ?? [],
    total: extracted.pagination?.total ?? 0,
    totalPages: extracted.pagination?.totalPages ?? 0,
    loading,
    error: !!error,
  };
}

/** The three featured posts, shown on the first page unless a search is running. */
export function useHomeFeatured(): {
  posts: HomeFeaturedPost[];
  loading: boolean;
  visible: boolean;
} {
  const filters = useHomeFilters();
  const { page } = useHomePage();
  const visible = page === 1 && !filters.q;
  const { data, loading } = useQuery<HomeFeaturedData>(GET_FEATURED_POSTS, {
    variables: { limit: 3, offset: 0 },
    fetchPolicy: "cache-first",
    errorPolicy: "all",
    skip: !visible,
  });
  const posts = (data?.featuredPosts?.entities ?? []).filter((p) => safePostPath(p.url));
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
