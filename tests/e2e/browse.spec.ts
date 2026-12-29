import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { AxeBuilder } from "@axe-core/playwright";
import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import type { RouterClient } from "@orpc/server";
import { expect } from "@playwright/test";
import type { BrowserContext, Locator, Page } from "@playwright/test";
import sharp from "sharp";

import type { WorkbenchPosition } from "@/features/items/schemas";
import type { rpcRouter } from "@/server/orpc/router.server";

import { connectAgent } from "./fixtures/agent-client";
import { test } from "./fixtures/browser";
import {
  editItem,
  inspector,
  openInspectorTab,
  openMemberships,
  openRelationships,
  startArchive,
} from "./fixtures/item-page";
import { loadEveryRow, revealRow } from "./fixtures/workbench-list";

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
  await expect(list.getByText(/^Reference/u)).toBeVisible();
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

const libraryFixture = (client: RouterClient<typeof rpcRouter>) => {
  const suffix = crypto.randomUUID().slice(0, 8);
  return {
    client,
    suffix,
    collection: async (name: string) =>
      await client.collections.create({
        name: `${name} ${suffix}`,
        parentId: null,
      }),
    item: async (
      name: string,
      collectionIds: string[] = [],
      itemType: "Principle" | "Note" = "Note"
    ) => {
      const title = `${name} ${suffix}`;
      const { id } = await client.items.capture({
        title,
        content: { kind: "text", text: `Body of ${title}` },
        collectionIds,
        itemType,
      });
      return { id, title };
    },
  };
};

const waitForHydration = async (page: Page) => {
  // New Item is enabled once hydration ends.
  await expect(
    page
      .getByRole("navigation", { name: "Library navigation" })
      .getByRole("button", { name: "New Item", exact: true })
  ).toBeEnabled();
};

// Moves through the app's own router, so cached reads stay in place.
const visit = async (page: Page, href: string) => {
  await waitForHydration(page);
  await page.evaluate(async (to) => {
    await window.__TSR_ROUTER__?.navigate({ href: to });
  }, href);
};

const pinnedLink = (page: Page, id: string) =>
  page
    .getByRole("navigation", { name: "Pinned" })
    .locator(`a[href="/items/${id}"]`);

test("a Collection total says how many of its Items are archived", async ({
  page,
  context,
  baseURL,
}) => {
  const { client, collection, item } = libraryFixture(
    await ownerSession(context, baseURL)
  );
  const parent = await collection("Counted");
  await item("Listed", [parent.id]);
  const archived = await item("Put away", [parent.id]);
  await page.goto(`/collections/${parent.id}`);
  const total = page
    .getByRole("paragraph")
    .filter({ hasText: /^Total Items: /u });
  await expect(total).toHaveText("Total Items: 2");
  await client.items.archive({ id: archived.id });
  await page.reload();
  await expect(total).toHaveText("Total Items: 2, including 1 archived");
  await expect(
    page.getByRole("heading", { name: "Items", exact: false, level: 2 })
  ).toContainText("1");
  const child = await client.collections.create({
    name: "Nested count",
    parentId: parent.id,
  });
  await item("Deeper", [child.id]);
  await page.reload();
  await expect(total).toHaveText(
    "Total Items: 3 with child Collections, including 1 archived"
  );
});

test("an edited title reaches the Collection guidance that links the Item", async ({
  page,
  context,
  baseURL,
}) => {
  const { client, collection, item } = libraryFixture(
    await ownerSession(context, baseURL)
  );
  const { id } = await collection("Guided");
  const linked = await item("Before", [id]);
  const { revision } = await client.collections.getGuidance({ id });
  await client.collections.updateGuidance({
    id,
    revision,
    purpose: "Purpose",
    description: "",
    notes: "Notes",
    noteItemIds: [linked.id],
  });
  const card = page
    .getByRole("dialog", { name: "Collection guidance" })
    .locator(`a[href="/items/${linked.id}"]`);
  const openGuidance = async () => {
    await page.getByRole("button", { name: "Collection actions" }).click();
    await page.getByRole("menuitem", { name: "Collection guidance" }).click();
  };
  await page.goto(`/collections/${id}`);
  await openGuidance();
  await expect(card).toContainText(linked.title);
  await page.keyboard.press("Escape");
  await visit(page, `/items/${linked.id}`);
  await editItem(page);
  await page.getByLabel("Title", { exact: true }).fill("Renamed reference");
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await visit(page, `/collections/${id}`);
  await openGuidance();
  await expect(card).toContainText("Renamed reference");
});

test("a renamed, then deleted Collection updates pins, open Items and Trash", async ({
  page,
  context,
  baseURL,
}) => {
  const { client, suffix, collection, item } = libraryFixture(
    await ownerSession(context, baseURL)
  );
  const { id } = await collection("Before");
  const member = await item("Member", [id]);
  // A pinned Item has no tab of its own.
  const opened = await item("Opened", [id]);
  const removed = await item("Removed", [id]);
  await client.items.setPinned({ id: member.id, pinned: true });
  await client.items.trash({ id: removed.id });
  const trashRow = page
    .getByRole("listitem")
    .filter({ hasText: removed.title });
  const openPage = page
    .getByRole("button", { name: `Close ${opened.title} page` })
    .locator("..");
  await page.goto(`/items/${opened.id}`);
  await expect(openPage).toContainText(`Before ${suffix}`);
  await visit(page, "/trash");
  await expect(trashRow).toContainText(`Before ${suffix}`);
  await visit(page, `/collections/${id}`);
  await page.getByRole("button", { name: "Collection actions" }).click();
  await page.getByRole("menuitem", { name: "Rename", exact: true }).click();
  const rename = page.getByRole("dialog", { name: "Rename Collection" });
  await rename.getByLabel("Collection name").fill(`After ${suffix}`);
  await rename.getByRole("button", { name: "Save name" }).click();
  await expect(rename).toHaveCount(0);
  await expect(pinnedLink(page, member.id)).toHaveAttribute(
    "title",
    new RegExp(`After ${suffix}`, "u")
  );
  await visit(page, `/items/${opened.id}`);
  await expect(openPage).toContainText(`After ${suffix}`);
  await visit(page, "/trash");
  await expect(trashRow).toContainText(`After ${suffix}`);

  await visit(page, `/collections/${id}`);
  await page.getByRole("button", { name: "Collection actions" }).click();
  await page.getByRole("menuitem", { name: /^Delete/u }).click();
  await page
    .getByRole("alertdialog", { name: "Delete Collection?" })
    .getByRole("button", { name: "Delete Collection" })
    .click();
  await expect(page).toHaveURL("/");
  await visit(page, "/trash");
  await expect(trashRow).toBeVisible();
  await expect(trashRow).not.toContainText(`After ${suffix}`);
});

