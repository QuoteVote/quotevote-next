import type { Metadata } from "next";
import { NewsletterLinkPage } from "@/components/Public/NewsletterLinkPage";
import { buildPageMetadata, pageTitle } from "@/lib/seo/metadata";

export const metadata: Metadata = buildPageMetadata({
  title: pageTitle("Unsubscribe"),
  description: "Stop receiving Quote.Vote newsletters and product updates.",
  path: "/newsletter/unsubscribe",
  noIndex: true,
});

export default function NewsletterUnsubscribePage() {
  return <NewsletterLinkPage action="unsubscribe" />;
}
