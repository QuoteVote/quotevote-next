/**
 * Member Profile E2E specs (profile.spec.ts)
 *
 * Covers member profiles against a real local backend (no mocks):
 * - Opening a member's profile from a post
 * - Viewing their posts and activity and filtering by activity type
 * - Following and unfollowing (persisted across reloads)
 * - Signed-out visitor view (public profile + auth gate on follow)
 *
 * Viewports: Desktop, Mobile (playwright.config.ts projects)
 */
import { test, expect, type Page } from "@playwright/test";
import {
  commentOnPostViaApi,
  createPostViaApi,
  deletePostViaApi,
  findTagIdByTitle,
  loginViaApi,
  quoteOnPostViaApi,
  voteOnPostViaApi,
  type AuthSession,
} from "./helpers/api";
import { AUTHOR_PASSWORD, AUTHOR_USERNAME } from "./helpers/auth";
import { isLocalApi, seedFreshUser, type SeededUser } from "./helpers/local-seed";
import { PUBLIC_TAG_NAME } from "./helpers/post-composer";

const SKIP_NOT_LOCAL =
  "Creates a member and activity, so it only runs against a local API (set E2E_API_URL)";

async function openAuthorProfileFromPost(
  page: Page,
  authorName: string,
  username: string
): Promise<void> {
  const profileButton = page.getByRole("button", { name: `${authorName}'s profile` });
  await expect(profileButton).toBeVisible({ timeout: 30_000 });
  await expect(async () => {
    await profileButton.click();
    await expect(page).toHaveURL(new RegExp(`/profile/${username}$`), { timeout: 3_000 });
  }).toPass({ timeout: 20_000 });
}

