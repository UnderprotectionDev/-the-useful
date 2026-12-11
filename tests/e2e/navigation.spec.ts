import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { AxeBuilder } from "@axe-core/playwright";
import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import type { RouterClient } from "@orpc/server";
import { expect } from "@playwright/test";
import type { BrowserContext, Locator, Page } from "@playwright/test";

import type { rpcRouter } from "@/server/orpc/router.server";

import { test } from "./fixtures/browser";

const ownerClient = async (
  context: BrowserContext,
  baseURL: string | undefined
) => {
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
  return createORPCClient<RouterClient<typeof rpcRouter>>(
    new RPCLink({ origin: baseURL, url: "/api/rpc", headers: { cookie } })
  );
};

// locator.press focuses programmatically; this proves Tab reaches the target.
const openByTab = async (page: Page, target: Locator) => {
  await expect(target).toBeVisible();
  await expect(async () => {
    await page.keyboard.press("Tab");
    await expect(target).toBeFocused({ timeout: 50 });
  }).toPass({ intervals: [0], timeout: 15_000 });
  await page.keyboard.press("Enter");
};

test("owner opens All Items from the Library and finds each Active Item once with its Collection context", async ({
  page,
  context,
  baseURL,
}) => {
  test.skip(
    process.env.PRIVATE_ACCESS_TEST_DATABASE !== "1",
    "Requires the isolated owner fixture"
  );
  const client = await ownerClient(context, baseURL);
  const suffix = crypto.randomUUID();
  const space = await client.collections.create({
    name: `Navigation ${suffix}`,
    parentId: null,
  });
  const child = await client.collections.create({
    name: "Examples",
    parentId: space.id,
  });
  const capture = async (title: string, collectionIds: string[] = []) =>
    await client.items.capture({
      title: `${title} ${suffix}`,
      content: { kind: "text", text: title },
      collectionIds,
      itemType: "Note",
    });
  const archived = await capture("Archived");
  await client.items.archive({ id: archived.id });
  const trashed = await capture("Trashed");
  await client.items.trash({ id: trashed.id });
  const inbox = await capture("Unfiled");
  const shared = await capture("Shared", [space.id, child.id]);
  const updated = await client.items.update({
    id: shared.id,
    revision: 0,
    description: "A useful navigation example",
  });
  await client.items.setValidity({
    id: shared.id,
    revision: updated.revision,
    validity: "deprecated",
  });

  await page.goto("/");
  await expect(
    page.getByRole("button", { name: "New Item", exact: true })
  ).toBeEnabled({ timeout: 15_000 });
  const navigation = page.getByRole("navigation", {
    name: "Library navigation",
  });
  await openByTab(
    page,
    navigation.getByRole("link", { name: "All Items", exact: true })
  );
  await expect(
    page.getByRole("heading", { name: "All Items", exact: true })
  ).toBeVisible();
  await expect(page).toHaveURL(/\/all-items(?:\?.*)?$/u);
  const list = page.getByRole("list", { name: "All Items" });
  const sharedLink = list.getByRole("link", {
    name: shared.title,
    exact: true,
  });
  await expect(sharedLink).toHaveCount(1);
  await expect(sharedLink).toHaveAttribute("href", `/items/${shared.id}`);
  const row = list.getByRole("listitem").filter({
    has: page.getByRole("link", { name: shared.title, exact: true }),
  });
  await expect(
    row.getByText(`${space.name} / Examples · ${space.name}`, { exact: true })
  ).toBeVisible();
  await expect(row.getByText("A useful navigation example")).toBeVisible();
  await expect(row.getByText("Note", { exact: true })).toBeVisible();
  await expect(row.getByText("Deprecated", { exact: true })).toBeVisible();
  await expect(
    list
      .getByRole("listitem")
      .filter({
        has: page.getByRole("link", { name: inbox.title, exact: true }),
      })
      .getByText("Inbox", { exact: true })
  ).toBeVisible();
  await expect(
    list.getByRole("link", { name: archived.title, exact: true })
  ).toHaveCount(0);
  await expect(
    list.getByRole("link", { name: trashed.title, exact: true })
  ).toHaveCount(0);
  const accessibility = await new AxeBuilder({ page }).analyze();
  expect(accessibility.violations).toEqual([]);
  await sharedLink.press("Enter");
  await expect(page).toHaveURL(`/items/${shared.id}`);
  await expect(
    page.getByRole("heading", { name: shared.title, exact: true })
  ).toBeFocused();
  await page
    .getByRole("button", { name: "Archive", exact: true })
    .press("Enter");
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Archive", exact: true })
    .press("Enter");
  await expect(
    page.getByText("Archived", { exact: true }).first()
  ).toBeVisible();
  // Hold the replacement query after Archive so a transient stale row is
  // observable, rather than only asserting its eventual disappearance.
  const allItemsRpc = "**/api/rpc/items/allItems";
  const refresh = Promise.withResolvers<undefined>();
  const requested = page.waitForRequest(allItemsRpc);
  await page.route(allItemsRpc, async (request) => {
    await refresh.promise;
    await request.continue();
  });
  try {
    await navigation
      .getByRole("link", { name: "All Items", exact: true })
      .press("Enter");
    await requested;
    await expect(
      page.getByRole("heading", { name: "All Items", exact: true })
    ).toBeFocused();
    await expect(sharedLink).toHaveCount(0, { timeout: 1000 });
    await expect(
      page.getByText("Loading Items…", { exact: true })
    ).toBeVisible();
  } finally {
    refresh.resolve(undefined);
    await page.unrouteAll({ behavior: "wait" });
  }
  await expect(sharedLink).toHaveCount(0);
  await expect(
    list.getByRole("link", { name: inbox.title, exact: true })
  ).toBeVisible();
});

