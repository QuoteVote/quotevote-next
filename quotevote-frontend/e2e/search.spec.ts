/**
 * Search E2E specs (search.spec.ts)
 *
 * Covers Home feed search and date filtering against a real local backend (no mocks):
 * - Posts by plain text and regex metacharacters like `(` and `[` (#880)
 * - Posts by member (`@username`)
 * - Posts by date range, including posts on the "To" day (#882)
 * - Empty search result state and clearing search
 *
 * Viewports: Desktop, Mobile (playwright.config.ts projects)
 */
import { test, expect, type Page } from "@playwright/test";
import {
  createPostViaApi,
  deletePostViaApi,
  findTagIdByTitle,
  loginViaApi,
  type AuthSession,
} from "./helpers/api";
import { AUTHOR_PASSWORD, AUTHOR_USERNAME } from "./helpers/auth";
import { isLocalApi, seedFreshUser, type SeededUser } from "./helpers/local-seed";
import { PUBLIC_TAG_NAME } from "./helpers/post-composer";

const SKIP_NOT_LOCAL =
  "Creates posts and users, so it only runs against a local API (set E2E_API_URL)";

function utcDateOffset(days: number): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

async function waitForHomeFeedReady(page: Page, isMobile: boolean): Promise<void> {
  if (isMobile) {
    await expect(page.getByTestId("directory-search")).toBeVisible({ timeout: 30_000 });
  } else {
    await expect(page.locator("#nav-search")).toBeVisible({ timeout: 30_000 });
  }
  await expect(
    page.getByTestId("home-post-grid").or(page.getByText("No posts match these filters."))
  ).toBeVisible({ timeout: 30_000 });
}

async function enterSearchQuery(page: Page, isMobile: boolean, query: string): Promise<void> {
  const input = isMobile ? page.getByTestId("directory-search") : page.locator("#nav-search");
  await input.fill(query);
  if (isMobile) {
    await input.press("Enter");
  }
  await expect(page).toHaveURL(
    (url) => url.pathname === "/" && url.searchParams.get("q") === query.trim(),
    { timeout: 15_000 }
  );
}

async function clearSearchQuery(page: Page, isMobile: boolean): Promise<void> {
  if (isMobile) {
    await page
      .getByTestId("directory-toolbar")
      .getByRole("button", { name: "Clear search" })
      .click();
  } else {
    await page.getByRole("banner").getByRole("button", { name: "Clear search" }).click();
  }
  await expect(page).toHaveURL((url) => url.pathname === "/" && !url.searchParams.has("q"), {
    timeout: 15_000,
  });
}

async function setDateRange(
  page: Page,
  isMobile: boolean,
  from: string,
  to: string
): Promise<void> {
  if (isMobile) {
    const removeDateChip = page
      .getByTestId("directory-toolbar")
      .getByRole("button", { name: "Remove Date filter" });
    if (await removeDateChip.isVisible().catch(() => false)) {
      await removeDateChip.click();
    }

    await page.getByTestId("filter-date").click();
    await page.locator("#filter-date-from").fill(from);
    await page.locator("#filter-date-to").fill(to);
    await page.keyboard.press("Escape");
  } else {
    await page.getByRole("button", { name: /^Date range:/ }).click();
    const popover = page.getByRole("dialog");
    const anyTimeButton = popover.getByRole("button", { name: "Any time", exact: true });
    if (await anyTimeButton.isEnabled()) {
      await anyTimeButton.click();
      await expect(page).toHaveURL(
        (url) => !url.searchParams.has("from") && !url.searchParams.has("to"),
        { timeout: 15_000 }
      );
    }
    await popover.getByLabel("From", { exact: true }).fill(from);
    await expect(page).toHaveURL((url) => url.searchParams.get("from") === from, {
      timeout: 15_000,
    });
    await popover.getByLabel("To", { exact: true }).fill(to);
    await page.keyboard.press("Escape");
  }

  await expect(page).toHaveURL(
    (url) => url.searchParams.get("from") === from && url.searchParams.get("to") === to,
    { timeout: 15_000 }
  );
}

