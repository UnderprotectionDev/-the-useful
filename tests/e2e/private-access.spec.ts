import { expect, test } from "@playwright/test";
import sharp from "sharp";

import { ownerClient } from "./fixtures/owner-client";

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

test("first-visit text responses are compressed", async ({ page }) => {
  test.skip(
    process.env.E2E_MODE === "development",
    "Only the production build ships compressed files"
  );
  const [response, script] = await Promise.all([
    page.goto("/login"),
    // Files under 1 KiB are served as they are.
    page.waitForResponse(async (candidate) => {
      if (!/\/assets\/.+\.js$/u.test(candidate.url())) {
        return false;
      }
      const body = await candidate.body();
      return body.byteLength > 1024;
    }),
  ]);
  if (response === null) {
    throw new Error("Missing document response");
  }
  const [documentHeaders, scriptHeaders] = await Promise.all([
    response.allHeaders(),
    script.allHeaders(),
  ]);
  for (const headers of [documentHeaders, scriptHeaders]) {
    expect(headers["content-encoding"]).toMatch(/^(?:gzip|br)$/u);
    expect(headers.vary?.toLowerCase()).toContain("accept-encoding");
  }
  expect(scriptHeaders["cache-control"]).toContain("immutable");
});

test("owner writes from another Origin are refused over HTTP while the Library renders", async ({
  page,
  context,
  baseURL,
}) => {
  test.skip(
    process.env.PRIVATE_ACCESS_TEST_DATABASE !== "1",
    "Requires the isolated owner fixture"
  );
  await ownerClient(context, baseURL);
  const name = `Origin ${crypto.randomUUID()}`;
  const create = async (origin: string) =>
    await context.request.post("/api/rpc/collections/create", {
      headers: { origin },
      data: { json: { name, parentId: null } },
    });
  const refused = await create("https://attacker.example");
  expect(refused.status()).toBe(403);
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Library", exact: true })
  ).toBeVisible();
  await expect(page.getByText(name)).toHaveCount(0);
  const accepted = await create(new URL(page.url()).origin);
  expect(accepted.status()).toBe(200);
  await page.reload();
  await expect(page.getByText(name).first()).toBeVisible();
});

test("a viewed private image needs a current session, and signing out returns to sign-in", async ({
  page,
  context,
  playwright,
  baseURL,
}) => {
  test.skip(
    process.env.PRIVATE_ACCESS_TEST_DATABASE !== "1",
    "Requires the isolated owner fixture"
  );
  const owner = await ownerClient(context, baseURL);
  const image = await sharp({
    create: { width: 2400, height: 1200, channels: 3, background: "#336699" },
  })
    .png()
    .toBuffer();
  const { id } = await owner.items.capture({
    title: "Cached image",
    collectionIds: [],
    content: {
      kind: "image",
      file: new File([new Uint8Array(image)], "cached.png", {
        type: "image/png",
      }),
    },
  });
  await page.goto(`/items/${id}`);
  const picture = page
    .getByRole("region", { name: "Content", exact: true })
    .getByRole("img", { name: "cached.png" });
  await expect(picture).toHaveJSProperty("naturalWidth", 1600);
  const source = await picture.getAttribute("src");
  if (source === null) {
    throw new Error("Missing image source");
  }
  const load = async () =>
    await page.evaluate(async (url) => {
      const response = await fetch(url);
      await response.arrayBuffer();
      return response.status;
    }, source);
  expect(await load()).toBe(200);

  // The session ends elsewhere while this browser keeps its cookie and copies.
  const elsewhere = await playwright.request.newContext({
    baseURL,
    storageState: await context.storageState(),
    extraHTTPHeaders: { origin: new URL(page.url()).origin },
  });
  const ended = await elsewhere.post("/api/auth/sign-out", { data: {} });
  expect(ended.ok()).toBe(true);
  await elsewhere.dispose();
  expect(await load()).toBe(401);

  await ownerClient(context, baseURL);
  await page.reload();
  await expect(picture).toHaveJSProperty("naturalWidth", 1600);
  const signOut = page.getByRole("menuitem", { name: "Sign out" });
  // Retries the click: the development server may still be hydrating.
  await expect(async () => {
    if (!(await signOut.isVisible())) {
      await page.getByRole("button", { name: "Account", exact: true }).click();
    }
    await expect(signOut).toBeVisible({ timeout: 1000 });
  }).toPass();
  await signOut.click();
  await expect(page).toHaveURL(/\/login/u);
  expect(await load()).toBe(401);
});
