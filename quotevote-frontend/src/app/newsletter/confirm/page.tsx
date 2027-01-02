import type { Metadata } from "next";
import { NewsletterLinkPage } from "@/components/Public/NewsletterLinkPage";
import { buildPageMetadata, pageTitle } from "@/lib/seo/metadata";

export const metadata: Metadata = buildPageMetadata({
  title: pageTitle("Confirm newsletter signup"),
  description: "Confirm that you want Quote.Vote newsletters and product updates.",
  path: "/newsletter/confirm",
  noIndex: true,
});

export default function NewsletterConfirmPage() {
  return <NewsletterLinkPage action="confirm" />;
}