test("Membership and Relationship changes reach related Items and Collection cards", async ({
  page,
  context,
  baseURL,
}) => {
  const { client, suffix, collection, item } = libraryFixture(
    await ownerSession(context, baseURL)
  );
  const { id } = await collection("Place");
  const principle = await item("Principle", [id], "Principle");
  const source = await item("Source");
  const related = page
    .getByRole("region", { name: "Related Items" })
    .getByRole("listitem");
  const card = page
    .getByRole("list", { name: "Collection Items" })
    .getByRole("listitem");
  await page.goto(`/collections/${id}`);
  await expect(card).toContainText(principle.title);
  await expect(card).not.toContainText("1 Item");
  await visit(page, `/items/${source.id}`);
  const relationships = await openRelationships(page);
  await relationships
    .getByRole("button", { name: "Add Relationship", exact: true })
    .press("Enter");
  const dialog = page.getByRole("dialog", { name: "Add Relationship" });
  await dialog
    .getByRole("searchbox", { name: "Search Items" })
    .fill(principle.title);
  await page.getByRole("option", { name: principle.title }).click();
  await dialog
    .getByRole("button", { name: "Add Relationship", exact: true })
    .click();
  await expect(dialog).toHaveCount(0);
  await expect(related).toContainText(`Place ${suffix}`);
  await visit(page, `/collections/${id}`);
  await expect(card).toContainText("1 related");

  await visit(page, `/items/${principle.id}`);
  await openMemberships(page);
  await page.getByRole("button", { name: /^Remove from Collection/u }).click();
  await expect(page.getByText(`Removed from Place ${suffix}`)).toBeVisible();
  await visit(page, `/items/${source.id}`);
  await expect(related).toContainText(principle.title);
  await expect(related).not.toContainText(`Place ${suffix}`);
  const { memberships } = await client.items.detail({ id: principle.id });
  expect(memberships).toEqual([]);
});

test("Select all and an Item's own menu keep the selection to Items in the Collection", async ({
  page,
  context,
  baseURL,
}) => {
  const { client, collection, item } = libraryFixture(
    await ownerSession(context, baseURL)
  );
  const { id } = await collection("Selection");
  const first = await item("First", [id]);
  const second = await item("Second", [id]);
  const third = await item("Third", [id]);
  const archived = await item("Archived", [id]);
  await client.items.setPinned({ id: first.id, pinned: true });
  const bar = page.getByRole("toolbar", { name: "Selected Items" });
  const select = async ({ title }: { title: string }) => {
    await page.getByRole("checkbox", { name: `Select ${title}` }).click();
  };
  await page.goto(`/collections/${id}`);
  await select(first);
  await bar.getByRole("button", { name: /^Select all 4/u }).click();
  await expect(bar.getByRole("status")).toHaveText("4 selected");
  await page.keyboard.press("Escape");
  // Another session's write is not announced to this one.
  await client.items.archive({ id: archived.id });
  await select(first);
  await bar.getByRole("button", { name: /^Select all/u }).click();
  await expect(bar.getByRole("status")).toHaveText("3 selected");

  await page
    .getByRole("button", { name: `Actions for ${first.title}` })
    .click();
  await page.getByRole("menuitem", { name: "Move to Trash" }).click();
  await expect(page.getByText("Moved 1 Item to Trash")).toBeVisible();
  await expect(pinnedLink(page, first.id)).toHaveCount(0);
  await expect(bar.getByRole("status")).toHaveText("2 selected");
  await bar.getByRole("button", { name: "Move to Trash" }).click();
  await expect(page.getByText("Moved 2 Items to Trash")).toBeVisible();
  const { items: trashedItems } = await client.items.trashed({});
  const trashed = trashedItems.map((entry) => entry.id);
  expect(trashed).toEqual(
    expect.arrayContaining([first.id, second.id, third.id])
  );
  expect(trashed).not.toContain(archived.id);
});

test("an Inbox link opens the Item it names, also after it was filed", async ({
  page,
  context,
  baseURL,
}) => {
  const { suffix, collection, item } = libraryFixture(
    await ownerSession(context, baseURL)
  );
  const { id } = await collection("Filed");
  const filed = await item("Filed Item", [id]);
  const waiting = await item("Waiting Item");
  await page.goto(`/inbox?item=${filed.id}&open=true`);
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByRole("heading", { name: filed.title })
  ).toBeVisible();
  await expect(dialog).toContainText(`Filed ${suffix}`);
  await expect(dialog).not.toContainText("No Collections");
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(dialog).toHaveCount(0);
  await page.goto(`/inbox?item=${waiting.id}&open=true`);
  await expect(
    dialog.getByRole("heading", { name: waiting.title })
  ).toBeVisible();
  await expect(dialog).toContainText("No Collections");
});

