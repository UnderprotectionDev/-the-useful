import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { AxeBuilder } from "@axe-core/playwright";
import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import type { RouterClient } from "@orpc/server";
import { expect } from "@playwright/test";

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
  const record = await client.items.capture({
    title: "Keyboard target Item",
    content: { kind: "text", text: "Useful keyboard example" },
    collectionIds: [child.id],
  });
  await page.goto(`/collections/${parent.id}`);
  const scopeLink = page.getByRole("link", { name: "Search this Collection" });
  await scopeLink.focus();
  await scopeLink.press("Enter");
  const input = page.getByRole("searchbox", { name: "Search Library" });
  await input.fill("keyboard target");
  await input.press("Enter");
  const item = page.getByRole("link", { name: record.title, exact: true });
  await expect(item).toBeVisible();
  await expect(
    page.getByRole("link", { name: child.name, exact: true })
  ).toBeVisible();
  const accessibility = await new AxeBuilder({ page }).analyze();
  expect(accessibility.violations).toEqual([]);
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
