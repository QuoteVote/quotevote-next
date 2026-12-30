import type { DocumentNode } from "graphql";
import type { ReactNode } from "react";

/** Props of `SeedQuery`: a query's result the server already fetched, for the page below it. */
export interface SeedQueryProps<TData> {
  query: DocumentNode;
  variables: Record<string, unknown>;
  /** The result as the API returned it, with `__typename`s; nothing is seeded when absent. */
  data: TData | undefined;
  children: ReactNode;
}
