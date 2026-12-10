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
  const scopeLink = page.getByRole("link", { name: "Search this Collection" });
  await scopeLink.focus();
  await scopeLink.press("Enter");
  const input = page.getByRole("searchbox", { name: "Search Library" });
  let searchRequests = 0;
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === "/api/rpc/search/query") {
      searchRequests += 1;
    }
  });
  await input.fill("keyboard target");
  await input.press("Enter");
  const item = page.getByRole("link", { name: record.title, exact: true });
  await expect(item).toBeVisible();
  await expect(
    page.getByRole("link", { name: child.name, exact: true })
  ).toBeVisible();
  const preview = page
    .getByRole("listitem")
    .filter({ has: item })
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
  await page.getByLabel("Collection scope").selectOption("direct");
  await expect(item).toHaveCount(0);
  await page.getByLabel("Collection scope").selectOption("subtree");
  await expect(item).toBeVisible();
  await input.fill("nonexistentsearchterm");
  await input.press("Enter");
  await expect(page.getByText("No results", { exact: true })).toBeVisible();
  await input.fill("keyboard target");
  await input.press("Enter");
  await item.focus();
  await item.press("Enter");
  await expect(page).toHaveURL(`/items/${record.id}`);
  await page.goBack();
  const collectionResult = page.getByRole("link", {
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
  await expect(page.getByRole("alert")).toContainText("Unable to search");
  await expect(page.getByText("No results", { exact: true })).toHaveCount(0);
  await page.unroute(searchRpc);
  await page.getByRole("button", { name: "Retry", exact: true }).press("Enter");
  await expect(item).toBeVisible();

  // The same search is still cached when returning from a real UI mutation.
  // Invalidation must refresh it without waiting for the freshness window.
  await item.press("Enter");
  await expect(page).toHaveURL(`/items/${record.id}`);
  await page.getByRole("button", { name: "Archive", exact: true }).click();
  await page
    .getByRole("alertdialog", { name: "Archive Item" })
    .getByRole("button", { name: "Archive", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Unarchive", exact: true })
  ).toBeEnabled();
  await page.goBack();
  await expect(page.getByText("No results", { exact: true })).toBeVisible();
  await expect(item).toHaveCount(0);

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
  const results = page.getByRole("list", { name: "Matching Items" });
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
  const archivedFilter = page.getByRole("checkbox", {
    name: "Include archived",
  });
  const deprecatedFilter = page.getByRole("checkbox", {
    name: "Include deprecated",
  });
  const results = page.getByRole("list", { name: "Matching Items" });
  await expect(archivedFilter).not.toBeChecked();
  await expect(deprecatedFilter).not.toBeChecked();
  await expect(
    page.getByText("Search your Library", { exact: true })
  ).toBeVisible();
  const input = page.getByRole("searchbox", { name: "Search Library" });
  await input.fill("historypagingexample");
  await input.press("Enter");
  await expect(results.getByRole("link")).toHaveCount(1);
  await expect(
    results.getByRole("link", { name: current.title })
  ).toBeVisible();

  await archivedFilter.press("Space");
  await expect(archivedFilter).toBeChecked();
  await expect(results.getByRole("link")).toHaveCount(24);
  await page.getByRole("button", { name: "Next", exact: true }).press("Enter");
  await expect(page.getByText("Page 2", { exact: true })).toBeVisible();
  await expect(results.getByRole("link")).toHaveCount(1);

  await deprecatedFilter.press("Space");
  await expect(deprecatedFilter).toBeChecked();
  await expect(archivedFilter).toBeChecked();
  await expect(page.getByText("Page 1", { exact: true })).toBeVisible();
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
  await expect(page).toHaveURL(`/items/${archived.id}`);
  await page.goBack();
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

  const validity = page.getByRole("combobox", {
    name: "Validity",
    exact: true,
  });
  await validity.selectOption("deprecated");
  await expect(results.getByRole("link")).toHaveCount(1);
  await expect(
    results.getByRole("link", { name: deprecated.title })
  ).toBeVisible();
  await deprecatedFilter.press("Space");
  await expect(deprecatedFilter).not.toBeChecked();
  await expect(validity).toHaveValue("");
  await expect(
    results.getByRole("link", { name: current.title })
  ).toBeVisible();
  await deprecatedFilter.press("Space");
  await expect(results.getByRole("link")).toHaveCount(2);

  await input.fill("");
  await input.press("Enter");
  await expect(page).toHaveURL(
    (url) =>
      !(url.searchParams.get("query") ?? "").includes("historypagingexample")
  );
  await page.reload();
  await expect(
    results.getByRole("link", { name: deprecated.title })
  ).toBeVisible();
  const clear = page.getByRole("button", { name: "Clear filters" });
  await expect(clear).toBeEnabled();
  await clear.press("Enter");
  await expect(archivedFilter).not.toBeChecked();
  await expect(deprecatedFilter).not.toBeChecked();
  await expect(
    page.getByText("Search your Library", { exact: true })
  ).toBeVisible();
});