test("owner navigates Spaces, Collections, search and detail with meaningful keyboard focus", async ({
  page,
  context,
  baseURL,
}) => {
  test.skip(
    process.env.PRIVATE_ACCESS_TEST_DATABASE !== "1",
    "Requires the isolated owner fixture"
  );
  const client = await ownerClient(context, baseURL);
  const suffix = crypto.randomUUID();
  const space = await client.collections.create({
    name: `Keyboard Space ${suffix}`,
    parentId: null,
  });
  const child = await client.collections.create({
    name: "Keyboard Collection",
    parentId: space.id,
  });
  const other = await client.collections.create({
    name: `Other Space ${suffix}`,
    parentId: null,
  });
  await client.collections.create({
    name: child.name,
    parentId: other.id,
  });
  const record = await client.items.capture({
    title: `Keyboard navigation ${suffix}`,
    content: { kind: "text", text: "Discoverable through navigation" },
    collectionIds: [child.id],
  });
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: "New Item", exact: true })
  ).toBeEnabled({ timeout: 15_000 });
  const navigation = page.getByRole("navigation", {
    name: "Library navigation",
  });
  await openByTab(
    page,
    page.getByRole("link", { name: space.name, exact: true })
  );
  await expect(page).toHaveURL(`/collections/${space.id}`);
  await expect(
    page.getByRole("heading", { name: space.name, exact: true })
  ).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("button", { name: "New Collection" })
  ).toBeFocused();

  const childLink = page
    .getByRole("region", { name: "Collections", exact: true })
    .getByRole("link", { name: child.name, exact: true });
  await openByTab(page, childLink);
  await expect(page).toHaveURL(`/collections/${child.id}`);
  await expect(
    page.getByRole("heading", { name: child.name, exact: true })
  ).toBeFocused();

  await openByTab(
    page,
    page
      .getByRole("navigation", { name: "breadcrumb" })
      .getByRole("link", { name: space.name, exact: true })
  );
  await expect(page).toHaveURL(`/collections/${space.id}`);
  await expect(
    page.getByRole("heading", { name: space.name, exact: true })
  ).toBeFocused();
  await openByTab(page, childLink);
  await expect(page).toHaveURL(`/collections/${child.id}`);
  await expect(
    page.getByRole("heading", { name: child.name, exact: true })
  ).toBeFocused();

  const scopedSearch = page.getByRole("button", {
    name: "Search this Collection",
  });
  const search = page.getByRole("dialog", { name: "Search", exact: true });
  const input = search.getByRole("searchbox", { name: "Search Library" });
  await openByTab(page, scopedSearch);
  await expect(input).toBeFocused();
  await expect(
    search.getByRole("combobox", { name: "Collection", exact: true })
  ).toHaveValue(child.id);
  await page.keyboard.press("Escape");
  await expect(search).toHaveCount(0);
  await expect(scopedSearch).toBeFocused();

  const globalSearch = navigation.getByRole("button", {
    name: "Search",
    exact: true,
  });
  await openByTab(page, globalSearch);
  await expect(input).toBeFocused();
  await expect(
    search.getByRole("combobox", { name: "Collection", exact: true })
  ).toHaveValue("");
  await input.fill(record.title);
  await input.press("Enter");
  await search
    .getByRole("link", { name: record.title, exact: true })
    .press("Enter");
  await expect(page).toHaveURL(`/items/${record.id}`);
  await expect(search).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: record.title, exact: true })
  ).toBeFocused();

  await openByTab(
    page,
    navigation.getByRole("link", { name: "Inbox", exact: true })
  );
  await expect(page).toHaveURL("/inbox");
  await expect(
    page.getByRole("heading", { name: "Inbox", exact: true })
  ).toBeFocused();
  await openByTab(
    page,
    navigation.getByRole("link", { name: "Trash", exact: true })
  );
  await expect(page).toHaveURL("/trash");
  await expect(
    page.getByRole("heading", { name: "Trash", exact: true })
  ).toBeFocused();
  await navigation
    .getByRole("link", { name: "Library", exact: true })
    .press("Enter");
  await expect(page).toHaveURL("/");
  await expect(
    page.getByRole("heading", { name: "Library", exact: true })
  ).toBeFocused();
});