test.describe("E2E-SEARCH: Home feed search and filters", () => {
  test.skip(!AUTHOR_PASSWORD, "E2E_AUTHOR_PASSWORD is required");
  test.skip(!isLocalApi(), SKIP_NOT_LOCAL);

  let authorSession: AuthSession;
  let memberUser: SeededUser;
  let memberSession: AuthSession;
  let stamp: string;
  let plainPostTitle: string;
  let specialPostTitle: string;
  let memberPostTitle: string;
  let otherPostTitle: string;
  let parenToken: string;
  let bracketToken: string;
  const createdPosts: Array<{ id: string; token: string }> = [];

  test.beforeAll(async () => {
    authorSession = await loginViaApi(AUTHOR_USERNAME, AUTHOR_PASSWORD);
    memberUser = seedFreshUser();
    memberSession = await loginViaApi(memberUser.username, memberUser.password);
    const tagId = await findTagIdByTitle(authorSession.token, PUBLIC_TAG_NAME);

    stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    parenToken = `(clause-${stamp}`;
    bracketToken = `[bracket-${stamp}`;

    plainPostTitle = `Search Plain ${stamp}`;
    specialPostTitle = `Search Special ${stamp}`;
    memberPostTitle = `Search Member ${stamp}`;
    otherPostTitle = `Search Other ${stamp}`;

    const plainPost = await createPostViaApi(authorSession.token, {
      userId: authorSession.user._id,
      tagId,
      title: plainPostTitle,
      text: `Plain keyword body quiet-harbor-${stamp} for search matching.`,
    });
    createdPosts.push({ id: plainPost._id, token: authorSession.token });

    const specialPost = await createPostViaApi(authorSession.token, {
      userId: authorSession.user._id,
      tagId,
      title: specialPostTitle,
      text: `Special characters ${parenToken}) and ${bracketToken}] inside a post.`,
    });
    createdPosts.push({ id: specialPost._id, token: authorSession.token });

    const memberPost = await createPostViaApi(memberSession.token, {
      userId: memberSession.user._id,
      tagId,
      title: memberPostTitle,
      text: `Post authored by fresh member ${memberUser.username} for @member search.`,
    });
    createdPosts.push({ id: memberPost._id, token: memberSession.token });

    const otherPost = await createPostViaApi(authorSession.token, {
      userId: authorSession.user._id,
      tagId,
      title: otherPostTitle,
      text: `Post authored by authorUser to verify @member exclusion (${stamp}).`,
    });
    createdPosts.push({ id: otherPost._id, token: authorSession.token });
  });

  test.afterAll(async () => {
    for (const post of createdPosts.splice(0)) {
      await deletePostViaApi(post.id, post.token);
    }
  });

  test("searches posts by text including ( and [ without database errors (#880)", async ({
    page,
    isMobile,
  }) => {
    await page.goto("/");
    await waitForHomeFeedReady(page, isMobile);

    // Plain keyword search matches only the expected post
    await enterSearchQuery(page, isMobile, `quiet-harbor-${stamp}`);
    const cards = page.getByTestId("home-post-card");
    await expect(cards.filter({ hasText: plainPostTitle })).toHaveCount(1);
    await expect(cards.filter({ hasText: specialPostTitle })).toHaveCount(0);

    // Unclosed '(' and '[' previously broke MongoDB $regex with database error 51111 (#880)
    await enterSearchQuery(page, isMobile, parenToken);
    await expect(cards.filter({ hasText: specialPostTitle })).toHaveCount(1);
    await expect(page.locator('[data-sonner-toast][data-type="error"]')).toHaveCount(0);
    await expect(page.getByText("Posts couldn't load.")).toHaveCount(0);

    await enterSearchQuery(page, isMobile, bracketToken);
    await expect(cards.filter({ hasText: specialPostTitle })).toHaveCount(1);
    await expect(page.locator('[data-sonner-toast][data-type="error"]')).toHaveCount(0);
    await expect(page.getByText("Posts couldn't load.")).toHaveCount(0);

    // Clear restores unfiltered state
    await clearSearchQuery(page, isMobile);
    await expect(page.locator('[data-sonner-toast][data-type="error"]')).toHaveCount(0);
  });

  test("searches posts by @member and shows empty result for unmatched query", async ({
    page,
    isMobile,
  }) => {
    await page.goto("/");
    await waitForHomeFeedReady(page, isMobile);

    await enterSearchQuery(page, isMobile, `@${memberUser.username}`);
    const cards = page.getByTestId("home-post-card");
    await expect(cards.filter({ hasText: memberPostTitle })).toHaveCount(1);
    await expect(cards.filter({ hasText: otherPostTitle })).toHaveCount(0);

    await enterSearchQuery(page, isMobile, `zzznomatch-${stamp}-empty`);
    await expect(cards).toHaveCount(0);
    await expect(page.getByText("No posts match these filters.")).toBeVisible();
    await expect(page.locator('[data-sonner-toast][data-type="error"]')).toHaveCount(0);
  });

  test('filters posts by date range including posts from the "To" day (#882)', async ({
    page,
    isMobile,
  }) => {
    const todayUtc = utcDateOffset(0);
    const yesterdayUtc = utcDateOffset(-1);
    const threeDaysAgoUtc = utcDateOffset(-3);

    await page.goto("/");
    await waitForHomeFeedReady(page, isMobile);

    // Scope with text search so our freshly created post is isolated from pre-existing posts
    await enterSearchQuery(page, isMobile, `quiet-harbor-${stamp}`);
    const cards = page.getByTestId("home-post-card");
    await expect(cards.filter({ hasText: plainPostTitle })).toHaveCount(1);

    // Setting From and To to today (UTC) must still include today's post (#882)
    await setDateRange(page, isMobile, todayUtc, todayUtc);
    await expect(cards.filter({ hasText: plainPostTitle })).toHaveCount(1);
    await expect(page.locator('[data-sonner-toast][data-type="error"]')).toHaveCount(0);

    // Setting To to yesterday (UTC) excludes today's post
    await setDateRange(page, isMobile, threeDaysAgoUtc, yesterdayUtc);
    await expect(cards.filter({ hasText: plainPostTitle })).toHaveCount(0);
    await expect(page.getByText("No posts match these filters.")).toBeVisible();
  });
});
