import type { Metadata } from "next";
import type { ReactElement } from "react";
import { HomeContent } from "../components/HomeContent";
import { JsonLd } from "@/components/common/JsonLd";
import { buildWebSiteJsonLd } from "@/lib/seo/jsonLd";
import { HOME_METADATA } from "@/lib/seo/homeMetadata";

export const metadata: Metadata = HOME_METADATA;

/**
 * The landing page visitors get at `/` (#87). The proxy serves this route for `/` when the
 * request has no session, so the page is static and rendered on the server; it isn't an
 * address of its own (the proxy sends `/landing` to `/`).
 */
export default function LandingRoute(): ReactElement {
  return (
    <>
      <JsonLd data={buildWebSiteJsonLd()} />
      <HomeContent visitor />
    </>
  );
}
