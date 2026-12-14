import { expect, test } from "@playwright/test";

test("visitors are directed to the private Library sign-in screen", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/login/u);
  await expect(page.locator("body")).toMatchAriaSnapshot(`
    - heading "The Useful Parts" [level=1]
    - paragraph: Your private Library.
    - button "Sign in with Google"
  `);
  await expect(
    page.getByRole("heading", { name: "Library", exact: true })
  ).toHaveCount(0);
});

test("Inbox requires an owner session", async ({ page }) => {
  await page.goto("/inbox");
  await expect(page).toHaveURL(/\/login/u);
  await expect(
    page.getByRole("heading", { name: "Inbox", exact: true })
  ).toHaveCount(0);
});

test("All Items requires an owner session", async ({ page }) => {
  await page.goto("/all-items");
  await expect(page).toHaveURL(/\/login/u);
  await expect(
    page.getByRole("heading", { name: "All Items", exact: true })
  ).toHaveCount(0);
});

test("Unreviewed agent items requires an owner session", async ({ page }) => {
  await page.goto("/unreviewed-agent-items");
  await expect(page).toHaveURL(/\/login/u);
});

test("access denied and session expired are distinct sign-in states", async ({
  page,
}) => {
  await page.goto("/login?reason=denied");
  await expect(page.getByRole("alert")).toHaveText("Access denied.");
  await page.goto("/login?reason=expired");
  await expect(page.getByRole("alert")).toHaveText(
    "Session expired. Sign in again."
  );
});

test("private files require an owner session", async ({ request }) => {
  const response = await request.get(
    "/api/assets/550e8400-e29b-41d4-a716-446655440000"
  );
  expect(response.status()).toBe(401);
  expect(response.headers()["cache-control"]).toContain("no-store");
});
