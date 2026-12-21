import type { Locator, Page } from "@playwright/test";

/** Post cards in the home feed: regular cards and the featured ones on page one (#924). */
export const FEED_CARD = "[data-testid='home-post-card'], [data-testid='home-featured-card']";

export function feedCards(page: Page): Locator {
  return page.locator(FEED_CARD);
}

/** A feed card opens its post through the title link. */
export async function openFeedCard(card: Locator): Promise<void> {
  await card.locator("h3 a").click();
}
