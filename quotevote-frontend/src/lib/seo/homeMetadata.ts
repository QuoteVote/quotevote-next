import type { Metadata } from "next";
import { buildPageMetadata } from "@/lib/seo/metadata";

/**
 * Metadata of `/`, shared by both routes that serve it: the feed for members and the static
 * landing page for visitors (#87). Both name `/` as their address.
 */
export const HOME_METADATA: Metadata = buildPageMetadata({
  title: "Quote.Vote – Share Ideas. Vote on What Matters.",
  description:
    "An open-source, text-first platform for thoughtful dialogue. Quote, vote, and engage: no ads, no engagement algorithms, no noise.",
  path: "/",
});
