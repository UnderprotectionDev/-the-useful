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

test("owner browses the same direct Items in Gallery and List and saves a Collection default", async ({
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
  const collection = await client.collections.create({
    name: `Browse ${crypto.randomUUID()}`,
    parentId: null,
  });
  const child = await client.collections.create({
    name: "Nested Collection",
    parentId: collection.id,
  });
  const capture = async (title: string, collectionId = collection.id) =>
    await client.items.capture({
      title,
      content: { kind: "text", text: title },
      collectionIds: [collectionId],
    });
  await Promise.all(
    Array.from(
      { length: 24 },
      async (_, index) => await capture(`Text Item ${index}`)
    )
  );
  const image = await sharp({
    create: { width: 1024, height: 512, channels: 3, background: "#ff3377" },
  })
    .png()
    .toBuffer();
  const visual = await client.items.capture({
    title: "Visual example",
    itemType: "Reference",
    content: {
      kind: "image",
      file: new File([image], "example.png", { type: "image/png" }),
    },
    collectionIds: [collection.id, child.id],
  });
  const edited = await client.items.update({
    id: visual.id,
    revision: 0,
    description: "Visual description",
  });
  await client.items.setValidity({
    id: visual.id,
    revision: edited.revision,
    validity: "deprecated",
  });
  const archived = await capture("Hidden archived");
  await client.items.archive({ id: archived.id });
  const trashed = await capture("Hidden trashed");
  await client.items.trash({ id: trashed.id });
  await capture("Child only", child.id);

  const url = `/collections/${collection.id}`;
  await page.goto(url);
  const items = page.getByRole("region", { name: "Items", exact: true });
  const list = items.getByRole("list", { name: "Collection Items" });
  const link = list.getByRole("link", { name: "Visual example" });
  await expect(
    page.getByRole("link", { name: "Nested Collection", exact: true })
  ).toBeVisible();
  await expect(link).toHaveAttribute("href", `/items/${visual.id}`);
  await expect(list.getByText("Deprecated", { exact: true })).toBeVisible();
  await expect(list.getByText("Reference", { exact: true })).toBeVisible();
  await expect(list.getByText("Visual description")).toBeVisible();
  await expect(list.getByRole("link")).toHaveCount(24);
  const hrefs = async () =>
    await list
      .getByRole("link")
      .evaluateAll((links) => links.map((entry) => entry.getAttribute("href")));
  const listIds = await hrefs();
  await expect(
    items.getByRole("button", { name: "Gallery", exact: true })
  ).toBeEnabled({ timeout: 15_000 });
  await items
    .getByRole("button", { name: "Gallery", exact: true })
    .press("Enter");
  await expect(
    items.getByRole("button", { name: "Gallery", exact: true })
  ).toHaveAttribute("aria-pressed", "true");
  expect(await hrefs()).toEqual(listIds);
  await expect(list.getByText("Deprecated", { exact: true })).toBeVisible();
  const thumbnail = list.getByRole("img", {
    name: "Preview of Visual example",
  });
  await expect(thumbnail).toBeVisible();
  await expect
    .poll(
      async () =>
        await thumbnail.evaluate((img) =>
          img instanceof HTMLImageElement ? img.naturalWidth : 0
        )
    )
    .toBe(480);
  await expect(list.getByRole("link", { name: "Hidden archived" })).toHaveCount(
    0
  );
  await expect(list.getByRole("link", { name: "Hidden trashed" })).toHaveCount(
    0
  );
  await expect(list.getByRole("link", { name: "Child only" })).toHaveCount(0);
  const accessibility = await new AxeBuilder({ page }).analyze();
  expect(accessibility.violations).toEqual([]);
  const listRpc = "**/api/rpc/collections/listItems";
  await page.route(listRpc, async (route) => {
    await route.abort("failed");
  });
  await items.getByRole("button", { name: "Next page" }).press("Enter");
  await expect(
    items.getByRole("alert").filter({ hasText: "Unable to load Items." })
  ).toBeVisible({ timeout: 15_000 });
  await expect(items.getByText("Page 2", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Nested Collection", exact: true })
  ).toBeVisible();
  await page.unroute(listRpc);
  await items
    .getByRole("button", { name: "Retry", exact: true })
    .press("Enter");
  await expect(list.getByRole("link")).toHaveCount(1);
  await expect(
    items.getByRole("button", { name: "Gallery", exact: true })
  ).toHaveAttribute("aria-pressed", "true");
  const secondPage = await hrefs();
  expect(listIds).not.toContain(secondPage[0]);
  await items.getByRole("button", { name: "List", exact: true }).press("Enter");
  expect(await hrefs()).toEqual(secondPage);
  await expect(
    items.getByRole("button", { name: "Gallery", exact: true })
  ).toBeEnabled({ timeout: 15_000 });
  await items
    .getByRole("button", { name: "Gallery", exact: true })
    .press("Enter");
  await items.getByRole("button", { name: "Set as default" }).press("Enter");
  await expect(items.getByText("Default view: Gallery")).toBeVisible();
  await expect(
    items.getByRole("button", { name: "Set as default" })
  ).toBeDisabled();
  // Revisiting the cached first page must not reinstate the old preference
  // while its refresh is waiting for the network.
  const release = Promise.withResolvers<undefined>();
  await page.route(listRpc, async (route) => {
    await release.promise;
    await route.continue();
  });
  try {
    await items.getByRole("button", { name: "Previous page" }).press("Enter");
    await expect(list.getByRole("link")).toHaveCount(24);
    await expect(items.getByText("Default view: Gallery")).toBeVisible({
      timeout: 2000,
    });
    await expect(
      items.getByRole("button", { name: "Set as default" })
    ).toBeDisabled();
  } finally {
    release.resolve(undefined);
    await page.unrouteAll({ behavior: "wait" });
  }
  await page.goto(`/collections/${child.id}`);
  await expect(
    items.getByRole("button", { name: "List", exact: true })
  ).toHaveAttribute("aria-pressed", "true");
  await page.goto(url);
  await expect(
    items.getByRole("button", { name: "Gallery", exact: true })
  ).toHaveAttribute("aria-pressed", "true");
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth
    )
  ).toBe(true);
  await link.press("Enter");
  await expect(
    page.getByRole("heading", { name: "Visual example" })
  ).toBeVisible();
});
