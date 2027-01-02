/**
 * The About page's newsletter and contact forms (#945), with the API mocked in the browser.
 */
import { expect, test, type Page } from "@playwright/test";

/** Answers each GraphQL operation with `true` and records which ones ran. */
async function mockApi(page: Page): Promise<string[]> {
  const operations: string[] = [];
  await page.route("**/graphql", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    const { operationName } = route.request().postDataJSON() as { operationName: string };
    operations.push(operationName);
    await route.fulfill({ json: { data: { [operationName]: true } } });
  });
  return operations;
}

test.describe("About page forms", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("newsletter signup and contact are submitted separately", async ({ page }) => {
    const operations = await mockApi(page);
    await page.goto("/about");

    const newsletter = page.getByRole("form", { name: "Newsletter signup" });
    await newsletter.getByLabel("Email address").fill("reader@example.com");
    await newsletter.getByRole("button", { name: "Subscribe" }).click();
    await expect(newsletter.getByRole("status")).toContainText("Check your inbox");
    expect(operations).toEqual(["subscribeToNewsletter"]);

    const contact = page.getByRole("form", { name: "Contact us" });
    await contact.getByLabel("Email address").fill("visitor@example.com");
    await contact.getByLabel("Message").fill("Hello");
    await contact.getByRole("button", { name: "Send message" }).click();
    await expect(contact.getByRole("status")).toContainText("Your message was sent");
    expect(operations).toEqual(["subscribeToNewsletter", "sendContactMessage"]);
  });

  test("opening a confirmation link changes nothing until the button is pressed", async ({
    page,
  }) => {
    const operations = await mockApi(page);
    await page.goto("/newsletter/confirm#token=abc");
    const button = page.getByRole("button", { name: "Confirm signup" });
    await expect(button).toBeVisible();
    expect(operations).toEqual([]);
    await button.click();
    await expect(page.getByRole("heading", { name: "You’re subscribed" })).toBeVisible();
    expect(operations).toEqual(["confirmNewsletterSubscription"]);
  });
});
