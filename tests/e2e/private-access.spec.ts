import { expect, test } from "@playwright/test";

test("visitors are directed to the private Library sign-in screen", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/login/u);
  await expect(page.getByRole("main")).toMatchAriaSnapshot(`
    - heading "Find it once. Reuse it anywhere." [level=1]
    - paragraph: A private library for the design, code, product and AI parts worth keeping, each saved with why you kept it. Bring them into your next project, or let Codex and Claude Code look them up.
    - heading "Private Library" [level=2]
    - paragraph: Only the owner's Google account opens this Library.
    - button "Sign in with Google"
  `);
  await expect(page.getByRole("navigation")).toHaveCount(0);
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
  await expect(
    page.getByRole("alert").getByRole("heading", { name: "Access denied" })
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Sign in with Google" })
  ).toBeEnabled();
  await page.goto("/login?reason=expired");
  await expect(
    page.getByRole("alert").getByRole("heading", { name: "Session expired" })
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Sign in with Google" })
  ).toBeEnabled();
});

test("Google sign-in retains focus while pending and can be retried", async ({
  page,
}) => {
  await page.goto("/login");
  const firstResponse = Promise.withResolvers<undefined>();
  let attempts = 0;
  await page.route("**/api/auth/sign-in/social", async (route) => {
    attempts += 1;
    if (attempts === 1) {
      await firstResponse.promise;
      await route.fulfill({ status: 503, json: { message: "Unavailable" } });
      return;
    }
    await route.fulfill({
      json: { redirect: true, url: "/login?reason=denied" },
    });
  });

  const signIn = page.getByRole("button", { name: "Sign in with Google" });
  const pending = page.getByRole("button", { name: "Signing in…" });

  await expect(signIn).toBeEnabled();
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("link", { name: "Skip to content" })
  ).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(signIn).toBeFocused();
  try {
    const [request] = await Promise.all([
      page.waitForRequest("**/api/auth/sign-in/social"),
      page.keyboard.press("Enter"),
    ]);
    expect(request.postDataJSON()).toMatchObject({
      provider: "google",
      callbackURL: "/",
      errorCallbackURL: "/login?reason=denied",
    });
    await expect(pending).toBeDisabled();
    await expect(pending).toBeFocused();
    await page.keyboard.press("Enter");
  } finally {
    firstResponse.resolve(undefined);
  }

  await expect(page.getByRole("alert")).toHaveText(
    "Sign in unavailable. Try again."
  );
  await expect(signIn).toBeFocused();
  expect(attempts).toBe(1);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/login\?reason=denied$/u);
});

test("private files require an owner session", async ({ request }) => {
  const response = await request.get(
    "/api/assets/550e8400-e29b-41d4-a716-446655440000"
  );
  expect(response.status()).toBe(401);
  expect(response.headers()["cache-control"]).toContain("no-store");
});
