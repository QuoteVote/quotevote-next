"use client";

import { useState, type ReactNode } from "react";
import { useApolloClient } from "@apollo/client/react";
import type { SeedQueryProps } from "@/types/seedQuery";

/**
 * Puts a result the server already fetched into Apollo's cache before the children render,
 * so their `useQuery` has it on the server render and on the first render in the browser,
 * and the page's main content is in the HTML (#87).
 *
 * A result already in the cache is kept: it's at least as new as the server's copy, which
 * the fetch cache may have kept for a few minutes. Keeping the data current stays with the
 * children's own queries.
 */
export function SeedQuery<TData>({
  query,
  variables,
  data,
  children,
}: SeedQueryProps<TData>): ReactNode {
  const client = useApolloClient();

  // Once, before the children's first render. Nothing is watching this query yet, so the
  // write doesn't need to notify anyone (and mustn't, during a render).
  useState(() => {
    if (data === undefined) return;
    if (client.readQuery({ query, variables }) !== null) return;
    client.writeQuery({ query, variables, data, broadcast: false });
  });

  return children;
}
