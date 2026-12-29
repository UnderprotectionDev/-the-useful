import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { AxeBuilder } from "@axe-core/playwright";
import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import type { RouterClient } from "@orpc/server";
import { expect } from "@playwright/test";
import sharp from "sharp";

import type { rpcRouter } from "@/server/orpc/router.server";

import { test } from "./fixtures/browser";
import {
  archiveItem,
  openInspectorTab,
  moveToTrash,
} from "./fixtures/item-page";
import { ownerClient } from "./fixtures/owner-client";

test("owner searches and opens Collection and Item results with the keyboard", async ({
  page,
  context,
  baseURL,
}) => {
  test.skip(
    process.env.PRIVATE_ACCESS_TEST_DATABASE !== "1",
    "Requires the isolated owner fixture"
  );
  if (baseURL === undefined) {
    throw new Error("Missing baseURL");
  }
  const cookie = execFileSync(
    "bun",
    [fileURLToPath(new URL("fixtures/owner-session.ts", import.meta.url))],
    { encoding: "utf-8" }
  );
  const separator = cookie.indexOf("=");
  await context.addCookies([
    {
      name: cookie.slice(0, separator),
      value: cookie.slice(separator + 1),
      url: baseURL,
    },
  ]);
  const client: RouterClient<typeof rpcRouter> = createORPCClient(
    new RPCLink({ origin: baseURL, url: "/api/rpc", headers: { cookie } })
  );
  const parent = await client.collections.create({
    name: `Search E2E ${crypto.randomUUID()}`,
    parentId: null,
  });
  const child = await client.collections.create({
    name: "Precise keyboard target",
    parentId: parent.id,
  });
  const image = await sharp({
    create: { width: 32, height: 32, channels: 3, background: "#ff3377" },
  })
    .png()
    .toBuffer();
  const record = await client.items.capture({
    title: "Keyboard target Item",
    content: [
      { kind: "text", text: "Useful keyboard example" },
      { kind: "image", file: new File([image], "preview.png") },
    ],
    collectionIds: [child.id],
  });
  await page.goto(`/collections/${parent.id}`);
  await expect(
    page
      .getByRole("navigation", { name: "Library navigation" })
      .getByRole("button", { name: "New Item", exact: true })
  ).toBeEnabled({ timeout: 15_000 });
  const scopeTrigger = page.getByRole("button", { name: /^Search in /u });
  const searchTrigger = page.getByRole("button", {
    name: "Search",
    exact: true,
  });
  const palette = page.getByRole("dialog", { name: "Command Palette" });
  const paletteInput = palette.getByRole("combobox", {
    name: "Search Items and Collections",
  });
  const viewAll = palette.getByRole("option", { name: "View all results" });
  const resultsPage = page.getByRole("region", { name: "Search", exact: true });
  const input = resultsPage.getByRole("combobox", { name: "Search Library" });
  const scopeMenu = page.getByRole("button", { name: /^Search in:/u });
  const history = page.getByRole("button", { name: /^History:/u });
  await searchTrigger.press("Enter");
  await expect(paletteInput).toBeFocused();
  await expect(page).toHaveURL(`/collections/${parent.id}`);
  await paletteInput.fill(record.title);
  await expect(viewAll).toBeVisible();
  await paletteInput.press("End");
  await paletteInput.press("Enter");
  await expect(page).toHaveURL(
    (url) =>
      url.pathname === "/search" &&
      url.searchParams.get("query") === record.title
  );
  await expect(
    resultsPage.getByRole("heading", { name: "Search", level: 1 })
  ).toBeFocused();
  await expect(scopeMenu).toContainText("Library");
  await page.getByRole("link", { name: "Close Search page" }).press("Enter");
  await expect(page).toHaveURL(
    (url) => url.pathname === `/collections/${parent.id}`
  );
  await scopeTrigger.press("Enter");
  await expect(
    palette.getByRole("option", { name: new RegExp(record.title, "u") })
  ).toHaveAttribute("aria-selected", "true");
  await paletteInput.fill(record.title);
  await expect(viewAll).toBeVisible();
  await paletteInput.press("End");
  await expect(viewAll).toHaveAttribute("aria-selected", "true");
  await paletteInput.press("Enter");
  await expect(resultsPage).toBeVisible();
  await expect(scopeMenu).toContainText(parent.name);
  await expect(page).toHaveURL(
    (url) =>
      url.pathname === "/search" &&
      url.searchParams.get("collectionId") === parent.id
  );
  let searchRequests = 0;
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === "/api/rpc/search/query") {
      searchRequests += 1;
    }
  });
  await input.fill("keyboard target");
  await input.press("Enter");
  const item = resultsPage.getByRole("link", {
    name: record.title,
    exact: true,
  });
  await expect(item).toBeVisible();
  await expect(
    resultsPage.getByRole("link", { name: child.name, exact: true })
  ).toBeVisible();
  const preview = resultsPage
    .getByRole("listitem")
    .filter({
      has: page.getByRole("link", { name: record.title, exact: true }),
    })
    .locator("img");
  await expect(preview).toBeVisible();
  await expect(preview).toHaveJSProperty("naturalWidth", 32);
  await expect(preview).toHaveAttribute(
    "src",
    /\/api\/assets\/[^?]+\?view=thumbnail$/u
  );
  const accessibility = await new AxeBuilder({ page }).analyze();
  expect(accessibility.violations).toEqual([]);
  expect(searchRequests).toBe(1);

  await input.fill("keyboard");
  await expect(page.getByText(/^Results below still show/u)).toBeVisible();
  await input.press("Escape");
  await expect(input).toHaveValue("keyboard target");

  await resultsPage.getByRole("button", { name: "Collections 1" }).click();
  await resultsPage
    .getByRole("button", { name: "Validity", exact: true })
    .click();
  await page.getByRole("checkbox", { name: /^Unspecified/u }).press("Space");
  await page.keyboard.press("Escape");
  await expect(
    resultsPage.getByRole("button", { name: "All 1" })
  ).toHaveAttribute("aria-pressed", "true");
  await expect(item).toBeVisible();
  await resultsPage.getByRole("button", { name: /^Remove Validity:/u }).click();

  await item.press("Enter");
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByRole("link", { name: "Open as page" })
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(item).toBeFocused();
  await page.goBack();
  await expect(page).toHaveURL(`/collections/${parent.id}`);
  await page.goForward();
  await expect(item).toBeVisible();

  await page
    .getByRole("button", { name: "Collection", exact: true })
    .press("Enter");
  const collectionFilter = page.getByRole("treeitem", {
    name: child.name,
    exact: true,
  });
  await collectionFilter.press("Space");
  await expect(collectionFilter).toHaveAttribute("aria-checked", "true");
  await expect(item).toBeVisible();
  await expect(
    resultsPage.getByRole("link", { name: child.name, exact: true })
  ).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page
    .getByRole("button", { name: /^Remove Collection:/u })
    .press("Enter");
  await expect(
    resultsPage.getByRole("link", { name: child.name, exact: true })
  ).toBeVisible();

  await scopeMenu.press("Enter");
  await expect(page.getByRole("tree", { name: "Search scope" })).toBeVisible();
  await page
    .getByRole("radio", { name: /^Direct members only/u })
    .press("Space");
  await page.keyboard.press("Escape");
  await expect(item).toHaveCount(0);
  await scopeMenu.press("Enter");
  await page
    .getByRole("radio", { name: /^Include subcollections/u })
    .press("Space");
  await page.keyboard.press("Escape");
  await expect(item).toBeVisible();
  await input.fill("nonexistentsearchterm");
  await input.press("Enter");
  await expect(page.getByText(/^No results for/u)).toBeVisible();
  await input.fill("keyboard target");
  await input.press("Enter");
  await item.focus();
  await item.press("Enter");
  // Results open in the Item modal; "Open as page" replaces it with the page.
  await page.getByRole("link", { name: "Open as page" }).click();
  await expect(page).toHaveURL(`/items/${record.id}`);
  await page.goBack();
  const collectionResult = resultsPage.getByRole("link", {
    name: child.name,
    exact: true,
  });
  await collectionResult.focus();
  await collectionResult.press("Enter");
  await expect(page).toHaveURL(`/collections/${child.id}`);
  await page.goBack();
  await expect(input).toBeVisible();
  const searchRpc = "**/api/rpc/search/query";
  await page.route(searchRpc, async (request) => {
    await request.abort("failed");
  });
  await input.fill("Useful keyboard example");
  await input.press("Enter");
  await expect(page.getByRole("alert")).toContainText("Search couldn’t finish");
  await expect(page.getByText(/^No results for/u)).toHaveCount(0);
  await page.unroute(searchRpc);
  await page.getByRole("button", { name: "Retry", exact: true }).press("Enter");
  await expect(item).toBeVisible();

  // Age alone must not hide rows: refetch an expired, still valid search on
  // window focus while its response is held.
  const aged = Promise.withResolvers<undefined>();
  await page.clock.install();
  await page.clock.fastForward("01:00");
  const agedRequest = page.waitForRequest(searchRpc);
  await page.route(searchRpc, async (request) => {
    await aged.promise;
    await request.continue();
  });
  try {
    await page.evaluate(() =>
      window.dispatchEvent(new Event("visibilitychange"))
    );
    await agedRequest;
    await expect(item).toBeVisible();
    await expect(resultsPage.getByText(/^Searching /u)).toHaveCount(0);
  } finally {
    aged.resolve(undefined);
    await page.unrouteAll({ behavior: "wait" });
  }
  await page.clock.resume();

  // The same search is still cached when returning from a real UI mutation.
  // Invalidation must refresh it without waiting for the freshness window.
  await item.press("Enter");
  // Results open in the Item modal; "Open as page" replaces it with the page.
  await page.getByRole("link", { name: "Open as page" }).click();
  await expect(page).toHaveURL(`/items/${record.id}`);
  await archiveItem(page);
  await expect(
    page.getByRole("button", { name: "Unarchive", exact: true })
  ).toBeEnabled();
  // Hold the fresh search response: an invalidated cached Item must not be
  // rendered even while the replacement results are still being fetched.
  const backWhileRefreshing = async () => {
    const refresh = Promise.withResolvers<undefined>();
    const requested = page.waitForRequest(searchRpc);
    await page.route(searchRpc, async (request) => {
      await refresh.promise;
      await request.continue();
    });
    try {
      await page.goBack();
      await requested;
      await expect(input).toBeVisible();
      await expect(item).toHaveCount(0, { timeout: 1000 });
      await expect(resultsPage.getByText(/^Searching /u)).toBeVisible();
    } finally {
      refresh.resolve(undefined);
      await page.unrouteAll({ behavior: "wait" });
    }
    await expect(resultsPage.getByText(/^No results for/u)).toBeVisible();
    await expect(item).toHaveCount(0);
  };
  await backWhileRefreshing();

  // Prime a history result, then Trash the record. The same cached query
  // must not show it during its refresh even with both history flags enabled.
  const archivedFilter = page.getByRole("checkbox", {
    name: "Archived Items",
  });
  const deprecatedFilter = page.getByRole("checkbox", {
    name: "Deprecated Items",
  });
  await history.press("Enter");
  await archivedFilter.press("Space");
  await expect(item).toBeVisible();
  await deprecatedFilter.press("Space");
  await expect(deprecatedFilter).toBeChecked();
  await expect(item).toBeVisible();
  await page.keyboard.press("Escape");
  await item.press("Enter");
  // Results open in the Item modal; "Open as page" replaces it with the page.
  await page.getByRole("link", { name: "Open as page" }).click();
  await expect(page).toHaveURL(`/items/${record.id}`);
  await moveToTrash(page);
  await expect(page).toHaveURL("/trash");
  await backWhileRefreshing();
  await history.press("Enter");
  await expect(archivedFilter).toBeChecked();
  await expect(deprecatedFilter).toBeChecked();
  await page.keyboard.press("Escape");

  await Promise.all(
    Array.from(
      { length: 24 },
      async (_, index) =>
        await client.items.capture({
          title: `Keyboard pagination ${index}`,
          content: { kind: "text", text: "pagingexample" },
          collectionIds: [child.id],
        })
    )
  );
  await client.items.capture({
    title: "Keyboard pagination final",
    content: { kind: "text", text: "pagingexample" },
    collectionIds: [child.id],
  });
  await input.fill("pagingexample");
  await input.press("Enter");
  const results = page.getByRole("list", { name: "Search results" });
  await expect(results.getByRole("link")).toHaveCount(24);
  await page.getByRole("button", { name: "Next", exact: true }).press("Enter");
  await expect(results.getByRole("link")).toHaveCount(1);
  await expect(page.getByText("Page 2", { exact: true })).toBeVisible();
  await page
    .getByRole("button", { name: "Previous", exact: true })
    .press("Enter");
  await expect(results.getByRole("link")).toHaveCount(24);
});

