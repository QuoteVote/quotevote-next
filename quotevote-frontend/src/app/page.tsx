import type { Metadata } from "next";
import type { ReactElement } from "react";
import { HomeContent } from "./components/HomeContent";
import { JsonLd } from "@/components/common/JsonLd";
import { buildWebSiteJsonLd } from "@/lib/seo/jsonLd";
import { HOME_METADATA } from "@/lib/seo/homeMetadata";

export const metadata: Metadata = HOME_METADATA;

/**
 * Root route `/` for members: the feed (#454). Visitors without a session get the landing
 * page from `/landing` instead, which the proxy serves at this same address (#87).
 */
export default function RootPage(): ReactElement {
  return (
    <>
      <JsonLd data={buildWebSiteJsonLd()} />
      <HomeContent visitor={false} />
    </>
  );
}