test.describe("E2E-PROFILE: Member profiles", () => {
  test.describe.configure({ mode: "serial" });
  test.skip(!AUTHOR_PASSWORD, "E2E_AUTHOR_PASSWORD is required");
  test.skip(!isLocalApi(), SKIP_NOT_LOCAL);

  let authorSession: AuthSession;
  let targetUser: SeededUser;
  let targetSession: AuthSession;
  let targetPostTitle: string;
  let targetPostUrl: string;
  let commentText: string;
  let passageWords: string;
  const createdPosts: Array<{ id: string; token: string }> = [];

  test.beforeAll(async () => {
    authorSession = await loginViaApi(AUTHOR_USERNAME, AUTHOR_PASSWORD);
    targetUser = seedFreshUser();
    targetSession = await loginViaApi(targetUser.username, targetUser.password);
    const tagId = await findTagIdByTitle(authorSession.token, PUBLIC_TAG_NAME);

    const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    targetPostTitle = `Profile Target Post ${stamp}`;
    commentText = `Profile activity comment ${stamp}`;
    passageWords = `Passage-${stamp} highlights civic dialogue`;

    const targetPost = await createPostViaApi(targetSession.token, {
      userId: targetSession.user._id,
      tagId,
      title: targetPostTitle,
      text: `Thoughts shared by ${targetUser.username} for profile E2E (${stamp}).`,
    });
    createdPosts.push({ id: targetPost._id, token: targetSession.token });
    targetPostUrl = targetPost.url ?? `/post/x/x/${targetPost._id}`;

    const hostPost = await createPostViaApi(authorSession.token, {
      userId: authorSession.user._id,
      tagId,
      title: `Profile Activity Host ${stamp}`,
      text: `${passageWords} for member activity verification.`,
    });
    createdPosts.push({ id: hostPost._id, token: authorSession.token });

    await voteOnPostViaApi(targetSession.token, {
      postId: hostPost._id,
      userId: targetSession.user._id,
      type: "up",
      tags: "#agree",
      words: 4,
    });
    await commentOnPostViaApi(targetSession.token, {
      postId: hostPost._id,
      userId: targetSession.user._id,
      content: commentText,
    });
    await quoteOnPostViaApi(targetSession.token, {
      postId: hostPost._id,
      quoter: targetSession.user._id,
      quoted: authorSession.user._id,
      quote: passageWords,
      startWordIndex: 0,
      endWordIndex: passageWords.length,
    });
  });

  test.afterAll(async () => {
    for (const post of createdPosts.splice(0)) {
      await deletePostViaApi(post.id, post.token);
    }
  });

  test("opens a member profile and filters their posts and activity", async ({ page }) => {
    await page.goto(targetPostUrl);
    await openAuthorProfileFromPost(page, targetUser.name, targetUser.username);

    const header = page.getByTestId("profile-header");
    await expect(header.getByRole("heading", { name: targetUser.name })).toBeVisible();
    await expect(header.getByText(`@${targetUser.username}`)).toBeVisible();

    const activitySection = page.getByTestId("profile-activity-section");
    const cards = activitySection.getByTestId("activity-card");
    await expect(cards.filter({ hasText: targetPostTitle })).toBeVisible({ timeout: 30_000 });
    await expect(cards.filter({ hasText: commentText })).toBeVisible();
    await expect(cards.filter({ hasText: "↑ Upvoted" })).toBeVisible();
    await expect(cards.filter({ hasText: "Quoted" })).toBeVisible();

    const filters = page.getByTestId("profile-activity-filters");

    // Posts filter
    await filters.getByRole("button", { name: "Posts", exact: true }).click();
    await expect(cards.filter({ hasText: targetPostTitle })).toBeVisible();
    await expect(cards.filter({ hasText: commentText })).toHaveCount(0);
    await expect(cards.filter({ hasText: "↑ Upvoted" })).toHaveCount(0);

    // Voted filter
    await filters.getByRole("button", { name: "All", exact: true }).click();
    await filters.getByRole("button", { name: "Voted", exact: true }).click();
    await expect(cards.filter({ hasText: "↑ Upvoted" })).toBeVisible();
    await expect(cards.filter({ hasText: targetPostTitle })).toHaveCount(0);

    // Commented filter
    await filters.getByRole("button", { name: "All", exact: true }).click();
    await filters.getByRole("button", { name: "Commented", exact: true }).click();
    await expect(cards.filter({ hasText: commentText })).toBeVisible();
    await expect(cards.filter({ hasText: targetPostTitle })).toHaveCount(0);

    // Quoted filter
    await filters.getByRole("button", { name: "All", exact: true }).click();
    await filters.getByRole("button", { name: "Quoted", exact: true }).click();
    await expect(
      cards.filter({ hasText: "Quoted" }).filter({ hasText: passageWords })
    ).toBeVisible();
    await expect(cards.filter({ hasText: targetPostTitle })).toHaveCount(0);

    await expect(page.locator('[data-sonner-toast][data-type="error"]')).toHaveCount(0);
  });

  test("follows and unfollows a member with persisted counts", async ({ page }) => {
    await page.goto(`/profile/${targetUser.username}`);
    const header = page.getByTestId("profile-header");
    await expect(header.getByRole("heading", { name: targetUser.name })).toBeVisible();

    const followersStat = header.getByRole("button", { name: /followers/i });
    await expect(followersStat).toContainText("0");

    // Follow
    const followButton = header.getByRole("button", { name: /^follow$/i });
    await expect(followButton).toBeVisible();
    await followButton.click();

    const followingButton = header.getByRole("button", { name: /unfollow/i });
    await expect(followingButton).toBeVisible();
    await expect(followersStat).toContainText("1");
    await expect(page.getByText(`You're following @${targetUser.username}`)).toBeVisible();

    // Reload confirms follow persisted
    await page.reload();
    await expect(header.getByRole("button", { name: /unfollow/i })).toBeVisible();
    await expect(header.getByRole("button", { name: /followers/i })).toContainText("1");

    // Unfollow
    await header.getByRole("button", { name: /unfollow/i }).click();
    await expect(header.getByRole("button", { name: /^follow$/i })).toBeVisible();
    await expect(header.getByRole("button", { name: /followers/i })).toContainText("0");
    await expect(page.getByText(`You unfollowed @${targetUser.username}`)).toBeVisible();

    // Reload confirms unfollow persisted
    await page.reload();
    await expect(header.getByRole("button", { name: /^follow$/i })).toBeVisible();
    await expect(header.getByRole("button", { name: /followers/i })).toContainText("0");
    await expect(page.locator('[data-sonner-toast][data-type="error"]')).toHaveCount(0);
  });

  test("renders signed-out profile view and prompts sign-in on follow", async ({
    browser,
  }, testInfo) => {
    const guestContext = await browser.newContext({
      ...testInfo.project.use,
      storageState: { cookies: [], origins: [] },
    });
    const guestPage = await guestContext.newPage();

    try {
      await guestPage.goto(`/profile/${targetUser.username}`);
      await expect(guestPage).toHaveURL(new RegExp(`/profile/${targetUser.username}$`));

      const header = guestPage.getByTestId("profile-header");
      await expect(header.getByRole("heading", { name: targetUser.name })).toBeVisible();
      await expect(header.getByText(`@${targetUser.username}`)).toBeVisible();
      await expect(guestPage.getByTestId("edit-profile-button")).toHaveCount(0);

      // Public posts/activity remain visible to signed-out visitors
      await expect(
        guestPage
          .getByTestId("profile-activity-section")
          .getByTestId("activity-card")
          .filter({ hasText: targetPostTitle })
      ).toBeVisible({ timeout: 30_000 });

      // Attempting to follow prompts auth modal rather than mutating follow state
      await header.getByRole("button", { name: /^follow$/i }).click();
      await expect(guestPage.getByRole("dialog")).toBeVisible();
      await guestPage.keyboard.press("Escape");
      await expect(guestPage.getByRole("dialog")).toBeHidden();
      await expect(header.getByRole("button", { name: /followers/i })).toContainText("0");
    } finally {
      await guestContext.close();
    }
  });
});