test("owner includes history with the keyboard, resets pagination and opens Archived results", async ({
  page,
  context,
  baseURL,
}) => {
  test.skip(
    process.env.PRIVATE_ACCESS_TEST_DATABASE !== "1",
    "Requires the isolated owner fixture"
  );
  if (baseURL === undefined) {
    throw new Error("Missing baseURL");
  }
  const cookie = execFileSync(
    "bun",
    [fileURLToPath(new URL("fixtures/owner-session.ts", import.meta.url))],
    { encoding: "utf-8" }
  );
  const separator = cookie.indexOf("=");
  await context.addCookies([
    {
      name: cookie.slice(0, separator),
      value: cookie.slice(separator + 1),
      url: baseURL,
    },
  ]);
  const client: RouterClient<typeof rpcRouter> = createORPCClient(
    new RPCLink({ origin: baseURL, url: "/api/rpc", headers: { cookie } })
  );
  const scope = await client.collections.create({
    name: `History E2E ${crypto.randomUUID()}`,
    parentId: null,
  });
  const capture = async (title: string) =>
    await client.items.capture({
      title,
      content: { kind: "text", text: "historypagingexample" },
      collectionIds: [scope.id],
    });
  const current = await capture("Current history Item");
  const archived = await capture("Archived history Item");
  const deprecated = await capture("Deprecated history Item");
  const both = await capture("Archived and Deprecated history Item");
  const trashed = await capture("Trashed history Item");
  await client.items.archive({ id: archived.id });
  await Promise.all(
    [deprecated, both, trashed].map(
      async ({ id }) =>
        await client.items.setValidity({
          id,
          revision: 0,
          validity: "deprecated",
        })
    )
  );
  await client.items.archive({ id: both.id });
  await client.items.trash({ id: trashed.id });
  await Promise.all(
    Array.from({ length: 23 }, async (_, index) => {
      const record = await capture(`Archived page Item ${index}`);
      await client.items.archive({ id: record.id });
    })
  );
  await page.goto(`/search?collectionId=${scope.id}`);
  await expect(
    page
      .getByRole("navigation", { name: "Library navigation" })
      .getByRole("button", { name: "New Item", exact: true })
  ).toBeEnabled({ timeout: 15_000 });
  const history = page.getByRole("button", { name: /^History:/u });
  await expect(
    page.getByRole("button", { name: /^Search in:/u })
  ).toContainText(scope.name);
  const archivedFilter = page.getByRole("checkbox", {
    name: "Archived Items",
  });
  const deprecatedFilter = page.getByRole("checkbox", {
    name: "Deprecated Items",
  });
  const openHistory = async () => {
    await history.press("Enter");
    await expect(archivedFilter).toBeFocused();
  };
  await openHistory();
  const results = page.getByRole("list", { name: "Search results" });
  await expect(archivedFilter).not.toBeChecked();
  await expect(deprecatedFilter).not.toBeChecked();
  await page.keyboard.press("Escape");
  await expect(
    page.getByText("Search your Library", { exact: true })
  ).toBeVisible();
  const input = page.getByRole("combobox", { name: "Search Library" });
  await input.fill("historypagingexample");
  await input.press("Enter");
  await expect(results.getByRole("link")).toHaveCount(1);
  await expect(
    results.getByRole("link", { name: current.title })
  ).toBeVisible();

  await openHistory();
  await archivedFilter.press("Space");
  await expect(archivedFilter).toBeChecked();
  await expect(results.getByRole("link")).toHaveCount(24);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Next", exact: true }).press("Enter");
  await expect(page.getByText("Page 2", { exact: true })).toBeVisible();
  await expect(results.getByRole("link")).toHaveCount(1);

  await openHistory();
  await deprecatedFilter.press("Space");
  await expect(deprecatedFilter).toBeChecked();
  await expect(archivedFilter).toBeChecked();
  await expect(page.getByText("Page 1", { exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  const bothRow = results.getByRole("listitem").filter({
    has: page.getByRole("link", { name: both.title, exact: true }),
  });
  await expect(bothRow.getByText("Archived", { exact: true })).toBeVisible();
  await expect(bothRow.getByText("Deprecated", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Next", exact: true }).press("Enter");
  await expect(results.getByRole("link")).toHaveCount(3);
  const archivedRow = results.getByRole("listitem").filter({
    has: page.getByRole("link", { name: archived.title, exact: true }),
  });
  await expect(
    archivedRow.getByText("Archived", { exact: true })
  ).toBeVisible();
  const deprecatedRow = results.getByRole("listitem").filter({
    has: page.getByRole("link", { name: deprecated.title, exact: true }),
  });
  await expect(
    deprecatedRow.getByText("Deprecated", { exact: true })
  ).toBeVisible();
  const accessibility = await new AxeBuilder({ page }).analyze();
  expect(accessibility.violations).toEqual([]);
  await archivedRow.getByRole("link").press("Enter");
  // Results open in the Item modal; "Open as page" replaces it with the page.
  await page.getByRole("link", { name: "Open as page" }).click();
  await expect(page).toHaveURL(`/items/${archived.id}`);
  await expect(
    page.getByRole("heading", { name: archived.title, level: 1, exact: true })
  ).toBeFocused();
  await page.goBack();
  await expect(
    page.getByRole("heading", { name: "Search", level: 1, exact: true })
  ).toBeFocused();
  await openHistory();
  await expect(archivedFilter).toBeChecked();
  await expect(deprecatedFilter).toBeChecked();
  await archivedFilter.press("Space");
  await expect(archivedFilter).not.toBeChecked();
  await expect(results.getByRole("link")).toHaveCount(2);
  await expect(
    results.getByRole("link", { name: deprecated.title })
  ).toBeVisible();
  await expect(results.getByRole("link", { name: trashed.title })).toHaveCount(
    0
  );

  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("dialog", { name: "Include in search", includeHidden: true })
  ).toHaveCount(0);
  const validity = page.getByRole("button", { name: "Validity", exact: true });
  await validity.press("Enter");
  await page
    .getByRole("dialog", { name: "Validity", exact: true })
    .getByRole("checkbox", { name: /^Deprecated/u })
    .press("Space");
  await page.keyboard.press("Escape");
  await expect(results.getByRole("link")).toHaveCount(1);
  await expect(
    results.getByRole("link", { name: deprecated.title })
  ).toBeVisible();
  await openHistory();
  await deprecatedFilter.press("Space");
  await expect(deprecatedFilter).not.toBeChecked();
  await expect(
    page.getByRole("button", { name: "Remove Validity: Deprecated" })
  ).toHaveCount(0);
  await expect(
    results.getByRole("link", { name: current.title })
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(history).toBeFocused();
  await openHistory();
  await deprecatedFilter.press("Space");
  await expect(deprecatedFilter).toBeChecked();
  await expect(results.getByRole("link")).toHaveCount(2);
  await page.keyboard.press("Escape");

  await input.fill("");
  await input.press("Enter");
  await expect(page).toHaveURL(
    (url) => (url.searchParams.get("query") ?? "") === ""
  );
  await page.reload();
  await expect(
    page
      .getByRole("navigation", { name: "Library navigation" })
      .getByRole("button", { name: "New Item", exact: true })
  ).toBeEnabled({ timeout: 15_000 });
  await expect(
    results.getByRole("link", { name: deprecated.title })
  ).toBeVisible();
  const clear = page.getByRole("button", { name: "Clear filters" });
  await expect(clear).toBeEnabled();
  await clear.press("Enter");
  await openHistory();
  await expect(archivedFilter).not.toBeChecked();
  await expect(deprecatedFilter).not.toBeChecked();
  await expect(
    page.getByText("Search your Library", { exact: true })
  ).toBeVisible();
});

test("Search says which Item supersedes a result and keeps it in place", async ({
  page,
  context,
  baseURL,
}) => {
  test.skip(
    process.env.PRIVATE_ACCESS_TEST_DATABASE !== "1",
    "Requires the isolated owner fixture"
  );
  const owner = await ownerClient(context, baseURL);
  const suffix = crypto.randomUUID();
  const capture = async (title: string) =>
    await owner.items.capture({
      title,
      content: { kind: "text", text: "Retry decision" },
      collectionIds: [],
    });
  const superseded = await capture(`Three retries ${suffix}`);
  const plain = await capture(`Unrelated retries ${suffix}`);
  const long = await capture(`Beta ${"unbroken".repeat(30)}`);
  const first = await capture("Alpha five retries");
  const last = await capture("Gamma retries");
  await Promise.all(
    [long, first, last].map(async ({ id }) => {
      await owner.items.addRelationship({
        sourceItemId: id,
        targetItemId: superseded.id,
        type: "supersedes",
      });
    })
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/search?query=${suffix}`);
  const results = page.getByRole("list", { name: "Search results" });
  const rows = results.getByRole("listitem");
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toContainText(plain.title);
  await expect(rows.nth(0)).not.toContainText("Superseded by");
  await expect(
    rows
      .nth(1)
      .getByText("Superseded by Alpha five retries and 2 more", { exact: true })
  ).toBeVisible();
  await expect(
    results.getByRole("link", { name: superseded.title })
  ).toHaveAccessibleDescription("Superseded by Alpha five retries and 2 more");

  // The long title now comes first; it stays inside the narrow page.
  await owner.items.trash({ id: first.id });
  await page.reload();
  await expect(rows.nth(1)).toContainText(
    `Superseded by ${long.title} and 1 more`
  );
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <=
        document.documentElement.clientWidth
    )
  ).toBe(true);
  const accessibility = await new AxeBuilder({ page }).analyze();
  expect(accessibility.violations).toEqual([]);
});

test("Archived Item shortcuts copy its canonical link and search for its title", async ({
  page,
  context,
  baseURL,
}) => {
  test.skip(
    process.env.PRIVATE_ACCESS_TEST_DATABASE !== "1",
    "Requires the isolated owner fixture"
  );
  const owner = await ownerClient(context, baseURL);
  const title = `Archived shortcut ${crypto.randomUUID()}`;
  const collection = await owner.collections.create({
    name: `Shortcut origin ${crypto.randomUUID()}`,
    parentId: null,
  });
  const { id } = await owner.items.capture({
    title,
    content: { kind: "text", text: "Archived shortcut body" },
    collectionIds: [collection.id],
  });
  await owner.items.setValidity({ id, revision: 0, validity: "deprecated" });
  await owner.items.archive({ id });
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto(`/items/${id}?from=${collection.id}`);
  await expect(page).toHaveURL(
    (url) => url.searchParams.get("from") === collection.id
  );
  // Enabled once the page has hydrated.
  await expect(
    page.getByRole("button", { name: "More Item actions" })
  ).toBeEnabled();
  await openInspectorTab(page, "Details");
  await page.getByRole("button", { name: "Item link", exact: true }).click();
  await expect(
    page.getByText("Item link copied", { exact: true })
  ).toBeVisible();
  expect(
    await page.evaluate(async () => await navigator.clipboard.readText())
  ).toBe(`${baseURL}/items/${id}`);
  await page.getByRole("link", { name: "History search", exact: true }).click();
  await expect(
    page.getByRole("combobox", { name: "Search Library" })
  ).toHaveValue(title);
  await expect(page).toHaveURL(
    (url) => url.searchParams.get("includeArchived") === "true"
  );
  await expect(
    page
      .getByRole("list", { name: "Search results" })
      .getByRole("link", { name: title, exact: true })
  ).toBeVisible();
});