test("owner keeps keyboard focus across All Items pages", async ({
  page,
  context,
  baseURL,
}) => {
  test.skip(
    process.env.PRIVATE_ACCESS_TEST_DATABASE !== "1",
    "Requires the isolated owner fixture"
  );
  const client = await ownerClient(context, baseURL);
  const firstPage = await client.items.allItems({ page: 0 });
  if (!firstPage.hasNext) {
    await Promise.all(
      Array.from(
        { length: 25 - firstPage.items.length },
        async (_, index) =>
          await client.items.capture({
            title: `Pagination Item ${index} ${crypto.randomUUID()}`,
            content: { kind: "text", text: "Keyboard pagination" },
            collectionIds: [],
          })
      )
    );
  }
  await page.goto("/all-items");
  await expect(
    page.getByRole("button", { name: "New Item", exact: true })
  ).toBeEnabled({ timeout: 15_000 });
  const heading = page.getByRole("heading", {
    name: "All Items",
    exact: true,
  });
  const pagination = page.getByRole("navigation", {
    name: "All Items pagination",
  });
  await pagination.getByRole("link", { name: "Next page" }).press("Enter");
  await expect(page).toHaveURL(/\/all-items\?page=1$/u);
  await expect(pagination.getByText("Page 2", { exact: true })).toBeVisible();
  await expect(heading).toBeFocused();
  await expect(
    page.getByRole("list", { name: "All Items" }).getByRole("listitem").first()
  ).toBeVisible();
  await pagination.getByRole("link", { name: "Previous page" }).press("Enter");
  await expect(page).toHaveURL(/\/all-items\?page=0$/u);
  await expect(
    pagination.getByRole("button", { name: "Previous page" })
  ).toBeDisabled();
  await expect(heading).toBeFocused();
});

test("owner opens quick capture by keyboard and sees the destination of the current route", async ({
  page,
  context,
  baseURL,
}) => {
  test.skip(
    process.env.PRIVATE_ACCESS_TEST_DATABASE !== "1",
    "Requires the isolated owner fixture"
  );
  const client = await ownerClient(context, baseURL);
  const space = await client.collections.create({
    name: `Capture destination ${crypto.randomUUID()}`,
    parentId: null,
  });
  const child = await client.collections.create({
    name: "Nested capture destination",
    parentId: space.id,
  });
  const path = `${space.name} / ${child.name}`;
  await page.goto("/");
  const newItem = page.getByRole("button", { name: "New Item", exact: true });
  const dialog = page.getByRole("dialog", { name: "New Item", exact: true });
  await expect(newItem).toBeEnabled({ timeout: 15_000 });
  const openCapture = async (target: string) => {
    await page.getByRole("link", { name: "Trash", exact: true }).focus();
    await page.keyboard.press("Tab");
    await expect(newItem).toBeFocused();
    await expect(newItem).toHaveAccessibleDescription(`Saves to ${target}`);
    await expect(page.getByRole("tooltip")).toHaveText(`Saves to ${target}`);
    await page.keyboard.press("Enter");
    await expect(dialog).toBeVisible();
    await expect(
      dialog.getByRole("checkbox", { name: target, exact: true })
    ).toBeChecked();
    await expect(dialog.getByLabel("Title", { exact: true })).toBeEnabled({
      timeout: 15_000,
    });
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(newItem).toBeFocused();
  };
  await openCapture("Inbox");
  await page
    .getByRole("link", { name: space.name, exact: true })
    .press("Enter");
  await expect(
    page.getByRole("heading", { name: space.name, exact: true })
  ).toBeFocused();
  await openCapture(space.name);
  await page
    .getByRole("region", { name: "Collections", exact: true })
    .getByRole("link", { name: child.name, exact: true })
    .press("Enter");
  await expect(page).toHaveURL(`/collections/${child.id}`);
  await expect(
    page.getByRole("heading", { name: child.name, exact: true })
  ).toBeFocused();
  await openCapture(path);
  await page
    .getByRole("link", { name: "All Items", exact: true })
    .press("Enter");
  await expect(
    page.getByRole("heading", { name: "All Items", exact: true })
  ).toBeFocused();
  await openCapture("Inbox");
});