test("Edit Item in the Inbox opens the page ready to edit, and Back returns to that Item", async ({
  page,
  context,
  baseURL,
}) => {
  const { suffix, item } = libraryFixture(await ownerSession(context, baseURL));
  await item("Edited before");
  const entry = await item("Edited from Inbox");
  await page.goto("/inbox");
  await waitForHydration(page);
  await page.getByRole("button", { name: "Oldest first" }).click();
  await page.getByRole("menuitemradio", { name: "Newest first" }).click();
  const pane = page.getByRole("article", { name: entry.title });
  await expect(pane).toBeVisible();
  await page.keyboard.press("Escape");

  // Chosen by default, so the address does not name it yet.
  await expect(page).toHaveURL(/\/inbox$/u);
  await pane.getByRole("button", { name: "Edit Item" }).click();
  const title = page.getByRole("textbox", { name: "Title" });
  await expect(title).toBeFocused();
  await expect(page).toHaveURL(new RegExp(`/items/${entry.id}`, "u"));
  const renamed = `Renamed from Inbox ${suffix}`;
  await title.fill(renamed);
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(page.getByRole("heading", { name: renamed })).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/items/${entry.id}$`, "u"));
  await page.reload();
  await expect(page.getByRole("radio", { name: "Preview" })).toBeChecked();
  await expect(title).toHaveCount(0);

  await page.goBack();
  await expect(page.getByRole("article", { name: renamed })).toBeVisible();

  await page.goto(`/items/${entry.id}?edit=true`);
  await expect(title).toBeFocused();
  await expect(page).toHaveURL(new RegExp(`/items/${entry.id}$`, "u"));
});

test("on a narrow screen a tapped Inbox Item takes the list's place", async ({
  page,
  context,
  baseURL,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const library = libraryFixture(await ownerSession(context, baseURL));
  const { suffix, item, collection } = library;
  await collection("Narrow target");
  const names = ["First", "Second"].map((name) => `${name} narrow`);
  for (const name of names) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- Saved in list order.
    await item(name);
  }
  await page.goto("/inbox");
  const list = page.getByRole("listbox", { name: "Inbox Items" });
  const options = list.getByRole("option");
  await expect(options.first()).toBeVisible();
  await waitForHydration(page);
  await page.getByRole("button", { name: "Oldest first" }).click();
  await page.getByRole("menuitemradio", { name: "Newest first" }).click();
  await page.keyboard.press("Escape");
  await expect(options.first()).toContainText(`Second narrow ${suffix}`);

  // The first row is already the selected one.
  await options.first().click();
  const pane = page.getByRole("article", { name: `Second narrow ${suffix}` });
  await expect(pane).toBeInViewport();
  await expect(list).toBeHidden();
  await pane.getByRole("button", { name: "Tags", exact: true }).click();
  await page.getByLabel("Add Tags").fill("narrow-tag");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(pane.getByText("narrow-tag", { exact: true })).toBeVisible();
  await pane.getByRole("button", { name: "Back to Inbox" }).click();
  await expect(options.first()).toBeFocused();
  await expect(pane).toBeHidden();

  // Moving by keyboard selects; Enter opens.
  await page.keyboard.press("ArrowDown");
  await expect(options.nth(1)).toHaveAttribute("aria-selected", "true");
  await expect(list).toBeVisible();
  await page.keyboard.press("Enter");
  const second = page.getByRole("article", { name: `First narrow ${suffix}` });
  await expect(second).toBeInViewport();
  await second.getByRole("button", { name: "Add to Collection" }).click();
  await page.getByPlaceholder("Find a Collection").fill("Narrow target");
  await page
    .getByRole("option", { name: `Narrow target ${suffix}` })
    .first()
    .click();
  await page
    .getByRole("button", { name: `Add to Narrow target ${suffix}` })
    .click();
  // The filed Item left the Inbox, so the list returns with its receipt.
  await expect(
    page.getByRole("status").filter({ hasText: "added to Narrow target" })
  ).toBeVisible();
  await expect(list).toBeVisible();
});

test("a phone shows every action for selected Items", async ({
  page,
  context,
  baseURL,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { suffix, item, collection } = libraryFixture(
    await ownerSession(context, baseURL)
  );
  const place = await collection("Phone selection");
  await item("Phone filed", [place.id]);
  await item("Phone unfiled");
  const actionsFit = async (names: (string | RegExp)[]) => {
    for (const name of names) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- One assertion each.
      await expect(
        page.getByRole("button", { name, exact: true }).first()
      ).toBeInViewport({ ratio: 1 });
    }
  };

  await page.goto("/inbox");
  await waitForHydration(page);
  await page.getByRole("button", { name: "Select", exact: true }).click();
  await page
    .getByRole("listbox", { name: "Inbox Items" })
    .getByRole("option")
    .first()
    .click();
  await actionsFit([/^Add 1/u, "Move 1 to Trash", "Cancel"]);

  await page.goto(`/collections/${place.id}`);
  await waitForHydration(page);
  await page
    .getByRole("checkbox", { name: `Select Phone filed ${suffix}` })
    .click();
  await actionsFit([
    "Move to…",
    "Add to Collection",
    "Tag",
    "Move to Trash",
    "Clear selection",
  ]);
});

test("each page names its tab, and a dead link stays in the Library", async ({
  page,
  context,
  baseURL,
}) => {
  const { suffix, item, collection } = libraryFixture(
    await ownerSession(context, baseURL)
  );
  const place = await collection("Titled place");
  const { id } = await item("Titled Item", [place.id]);
  await page.goto(`/items/${id}`);
  await expect(page).toHaveTitle(`Titled Item ${suffix} · The Useful Parts`);
  await page.goto(`/collections/${place.id}`);
  await expect(page).toHaveTitle(`Titled place ${suffix} · The Useful Parts`);
  await page.goto("/inbox");
  await expect(page).toHaveTitle("Inbox · The Useful Parts");

  await page.goto(`/items/${crypto.randomUUID()}`);
  await expect(
    page.getByRole("heading", { name: "Item not found" })
  ).toBeVisible();
  const library = page.getByRole("navigation", { name: "Library navigation" });
  await expect(library).toBeVisible();
  await expect(
    page
      .getByRole("navigation", { name: "Open pages" })
      .getByRole("link", { name: /^Item\b/u })
  ).toHaveCount(0);
  await page.goto(`/collections/${crypto.randomUUID()}`);
  await expect(
    page.getByRole("heading", { name: "Collection not found" })
  ).toBeVisible();
  await page.goto("/no/such/page");
  await page.getByRole("link", { name: "All Items" }).click();
  await expect(library).toBeVisible();
});

test("a list says when an Item was moved to Trash somewhere else", async ({
  page,
  context,
  baseURL,
}) => {
  const { client, suffix, item, collection } = libraryFixture(
    await ownerSession(context, baseURL)
  );
  const place = await collection("Shared elsewhere");
  const { id, title } = await item("Trashed elsewhere", [place.id]);
  await page.goto(`/collections/${place.id}`);
  await waitForHydration(page);
  await client.items.trash({ id });
  await page.getByRole("link", { name: new RegExp(title, "u") }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("This Item is no longer here")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Retry" })).toHaveCount(0);
  await dialog.getByRole("link", { name: "Open in Trash" }).click();
  await expect(page).toHaveURL(new RegExp(`/trash/${id}`, "u"));
  await expect(
    page.getByRole("heading", { name: `Trashed elsewhere ${suffix}` })
  ).toBeVisible();

  // Inbox reads the Item again when it is selected, then moves on.
  const kept = await item("Still in Inbox", []);
  const gone = await item("Gone from Inbox", []);
  await page.goto(`/inbox?item=${gone.id}`);
  const row = (name: string) =>
    page
      .getByRole("listbox", { name: "Inbox Items" })
      .getByRole("option")
      .filter({ hasText: name });
  await expect(page.getByRole("article", { name: gone.title })).toBeVisible();
  await revealRow(row(kept.title));
  await row(kept.title).click();
  await expect(page.getByRole("article", { name: kept.title })).toBeVisible();
  await client.items.trash({ id: gone.id });
  await revealRow(row(gone.title));
  await row(gone.title).click();
  await expect(page.getByText("This Item is no longer here")).toBeVisible();
  await expect(row(gone.title)).toHaveCount(0);
  await page.getByRole("button", { name: "Open in Trash" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: gone.title })
  ).toBeVisible();

  // Filing it from the open pane says why nothing was added.
  const filing = await item("Filed too late", []);
  await page.goto(`/inbox?item=${filing.id}`);
  const pane = page.getByRole("article", { name: filing.title });
  await expect(pane).toBeVisible();
  await waitForHydration(page);
  await client.items.trash({ id: filing.id });
  await pane.getByRole("button", { name: /^Add to Collection/u }).click();
  const picker = page.getByRole("dialog", { name: "Add to Collection" });
  await picker.getByRole("combobox").fill(place.name);
  await picker.getByRole("option", { name: place.name }).click();
  await picker.getByRole("button", { name: /^Add/u }).click();
  await expect(page.getByText("Unable to add to Collection")).toBeVisible();
});

test("a Collection is found and chosen without leaving the search field", async ({
  page,
  context,
  baseURL,
}) => {
  const { suffix, item, collection } = libraryFixture(
    await ownerSession(context, baseURL)
  );
  const first = await collection("Keyboard one");
  const second = await collection("Keyboard two");
  const target = await item("Keyboard target");
  const { id } = await item("Keyboard Item");
  await page.goto(`/items/${id}`);
  await waitForHydration(page);
  const memberships = await openMemberships(page);
  await memberships.getByRole("button", { name: "Add to Collection" }).click();
  await page
    .getByRole("searchbox", { name: "Search Collections" })
    .fill(first.name);
  await page.keyboard.press("Enter");
  await expect(
    memberships.getByRole("link", { name: new RegExp(first.name, "u") })
  ).toBeVisible();
  // Down steps into the tree at the match.
  await page
    .getByRole("searchbox", { name: "Search Collections" })
    .fill(second.name);
  await page.keyboard.press("ArrowDown");
  await expect(
    page.getByRole("treeitem", { name: second.name, exact: true })
  ).toBeFocused();
  await page.keyboard.press("Escape");

  await page
    .getByRole("region", { name: "Related Items" })
    .getByRole("button", { name: "Link Item" })
    .click();
  const dialog = page.getByRole("dialog", { name: "Add Relationship" });
  await dialog.getByRole("searchbox").fill(`Keyboard target ${suffix}`);
  await expect(dialog.getByRole("option")).toHaveCount(1);
  await page.keyboard.press("Enter");
  await expect(
    dialog.getByRole("option", { name: new RegExp(target.title, "u") })
  ).toHaveAttribute("aria-selected", "true");
});

test("a phone names each Item's type and place, and shows results without scrolling", async ({
  page,
  context,
  baseURL,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { suffix, item, collection } = libraryFixture(
    await ownerSession(context, baseURL)
  );
  const place = await collection("Phone place");
  await item("Phone row", [place.id]);

  await page.goto("/all-items");
  const row = page
    .getByRole("listitem")
    .filter({ hasText: `Phone row ${suffix}` });
  await expect(row.getByText(`Phone place ${suffix}`).first()).toBeVisible();

  await page.goto(`/search?query=${encodeURIComponent(`Phone row ${suffix}`)}`);
  const result = page
    .getByRole("link", { name: `Phone row ${suffix}` })
    .first();
  await expect(result).toBeInViewport();
  // The filters that do not fit are reached by scrolling their row.
  const stance = page.getByRole("button", { name: "Stance", exact: true });
  await stance.scrollIntoViewIfNeeded();
  await stance.click();
  await expect(page.getByText("Inspiration", { exact: true })).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth
    )
  ).toBeLessThanOrEqual(0);
});

test("a partly failed Inbox add keeps what succeeded and offers Undo for it", async ({
  page,
  context,
  baseURL,
}) => {
  const { client, suffix, collection, item } = libraryFixture(
    await ownerSession(context, baseURL)
  );
  const failing = await collection("Failing");
  const working = await collection("Working");
  const entry = await item("Partly added");
  const memberships = async () => {
    const detail = await client.items.detail({ id: entry.id });
    return detail.memberships.map(({ collectionId }) => collectionId);
  };
  const failure = Promise.withResolvers<null>();
  await page.route("**/api/rpc/collections/addItems", async (route) => {
    if (route.request().postData()?.includes(failing.id) === true) {
      await route.abort("failed");
      failure.resolve(null);
    } else {
      // The successful write settles after the failed one.
      await failure.promise;
      await route.continue();
    }
  });
  await page.goto(`/inbox?item=${entry.id}`);
  await loadEveryRow(page);
  await page
    .getByRole("article", { name: entry.title })
    .getByRole("button", { name: "Add to Collection" })
    .click();
  for (const name of ["Failing", "Working"]) {
    // Each choice re-renders the list the next one is made in.
    // oxlint-disable-next-line no-await-in-loop
    await page
      .getByRole("option", { name: `${name} ${suffix}` })
      .first()
      .click();
  }
  await page.getByRole("button", { name: "Add to 2 Collections" }).click();
  await expect(page.getByText("Unable to add to Collection")).toBeVisible();
  const receipt = page
    .getByRole("status")
    .filter({ hasText: `added to Working ${suffix}` });
  await expect(receipt).toBeVisible();
  const row = page
    .getByRole("listbox", { name: "Inbox Items" })
    .getByRole("option", { name: entry.title });
  await expect(row).toHaveCount(0);
  expect(await memberships()).toEqual([working.id]);
  await receipt.getByRole("button", { name: "Undo" }).click();
  await revealRow(row);
  await expect(receipt).toHaveCount(0);
  expect(await memberships()).toEqual([]);
});

test("a Tag added in the Inbox is found by a search opened before", async ({
  page,
  context,
  baseURL,
}) => {
  const { suffix, item } = libraryFixture(await ownerSession(context, baseURL));
  const entry = await item("Untagged");
  const tag = `tag-${suffix}`;
  await page.goto(`/search?query=${tag}`);
  await expect(page.getByText(/^No results/u).first()).toBeVisible();
  await visit(page, `/inbox?item=${entry.id}`);
  await page.getByRole("button", { name: "Tags", exact: true }).click();
  await page.getByLabel("Add Tags").fill("x".repeat(101));
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByRole("alert")).toHaveText(
    "Each Tag must be at most 100 characters."
  );
  await page.getByLabel("Add Tags").fill(tag);
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByLabel("Add Tags")).toHaveCount(0);
  await visit(page, `/search?query=${tag}`);
  await expect(
    page.getByRole("link", { name: entry.title }).first()
  ).toBeVisible();
});

test("a Tag is removed in place in the Inbox and on the Item page, and Undo returns it", async ({
  page,
  context,
  baseURL,
}) => {
  const { client, item } = libraryFixture(await ownerSession(context, baseURL));
  const entry = await item("Tagged twice");
  await client.items.addTags({ ids: [entry.id], tags: ["keep", "drop"] });
  const tags = async () => {
    const detail = await client.items.detail({ id: entry.id });
    return detail.tags;
  };
  await page.goto(`/inbox?item=${entry.id}`);
  const pane = page.getByRole("article", { name: entry.title });
  const dropInPane = pane.getByRole("button", { name: "Remove Tag drop" });
  await dropInPane.click();
  await expect(dropInPane).toHaveCount(0);
  await expect(
    pane.getByRole("button", { name: "Remove Tag keep" })
  ).toBeVisible();
  expect(await tags()).toEqual(["keep"]);
  await page.getByRole("button", { name: "Undo removing Tag drop" }).click();
  await expect(dropInPane).toBeVisible();
  expect(await tags()).toEqual(["keep", "drop"]);
  // The last Tag takes its row's control with it; Undo is still offered.
  await dropInPane.click();
  await expect(dropInPane).toHaveCount(0);
  await pane.getByRole("button", { name: "Remove Tag keep" }).click();
  await expect(
    page.getByRole("button", { name: "Undo removing Tag keep" })
  ).toBeVisible();
  expect(await tags()).toEqual([]);
  await client.items.addTags({ ids: [entry.id], tags: ["keep", "drop"] });

  await page.goto(`/items/${entry.id}`);
  await openInspectorTab(page, "Organize");
  const inspected = inspector(page);
  const drop = inspected.getByRole("button", { name: "Remove Tag drop" });
  await expect(drop).toBeVisible();
  // Another session's write is not announced to this one.
  await client.items.addTags({ ids: [entry.id], tags: ["later"] });
  await drop.click();
  await expect(inspected.getByRole("alert")).toContainText(
    "Item changed in another session."
  );
  await expect(
    inspected.getByRole("button", { name: "Remove Tag later" })
  ).toBeVisible();
  await drop.click();
  await expect(drop).toHaveCount(0);
  expect(await tags()).toEqual(["keep", "later"]);
  await page.getByRole("button", { name: "Undo removing Tag drop" }).click();
  await expect(drop).toBeVisible();
  expect(await tags()).toEqual(["keep", "later", "drop"]);
});

test("a Relationship is removed from either Item and Undo returns it", async ({
  page,
  context,
  baseURL,
}) => {
  const { client, item } = libraryFixture(await ownerSession(context, baseURL));
  const source = await item("Implementation");
  const target = await item("Approach");
  const edge = {
    sourceItemId: source.id,
    targetItemId: target.id,
    type: "implements" as const,
  };
  await client.items.addRelationship(edge);
  await client.items.addRelationship({ ...edge, type: "related to" });
  const stored = async () => {
    const { relationships } = await client.items.detail({ id: source.id });
    return relationships.map(({ sourceItemId, targetItemId, type }) => ({
      sourceItemId,
      targetItemId,
      type,
    }));
  };
  const related = { ...edge, type: "related to" };
  await page.goto(`/items/${target.id}`);
  const incoming = await openRelationships(page);
  await incoming
    .getByRole("button", {
      name: `Remove Relationship: Implemented by ${source.title}`,
    })
    .click();
  await expect(incoming.getByRole("listitem")).toHaveCount(1);
  expect(await stored()).toEqual([related]);
  await page
    .getByRole("button", { name: "Undo removing Relationship" })
    .click();
  await expect(incoming.getByRole("listitem")).toHaveCount(2);
  expect(await stored()).toEqual(expect.arrayContaining([edge, related]));

  await visit(page, `/items/${source.id}`);
  const outgoing = await openRelationships(page);
  await outgoing
    .getByRole("button", {
      name: `Remove Relationship: Implements ${target.title}`,
    })
    .click();
  await expect(outgoing.getByRole("listitem")).toHaveCount(1);
  expect(await stored()).toEqual([related]);
});

test("a superseded Item names its successors while the Relationship lasts", async ({
  page,
  context,
  baseURL,
}) => {
  const { client, item, suffix } = libraryFixture(
    await ownerSession(context, baseURL)
  );
  const old = await item("Three lives");
  const next = await item("Five lives");
  const edge = {
    sourceItemId: next.id,
    targetItemId: old.id,
    type: "supersedes" as const,
  };
  await page.goto(`/items/${old.id}`);
  await expect(
    page.getByRole("heading", { level: 1, name: old.title })
  ).toBeVisible();
  const notice = page.getByRole("region", { name: "Superseded", exact: true });
  await expect(notice).toHaveCount(0);

  await client.items.addRelationship(edge);
  await client.items.update({
    id: next.id,
    revision: 0,
    scope: "Mobile only",
  });
  const name = `Successor ${suffix}`;
  const { credential } = await client.agentAccess.create({
    name,
    create: true,
    read: false,
  });
  const agent = await connectAgent(baseURL, credential);
  const agentTitle = `Lives by difficulty ${suffix}`;
  try {
    const created = await agent.callTool({
      name: "create_item",
      arguments: {
        title: agentTitle,
        content: [{ kind: "text", text: "Harder levels give fewer lives." }],
        relationships: [{ type: "supersedes", targetItemId: old.id }],
      },
    });
    expect(created.isError).not.toBe(true);
  } finally {
    await agent.close();
  }
  await page.reload();
  const successors = notice.getByRole("listitem");
  await expect(successors).toHaveCount(2);
  await expect(successors.nth(0)).toContainText(`Use ${next.title} instead.`);
  await expect(successors.nth(0)).toContainText("Applies to Mobile only");
  await expect(successors.nth(0)).not.toContainText("Added by");
  await expect(successors.nth(1)).toContainText(`Use ${agentTitle} instead.`);
  await expect(successors.nth(1)).toContainText(`Added by ${name}`);
  const before = await client.items.detail({ id: old.id });
  expect(before).toMatchObject({ validity: "unspecified", revision: 0 });

  // Deprecating the Item adds the owner's note without repeating the
  // successors, and History names all of them.
  await client.items.setValidity({
    id: old.id,
    revision: 0,
    validity: "deprecated",
  });
  await page.reload();
  const deprecated = page.getByRole("region", {
    name: "Deprecated",
    exact: true,
  });
  await expect(deprecated).toContainText("Left out of default search");
  await expect(deprecated.getByRole("link")).toHaveCount(0);
  await expect(successors).toHaveCount(2);
  await expect(
    page.getByRole("region", { name: "How this Item got here" })
  ).toContainText(`Superseded by ${next.title} and ${agentTitle}.`);

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(notice).toBeVisible();
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <=
        document.documentElement.clientWidth
    )
  ).toBe(true);
  const accessibility = await new AxeBuilder({ page }).analyze();
  expect(accessibility.violations).toEqual([]);
  await page.setViewportSize({ width: 1280, height: 720 });

  // Mutual supersedes reads correctly from the other page.
  await client.items.addRelationship({
    sourceItemId: old.id,
    targetItemId: next.id,
    type: "supersedes",
  });
  const link = notice.getByRole("link", { name: next.title });
  await link.focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(new RegExp(`/items/${next.id}`, "u"));
  await expect(successors).toHaveCount(1);
  await expect(successors).toContainText(`Use ${old.title} instead.`);
  await expect(successors).toContainText("Deprecated");

  await client.items.trash({ id: next.id });
  await page.goto(`/items/${old.id}`);
  await expect(successors).toHaveCount(1);
  await expect(successors).toContainText(agentTitle);
  await client.items.restore({ id: next.id });
  await page.reload();
  await expect(successors).toHaveCount(2);

  const relationships = await openRelationships(page);
  for (const title of [next.title, agentTitle]) {
    // oxlint-disable-next-line no-await-in-loop -- One removal at a time.
    await relationships
      .getByRole("button", {
        name: `Remove Relationship: Superseded by ${title}`,
      })
      .click();
    // oxlint-disable-next-line no-await-in-loop -- The list updates after each.
    await expect(notice.getByRole("link", { name: title })).toHaveCount(0);
  }
  await expect(notice).toHaveCount(0);
  const after = await client.items.detail({ id: old.id });
  expect(after.validity).toBe("deprecated");
});

// Links `other` from the Item page that is open, with the older Item as the
// superseded one, and returns the control that started it.
const linkSuperseded = async (
  page: Page,
  other: { title: string },
  { from, swap }: { from: "Related Items" | "Organize"; swap: boolean }
) => {
  const region =
    from === "Related Items"
      ? page.getByRole("region", { name: "Related Items" })
      : await openRelationships(page);
  const trigger = region.getByRole("button", {
    name: from === "Related Items" ? "Link Item" : "Add Relationship",
    exact: true,
  });
  await waitForHydration(page);
  await trigger.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Add Relationship" });
  await dialog
    .getByRole("searchbox", { name: "Search Items" })
    .fill(other.title);
  await dialog.getByRole("option", { name: other.title }).click();
  await dialog.getByRole("radio", { name: "supersedes" }).click();
  if (swap) {
    await dialog.getByRole("button", { name: "Swap" }).click();
  }
  await dialog
    .getByRole("button", { name: "Add Relationship", exact: true })
    .press("Enter");
  await expect(dialog).toHaveCount(0);
  return trigger;
};

const fits = (element: Element) => element.scrollWidth <= element.clientWidth;

const deprecateDialog = (page: Page) =>
  page.getByRole("alertdialog", { name: "Mark as Deprecated?" });

test("saving supersedes offers to deprecate the older Item from either page", async ({
  page,
  context,
  baseURL,
}) => {
  const { client, item } = libraryFixture(await ownerSession(context, baseURL));
  const old = await item("Three lives");
  const next = await item("Five lives");
  const dialog = deprecateDialog(page);
  const state = async () => await client.items.detail({ id: old.id });

  await page.goto(`/items/${next.id}`);
  const link = await linkSuperseded(page, old, {
    from: "Related Items",
    swap: false,
  });
  await expect(dialog).toContainText(old.title);
  await expect(dialog).not.toContainText(next.title);
  await expect(dialog).toContainText("leaves default search");
  await expect(dialog).not.toContainText(/verification|can no longer edit/u);
  const keep = dialog.getByRole("button", { name: "Keep as is" });
  await expect(keep).toBeFocused();
  const accessibility = await new AxeBuilder({ page }).analyze();
  expect(accessibility.violations).toEqual([]);
  await page.keyboard.press("Enter");
  await expect(dialog).toHaveCount(0);
  await expect(link).toBeFocused();
  expect(await state()).toMatchObject({ validity: "unspecified", revision: 0 });

  // From the older Item's page the direction is turned with Swap.
  const later = await item("Seven lives");
  await page.goto(`/items/${old.id}`);
  const add = await linkSuperseded(page, later, {
    from: "Organize",
    swap: true,
  });
  await expect(dialog).toContainText(old.title);
  await expect(dialog).not.toContainText(later.title);
  await expect(keep).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(add).toBeFocused();
  expect(await state()).toMatchObject({ validity: "unspecified", revision: 0 });

  // The notice keeps the action, and only Validity changes.
  const notice = page.getByRole("region", { name: "Superseded", exact: true });
  const mark = notice.getByRole("button", { name: "Mark as Deprecated" });
  await page.setViewportSize({ width: 320, height: 844 });
  expect(await notice.evaluate(fits)).toBe(true);
  await mark.press("Enter");
  await expect(keep).toBeFocused();
  expect(await dialog.evaluate(fits)).toBe(true);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(mark).toBeFocused();
  const found = async () => {
    const result = await client.search.query({ query: old.title });
    return result.items.some(({ id }) => id === old.id);
  };
  expect(await found()).toBe(true);
  await mark.press("Enter");
  await expect(keep).toBeFocused();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(dialog).toHaveCount(0);
  await expect(mark).toHaveCount(0);
  await expect(notice.getByRole("listitem")).toHaveCount(2);
  await expect(notice.getByRole("link").first()).toBeFocused();
  expect(await state()).toMatchObject({
    validity: "deprecated",
    revision: 1,
    lifecycle: "active",
    maturity: "raw",
  });
  expect(await found()).toBe(false);

  // A Deprecated Item is linked without the offer.
  const last = await item("Nine lives");
  await page.goto(`/items/${last.id}`);
  const again = await linkSuperseded(page, old, {
    from: "Organize",
    swap: false,
  });
  await expect(again).toBeFocused();
  await expect(dialog).toHaveCount(0);

  // Nor is one that moves to Trash before the offer reads it.
  const trashed = await item("Two lives");
  await page.route("**/api/rpc/items/detail**", async (route) => {
    const request = route.request();
    if (`${request.url()}${request.postData() ?? ""}`.includes(trashed.id)) {
      await client.items.trash({ id: trashed.id });
    }
    await route.continue();
  });
  const unoffered = await linkSuperseded(page, trashed, {
    from: "Organize",
    swap: false,
  });
  await expect(unoffered).toBeFocused();
  await expect(dialog).toHaveCount(0);
  expect(await client.items.trashedDetail({ id: trashed.id })).toMatchObject({
    validity: "unspecified",
  });
});

test("deprecating a superseded Item confirms again when it changed", async ({
  page,
  context,
  baseURL,
}) => {
  const { client, item } = libraryFixture(await ownerSession(context, baseURL));
  // A Template's page is drawn again for every Revision.
  const old = await client.items.capture({
    title: `Prompt ${crypto.randomUUID()}`,
    content: { kind: "text", text: "Give {{count}} lives." },
    collectionIds: [],
    itemType: "Reusable Part",
  });
  const next = await item("Five lives");
  await client.items.addRelationship({
    sourceItemId: next.id,
    targetItemId: old.id,
    type: "supersedes",
  });
  await page.goto(`/items/${old.id}`);
  const dialog = deprecateDialog(page);
  const notice = page.getByRole("region", { name: "Superseded", exact: true });
  const mark = notice.getByRole("button", { name: "Mark as Deprecated" });
  await waitForHydration(page);
  await mark.press("Enter");
  await expect(dialog).not.toContainText("verification");
  await client.items.setValidity({
    id: old.id,
    revision: 0,
    validity: "verified",
    evidence: {
      scope: "Mobile",
      version: "2.1",
      conditions: "",
      date: "2026-12-01",
      notes: "",
    },
  });
  const confirm = dialog.getByRole("button", { name: "Mark as Deprecated" });
  await confirm.press("Enter");
  await expect(dialog.getByRole("alert")).toContainText(
    "changed in another session"
  );
  await expect(dialog).toContainText(
    "current verification moves to history and won’t return"
  );
  expect(await client.items.detail({ id: old.id })).toMatchObject({
    validity: "verified",
    revision: 1,
  });
  await expect(confirm).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(mark).toBeFocused();

  // A failed write leaves the Relationship and can be tried again.
  await mark.press("Enter");
  const rpc = "**/api/rpc/items/setValidity";
  await page.route(rpc, async (route) => {
    await route.abort();
  });
  await confirm.press("Enter");
  await expect(dialog.getByRole("alert")).toContainText(
    "The Relationship is saved. Try again."
  );
  const kept = await client.items.detail({ id: old.id });
  expect(kept.supersededBy).toHaveLength(1);
  expect(kept.validity).toBe("verified");
  await page.unroute(rpc);
  await expect(confirm).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(dialog).toHaveCount(0);
  await expect(notice.getByRole("link").first()).toBeFocused();
  const saved = await client.items.detail({ id: old.id });
  expect(saved).toMatchObject({ validity: "deprecated", verification: null });
  expect(saved.verificationHistory).toHaveLength(1);

  // Undone and deprecated again elsewhere, nothing is left to confirm here.
  await client.items.setValidity({
    id: old.id,
    revision: 2,
    validity: "unspecified",
  });
  await page.reload();
  await waitForHydration(page);
  await mark.press("Enter");
  await client.items.setValidity({
    id: old.id,
    revision: 3,
    validity: "deprecated",
  });
  await confirm.press("Enter");
  await expect(dialog.getByRole("alert")).toHaveText(
    "This Item is already Deprecated."
  );
  await expect(confirm).toHaveCount(0);
  await dialog.getByRole("button", { name: "Close" }).press("Enter");
  await expect(dialog).toHaveCount(0);
});

test("the offer for an Agent's Item survives a failed read and a narrow screen", async ({
  page,
  context,
  baseURL,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { client, item, suffix } = libraryFixture(
    await ownerSession(context, baseURL)
  );
  const name = `Reviser ${suffix}`;
  const { credential } = await client.agentAccess.create({
    name,
    create: true,
    read: false,
  });
  const next = await item("Five lives");
  const title = `Agent lives ${suffix}`;
  const agent = await connectAgent(baseURL, credential);
  try {
    const created = await agent.callTool({
      name: "create_item",
      arguments: { title, content: [{ kind: "text", text: "Three lives." }] },
    });
    expect(created.isError).not.toBe(true);
  } finally {
    await agent.close();
  }
  await page.goto(`/items/${next.id}`);
  await waitForHydration(page);
  await page.getByRole("button", { name: "Inspector", exact: true }).click();
  const sheet = page.getByRole("dialog", { name: "Inspector" });
  await sheet.getByRole("tab", { name: "Organize" }).click();
  const trigger = sheet.getByRole("button", { name: "Add Relationship" });
  await trigger.press("Enter");
  const picker = page.getByRole("dialog", { name: "Add Relationship" });
  await picker.getByRole("searchbox", { name: "Search Items" }).fill(title);
  await picker.getByRole("option", { name: title }).click();
  await picker.getByRole("radio", { name: "supersedes" }).click();
  // Only the superseded Item cannot be read.
  const target = await client.items.relationshipTargets({
    sourceItemId: next.id,
    query: title,
  });
  const [old] = target.items;
  if (old === undefined) {
    throw new Error("Missing Agent Item");
  }
  const rpc = "**/api/rpc/items/detail**";
  await page.route(rpc, async (route) => {
    const request = route.request();
    if (`${request.url()}${request.postData() ?? ""}`.includes(old.id)) {
      await route.abort();
      return;
    }
    await route.continue();
  });
  await picker
    .getByRole("button", { name: "Add Relationship", exact: true })
    .click();
  const dialog = deprecateDialog(page);
  await expect(picker).toHaveCount(0);
  await expect(dialog).toContainText(title);
  await expect(dialog.getByRole("alert")).toContainText("Unable to load");
  await page.unroute(rpc);
  await dialog.getByRole("button", { name: "Try again" }).press("Enter");
  await expect(dialog).toContainText(`${name} can no longer edit it`);
  await expect(
    dialog.getByRole("button", { name: "Mark as Deprecated" })
  ).toBeInViewport({ ratio: 1 });
  // Escape closes the offer alone.
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(sheet).toBeVisible();
  await expect(trigger).toBeFocused();
  expect(await client.items.detail({ id: old.id })).toMatchObject({
    validity: "unspecified",
    agentEditLocked: false,
  });
});

test("a Lifecycle conflict refreshes the Item page", async ({
  page,
  context,
  baseURL,
}) => {
  const { client, item } = libraryFixture(await ownerSession(context, baseURL));
  const { id } = await item("Two sessions");
  await page.goto(`/items/${id}`);
  await client.items.archive({ id });
  const archive = await startArchive(page);
  await archive.getByRole("button", { name: "Archive", exact: true }).click();
  await expect(archive.getByRole("alert")).toHaveText(
    "Only Active Items can be archived."
  );
  await archive.getByRole("button", { name: "Cancel" }).click();
  const actions = page.getByRole("button", { name: "More Item actions" });
  await actions.click();
  const unarchive = page.getByRole("menuitem", { name: "Unarchive" });
  await expect(unarchive).toBeVisible();
  await client.items.unarchive({ id });
  await unarchive.click();
  await expect(page.getByText("Unable to unarchive Item.")).toBeVisible();
  await expect(async () => {
    await page.keyboard.press("Escape");
    await actions.click();
    await expect(page.getByRole("menuitem", { name: "Archive…" })).toBeVisible({
      timeout: 1000,
    });
  }).toPass();
});

// More Items than one page of 24 holds.
const pagedCount = 26;
const seedPaged = async (add: (index: number) => Promise<{ id: string }>) => {
  const ids: string[] = [];
  for (let index = 0; index < pagedCount; index += 1) {
    // oxlint-disable-next-line no-await-in-loop -- Keeps creation order.
    const { id } = await add(index);
    ids.push(id);
  }
  return ids;
};
const seedAgentItems = async (
  { client, suffix }: ReturnType<typeof libraryFixture>,
  baseURL: string | undefined
) => {
  const name = `Pager ${suffix}`;
  const { credential } = await client.agentAccess.create({
    name,
    create: true,
    read: false,
  });
  const agent = await connectAgent(baseURL, credential);
  try {
    await seedPaged(async (index) => {
      const result = await agent.callTool({
        name: "create_item",
        arguments: {
          title: `Agent ${index} ${suffix}`,
          content: [{ kind: "text", text: `Body ${index}` }],
        },
      });
      return { id: JSON.stringify(result.structuredContent) };
    });
  } finally {
    await agent.close();
  }
  return name;
};
// Lists page by number or continue from the place a page names.
const everyPage = async <T extends { id: string }>(
  read: (input: {
    page: number;
    after?: WorkbenchPosition;
  }) => Promise<
    { items: T[] } & (
      | { hasNext: boolean; next?: undefined }
      | { next: WorkbenchPosition | null }
    )
  >,
  page = 0,
  after?: WorkbenchPosition
): Promise<T[]> => {
  const result = await read({ page, after });
  const more = "hasNext" in result ? result.hasNext : result.next !== null;
  return more
    ? [
        ...result.items,
        ...(await everyPage(read, page + 1, result.next ?? undefined)),
      ]
    : result.items;
};
// Scrolls until the list holds every Item.
const scrollToEnd = async (page: Page, rows: Locator, total: number) => {
  await rows.first().hover();
  await expect(async () => {
    await page.mouse.wheel(0, 20_000);
    await expect(rows).toHaveCount(total, { timeout: 500 });
  }).toPass({ timeout: 20_000 });
};

test("the Inbox pages, filters, links and selects across Items not loaded yet", async ({
  page,
  context,
  baseURL,
}) => {
  const library = libraryFixture(await ownerSession(context, baseURL));
  const { client, suffix } = library;
  const agent = await seedAgentItems(library, baseURL);
  const filed = await library.collection("Filed at once");
  const all = await everyPage(client.items.inbox);
  const last = all.at(-1);
  if (!last) {
    throw new Error("Expected Inbox Items");
  }
  const rows = page
    .getByRole("listbox", { name: "Inbox Items" })
    .getByRole("option");
  // The newest Item closes the oldest-first list, beyond the first page.
  await page.goto(`/inbox?item=${last.id}`);
  await expect(page.getByRole("article", { name: last.title })).toBeVisible();
  await expect(rows).toHaveCount(24);
  await expect(page.getByRole("region", { name: "Inbox" })).toContainText(
    `Inbox${all.length}`
  );
  const filter = page.getByRole("button", { name: `${agent} ${pagedCount}` });
  await filter.click();
  await expect(rows.first()).toContainText(`Agent 0 ${suffix}`);
  await expect(filter).toHaveAttribute("aria-pressed", "true");

  // Moving down by keyboard reaches Items past the first page.
  await rows.first().click();
  await page.keyboard.press("End");
  await expect(rows).toHaveCount(pagedCount);
  await page.keyboard.press("End");
  await expect(
    page.getByRole("article", { name: `Agent 25 ${suffix}` })
  ).toBeVisible();

  await page.getByRole("button", { name: "Oldest first" }).click();
  await page.getByRole("menuitemradio", { name: "Newest first" }).click();
  await page.keyboard.press("Escape");
  await expect(rows.first()).toContainText(`Agent 25 ${suffix}`);
  await page.getByRole("button", { name: "Select", exact: true }).click();
  await rows.first().click();
  await expect(page.getByRole("button", { name: "Add 1" })).toBeVisible();
  await page.keyboard.press("ControlOrMeta+a");
  const addAll = page.getByRole("button", { name: `Add ${pagedCount}` });
  await addAll.click();
  await page.getByRole("option", { name: filed.name }).first().click();
  await page.getByRole("button", { name: `Add to ${filed.name}` }).click();
  await expect(
    page.getByRole("status").filter({ hasText: `added to ${filed.name}` })
  ).toBeVisible();
  // Every Item of the filter was filed, loaded or not, and no other Item.
  const ids = await client.collections.itemIds({ id: filed.id });
  expect(new Set(ids)).toEqual(
    new Set(
      all
        .filter(
          ({ title }) => /^Agent \d+ /u.test(title) && title.endsWith(suffix)
        )
        .map(({ id }) => id)
    )
  );
  await scrollToEnd(page, rows, all.length - pagedCount);
});

test("review moves to the next Item past the loaded page", async ({
  page,
  context,
  baseURL,
}) => {
  const library = libraryFixture(await ownerSession(context, baseURL));
  const { client, suffix } = library;
  const agent = await seedAgentItems(library, baseURL);
  const all = await everyPage(client.items.review.list);
  const last = all.at(-1);
  const beforeLast = all.at(-2);
  if (!last || !beforeLast) {
    throw new Error("Expected Unreviewed Items");
  }
  const rows = page
    .getByRole("listbox", { name: "Unreviewed agent items" })
    .getByRole("option");
  const pane = (title: string) => page.getByRole("article", { name: title });
  const entryRpc = "**/api/rpc/items/review/entry*";
  await page.route(entryRpc, async (route) => {
    await route.abort("failed");
  });
  await page.goto(`/unreviewed-agent-items?item=${beforeLast.id}`);
  await expect(rows).toHaveCount(24);
  // A linked Item that did not load is not replaced by another one.
  await expect(
    page.getByText("Unable to load the selected Item. Try again.")
  ).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("article")).toHaveCount(0);
  await page.unroute(entryRpc);
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(pane(beforeLast.title)).toContainText(
    `Then opens ${last.title}.`
  );
  await pane(beforeLast.title)
    .getByRole("button", { name: "Mark as reviewed" })
    .click();
  await expect(pane(last.title)).toBeVisible();
  await expect(
    page.getByRole("status").filter({ hasText: beforeLast.title })
  ).toContainText("Reviewed");
  await page
    .getByRole("button", { name: `${agent} ${pagedCount - 1}` })
    .click();
  await expect(rows.first()).toContainText(`Agent 0 ${suffix}`);
  await scrollToEnd(page, rows, pagedCount - 1);
  await page.getByRole("button", { name: `All ${all.length - 1}` }).click();
  await scrollToEnd(page, rows, all.length - 1);
});

test("Archive and Trash load the rest as they scroll and count every Item", async ({
  page,
  context,
  baseURL,
}) => {
  const { client, item } = libraryFixture(await ownerSession(context, baseURL));
  const ids = await seedPaged(async (index) => {
    const entry = await item(`Kept ${index}`);
    await client.items.archive({ id: entry.id });
    return entry;
  });
  const archived = await everyPage(client.items.archived);
  await page.goto("/archive");
  const archive = page.getByRole("list", { name: "Archived Items" });
  const archiveRows = archive.getByRole("listitem");
  await expect(archiveRows).toHaveCount(24);
  await expect(page.getByText(`${archived.length}Items`)).toBeVisible();
  await scrollToEnd(page, archiveRows, archived.length);

  await client.items.trashMany({ ids });
  const wasArchived = await everyPage(
    async (input) => await client.items.trashed({ ...input, was: "archived" })
  );
  const { counts } = await client.items.trashed({});
  await page.goto("/trash");
  const rows = page.locator('a[href^="/trash/"]');
  await expect(rows).toHaveCount(24);
  const accessibility = await new AxeBuilder({ page })
    .withRules(["label-content-name-mismatch"])
    .analyze();
  expect(accessibility.violations).toEqual([]);
  await page
    .getByRole("navigation", { name: "Previous Lifecycle" })
    .getByRole("link", { name: `Was Archived ${wasArchived.length}` })
    .click();
  await expect(page).toHaveURL(/was=archived/u);
  await expect(page.getByRole("region", { name: "Today" })).toContainText(
    `Today${counts.archived.today}`
  );
  await scrollToEnd(page, rows, wasArchived.length);
  // The oldest Trashed Item opens although the first page does not hold it.
  const last = wasArchived.at(-1);
  await page.goto(`/trash/${last?.id}?was=archived`);
  await expect(
    page
      .getByRole("complementary", { name: "Trashed Item details" })
      .getByRole("heading", { name: last?.title, level: 1 })
  ).toBeVisible();
});

test("Add Relationship searches the whole Library and pages its targets", async ({
  page,
  context,
  baseURL,
}) => {
  const { suffix, collection, item } = libraryFixture(
    await ownerSession(context, baseURL)
  );
  const { id } = await collection("Shelf");
  const oldest = await item("Oldest target", [id]);
  await seedPaged(async (index) => await item(`Target ${index}`));
  const source = await item("Linking");
  await page.goto(`/items/${source.id}`);
  const relationships = await openRelationships(page);
  await relationships
    .getByRole("button", { name: "Add Relationship", exact: true })
    .click();
  const dialog = page.getByRole("dialog", { name: "Add Relationship" });
  const rows = dialog.getByRole("option");
  await expect(rows).toHaveCount(24);
  const search = dialog.getByRole("searchbox", { name: "Search Items" });
  // Found by its Collection, although the first page does not hold it.
  await search.fill(`shelf ${suffix}`);
  await expect(rows).toHaveCount(1);
  await rows.first().click();
  await expect(
    dialog.getByRole("article", { name: oldest.title })
  ).toBeVisible();
  await search.fill(suffix);
  await expect(
    dialog.getByText(`${pagedCount + 1} matches · All Spaces`)
  ).toBeVisible();
  // The choice survives a search that lists it on a later page.
  await expect(
    dialog.getByRole("article", { name: oldest.title })
  ).toBeVisible();
  await scrollToEnd(page, rows, pagedCount + 1);
  await rows.first().focus();
  await page.keyboard.press("End");
  await expect(
    dialog.getByRole("option", { name: oldest.title })
  ).toHaveAttribute("aria-selected", "true");
  await dialog.getByRole("button", { name: "Item type: All" }).click();
  await page.getByRole("menuitemradio", { name: "Principle" }).click();
  await expect(dialog.getByText("No matching Items.")).toBeVisible();
  await dialog
    .getByRole("button", { name: "Add Relationship", exact: true })
    .click();
  await expect(dialog).toHaveCount(0);
  await expect(
    relationships.getByRole("link", { name: oldest.title })
  ).toBeVisible();
});

test("All Items copies the same agent context as Item detail", async ({
  page,
  context,
  baseURL,
}) => {
  const { item } = libraryFixture(await ownerSession(context, baseURL));
  const record = await item("Agent context", []);
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto(`/items/${record.id}`);
  await page.getByRole("button", { name: "More Item actions" }).click();
  await page
    .getByRole("menuitem", { name: "Copy for agent", exact: true })
    .click();
  await expect(
    page.getByText("Copied for agent", { exact: true })
  ).toBeVisible();
  const clipboard = async () =>
    await page.evaluate(async () => await navigator.clipboard.readText());
  const detailCopy = await clipboard();
  await page.evaluate(async () => {
    await navigator.clipboard.writeText("");
  });
  await page.goto("/all-items");
  const copy = page.getByRole("button", {
    name: `Copy ${record.title} for agent`,
  });
  const row = page.getByRole("link", { name: record.title, exact: true });
  await row.hover();
  await copy.click();
  await expect.poll(clipboard).toBe(detailCopy);
  await expect(
    page.getByText("Copied for agent", { exact: true })
  ).toBeVisible();
});
