import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { AxeBuilder } from "@axe-core/playwright";
import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import type { RouterClient } from "@orpc/server";
import { expect } from "@playwright/test";
import type { BrowserContext } from "@playwright/test";
import sharp from "sharp";

import type { rpcRouter } from "@/server/orpc/router.server";

import { test } from "./fixtures/browser";

const ownerSession = async (
  context: BrowserContext,
  baseURL: string | undefined
): Promise<RouterClient<typeof rpcRouter>> => {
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
  return createORPCClient(
    new RPCLink({ origin: baseURL, url: "/api/rpc", headers: { cookie } })
  );
};

test("owner browses the same direct Items in Gallery and List and saves a Collection default", async ({
  page,
  context,
  baseURL,
}) => {
  const client = await ownerSession(context, baseURL);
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
  await expect(link).toHaveAttribute(
    "href",
    `/items/${visual.id}?from=${collection.id}`
  );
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
  await items.getByRole("button", { name: /^Default view/u }).press("Enter");
  await page
    .getByRole("menuitemradio", { name: "Gallery", exact: true })
    .press("Enter");
  await page.keyboard.press("Escape");
  await expect(items.getByText("Default view: Gallery")).toBeVisible();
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

test("owner opens a Collection Item over the Collection, steps through Items and opens it as a page", async ({
  page,
  context,
  baseURL,
}) => {
  const client = await ownerSession(context, baseURL);
  const name = `Item modal ${crypto.randomUUID()}`;
  const collection = await client.collections.create({ name, parentId: null });
  await Promise.all(
    Array.from(
      { length: 25 },
      async (_, index) =>
        await client.items.capture({
          title: `Modal Item ${index}`,
          content: { kind: "text", text: `Modal Item ${index}` },
          collectionIds: [collection.id],
        })
    )
  );
  const url = `/collections/${collection.id}`;
  await page.goto(url);
  const list = page.getByRole("list", { name: "Collection Items" });
  const links = list.getByRole("link");
  await expect(links).toHaveCount(24);
  const titles = await links.allTextContents();
  const first = links.first();
  await expect(first).toHaveAttribute("href", /\?from=/u);

  // A plain click on the hydrated page opens the Item modal over the Collection.
  await expect(
    page
      .getByRole("region", { name: "Items", exact: true })
      .getByRole("button", { name: "Gallery", exact: true })
  ).toBeEnabled({ timeout: 15_000 });
  await first.click();
  const firstDialog = page.getByRole("dialog", { name: titles[0] });
  await expect(firstDialog).toBeVisible();
  await expect(page).toHaveURL(/[?&]item=/u);
  await expect(page).toHaveURL(new RegExp(`^[^?]*${url}\\?`, "u"));
  const pager = page.getByRole("navigation", {
    name: "Items in this Collection",
  });
  await expect(pager).toHaveText("1 of 25");
  await expect(firstDialog.getByText("In 1 Collection")).toBeVisible();
  await expect(firstDialog.getByText("Opened from")).toBeVisible();
  const accessibility = await new AxeBuilder({ page }).analyze();
  expect(accessibility.violations).toEqual([]);

  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("dialog", { name: titles[1] })).toBeVisible();
  await expect(pager).toHaveText("2 of 25");
  await pager.getByRole("button", { name: "Previous Item" }).click();
  await expect(firstDialog).toBeVisible();
  await expect(pager).toHaveText("1 of 25");
  await expect(
    pager.getByRole("button", { name: "Previous Item" })
  ).toBeDisabled();

  // Refresh keeps the modal; Escape closes it and returns focus to the card.
  await page.reload();
  await expect(firstDialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page).toHaveURL(url);

  await first.click();
  await expect(firstDialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(first).toBeFocused();

  // Next steps across the browse page edge onto the second page.
  await links.last().click();
  await expect(page.getByRole("dialog", { name: titles[23] })).toBeVisible();
  await expect(pager).toHaveText("24 of 25");
  await pager.getByRole("button", { name: "Next Item" }).click();
  await expect(pager).toHaveText("25 of 25");
  await expect(page).toHaveURL(/[?&]page=1/u);
  await expect(pager.getByRole("button", { name: "Next Item" })).toBeDisabled();
  const lastTitle = await page
    .getByRole("dialog")
    .getByRole("heading")
    .first()
    .textContent();

  await page
    .getByRole("dialog")
    .getByRole("link", { name: "Open as page" })
    .click();
  await expect(page).toHaveURL(
    new RegExp(`/items/[^?]+\\?from=${collection.id}&fromPage=1$`, "u")
  );
  await expect(
    page.getByRole("heading", { level: 1, name: lastTitle ?? "" })
  ).toBeVisible();
  const pagePager = page.getByRole("navigation", {
    name: "Items in this Collection",
  });
  // The header stepper counts; the neighbours below the record name the
  // Collection and the adjacent Items.
  const neighbours = page.getByRole("navigation", {
    name: "Neighbouring Items",
  });
  await expect(pagePager).toHaveText("25 of 25");
  await expect(neighbours).toContainText(`25 of 25 in ${name}`);
  await expect(
    neighbours.getByRole("link", { name: `Previous Item: ${titles[23]}` })
  ).toBeVisible();
  await pagePager.getByRole("link", { name: "Previous Item" }).click();
  await expect(pagePager).toHaveText("24 of 25");
  await expect(neighbours).toContainText(`24 of 25 in ${name}`);
  await expect(
    page.getByRole("heading", { level: 1, name: titles[23] })
  ).toBeVisible();
});
