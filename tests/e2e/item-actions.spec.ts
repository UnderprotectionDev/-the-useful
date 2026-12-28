import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import { connectAgent } from "./fixtures/agent-client";
import { test } from "./fixtures/browser";
import { ownerClient } from "./fixtures/owner-client";

const shared = [
  "Copy for agent",
  "Copy link",
  "Manage memberships",
  "Edit Stance",
];

const openActions = async (page: Page, title: string) => {
  await page
    .getByRole("button", { name: `Actions for ${title}`, exact: true })
    .click();
  return page.getByRole("menu");
};

// New Item is enabled once hydration ends.
const waitForHydration = async (page: Page) => {
  await expect(
    page
      .getByRole("navigation", { name: "Library navigation" })
      .getByRole("button", { name: "New Item", exact: true })
  ).toBeEnabled();
};

const showNewestFirst = async (page: Page) => {
  await waitForHydration(page);
  await page.getByRole("button", { name: "Oldest first" }).click();
  await page.getByRole("menuitemradio", { name: "Newest first" }).click();
  await page.keyboard.press("Escape");
};

const readClipboard = async (page: Page) =>
  await page.evaluate(async () => await navigator.clipboard.readText());

const setUp = async (
  context: Parameters<typeof ownerClient>[0],
  baseURL: string | undefined
) => {
  test.skip(
    process.env.PRIVATE_ACCESS_TEST_DATABASE !== "1",
    "Requires the isolated owner fixture"
  );
  const owner = await ownerClient(context, baseURL);
  const suffix = crypto.randomUUID().slice(0, 8);
  const collection = await owner.collections.create({
    name: `Actions ${suffix}`,
    parentId: null,
  });
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  return {
    owner,
    suffix,
    collection,
    item: async (name: string, collectionIds: string[] = []) => {
      const title = `${name} ${suffix}`;
      const { id } = await owner.items.capture({
        title,
        content: { kind: "text", text: `Body of ${title}` },
        collectionIds,
      });
      return { id, title };
    },
  };
};

test("All Items, a Collection and Search open the same Item actions", async ({
  page,
  context,
  baseURL,
}) => {
  const { owner, suffix, collection, item } = await setUp(context, baseURL);
  const plain = await item("Plain", [collection.id]);
  const assetId = crypto.randomUUID();
  const file = new File(["Notes"], "notes.txt", { type: "text/plain" });
  const filed = await owner.items.capture({
    title: `Stored ${suffix}`,
    content: {
      document: {
        version: 1,
        doc: {
          type: "doc",
          content: [
            {
              type: "file",
              attrs: {
                assetId,
                filename: file.name,
                mediaType: "text/plain",
                size: file.size,
              },
            },
          ],
        },
      },
      files: [{ assetId, file }],
    },
    collectionIds: [collection.id],
  });

  await page.goto(`/all-items?query=${suffix}`);
  await waitForHydration(page);
  const stored = page.getByRole("link", { name: filed.title, exact: true });
  await stored.hover();
  let menu = await openActions(page, filed.title);
  await expect(menu.getByRole("menuitem")).toHaveText([
    "Open",
    "Open as page",
    "Edit",
    "Copy for agent",
    "Download files",
    "Copy link",
    "Manage memberships",
    "Edit Stance",
    "Move to Trash",
  ]);
  const downloading = page.waitForEvent("download");
  await menu.getByRole("menuitem", { name: "Download files" }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe(`${filed.title}.zip`);
  await stored.click({ button: "right" });
  await menu.getByRole("menuitem", { name: "Copy for agent" }).click();
  await expect(page.getByText("Copied for agent")).toBeVisible();
  expect(await readClipboard(page)).toContain(filed.title);

  // Leaving the Collection drops the Item from the list and the selection.
  await page.goto(`/collections/${collection.id}`);
  const cards = page.getByRole("list", { name: "Collection Items" });
  const card = cards.getByRole("link", { name: plain.title });
  await page.getByRole("checkbox", { name: `Select ${plain.title}` }).click();
  const bar = page.getByRole("toolbar", { name: "Selected Items" });
  await expect(bar.getByText("1 selected")).toBeVisible();
  menu = await openActions(page, plain.title);
  await expect(menu.getByRole("menuitem")).toHaveText([
    "Open",
    "Open as page",
    "Edit",
    "Copy for agent",
    "Copy link",
    "Move to…",
    "Manage memberships",
    "Edit Stance",
    "Move to Trash",
  ]);
  await menu.getByRole("menuitem", { name: "Copy link" }).click();
  await expect(page.getByText("Item link copied")).toBeVisible();
  expect(await readClipboard(page)).toBe(`${baseURL}/items/${plain.id}`);
  menu = await openActions(page, plain.title);
  await menu.getByRole("menuitem", { name: "Manage memberships" }).click();
  await page
    .getByRole("menuitem", { name: `Remove from ${collection.name}` })
    .click();
  await expect(card).toHaveCount(0);
  await expect(bar).toHaveCount(0);
  const undoRemoval = page.getByRole("button", {
    name: `Undo removal from ${collection.name}`,
  });
  await undoRemoval.click();
  await expect(card).toBeVisible();

  // A result leaves and returns with Undo.
  await page.goto(`/search?query=${suffix}`);
  await waitForHydration(page);
  const results = page.getByRole("list", { name: "Search results" });
  const result = results.getByRole("link", { name: plain.title });
  await result.click({ button: "right" });
  menu = page.getByRole("menu");
  await Promise.all(
    shared.map(async (name) => {
      await expect(
        menu.getByRole("menuitem", { name, exact: true })
      ).toBeEnabled();
    })
  );
  await menu.getByRole("menuitem", { name: "Move to Trash" }).click();
  await expect(result).toHaveCount(0);
  await page
    .getByRole("button", { name: "Undo moving 1 Item to Trash" })
    .click();
  await expect(result).toBeVisible();
  await result.hover();
  menu = await openActions(page, plain.title);
  await menu.getByRole("menuitem", { name: "Open", exact: true }).click();
  await expect(page.getByRole("dialog", { name: plain.title })).toBeVisible();

  // The Item page copies the same link, without where it was opened from.
  await page.goto(`/items/${plain.id}?from=${collection.id}`);
  await page.getByRole("button", { name: "More Item actions" }).click();
  await page.evaluate(async () => {
    await navigator.clipboard.writeText("");
  });
  await page.getByRole("menuitem", { name: "Copy link" }).click();
  await expect
    .poll(async () => await readClipboard(page))
    .toBe(`${baseURL}/items/${plain.id}`);
});

test("Inbox and Review act on an Item from its pane or a right click, then select its neighbour", async ({
  page,
  context,
  baseURL,
}) => {
  const { owner, suffix, collection, item } = await setUp(context, baseURL);
  const first = await item("First");
  const second = await item("Second");
  await item("Third");
  await page.goto(`/inbox?item=${second.id}`);
  await showNewestFirst(page);
  const selected = page
    .getByRole("listbox", { name: / items$/iu })
    .getByRole("option", { selected: true });
  const row = page.getByRole("option").filter({ hasText: second.title });
  await expect(selected).toContainText(second.title);
  await expect(page.getByRole("option").first()).toContainText("Third");
  let menu = await openActions(page, second.title);
  await expect(menu.getByRole("menuitem")).toHaveText([
    "Open",
    "Open as page",
    "Edit",
    "Copy for agent",
    "Copy link",
    "Manage memberships",
    "Edit Stance",
    "Move to Trash",
  ]);
  await menu.getByRole("menuitem", { name: "Move to Trash" }).click();
  await expect(row).toHaveCount(0);
  await expect(selected).toContainText(first.title);
  await page
    .getByRole("button", { name: "Undo moving 1 Item to Trash" })
    .click();
  await expect(row).toBeVisible();

  await page.getByRole("option").first().click();
  await expect(selected).toContainText("Third");
  await row.click({ button: "right" });
  menu = page.getByRole("menu");
  // The open menu hides the list from assistive technology.
  await expect(
    page.getByRole("option", { selected: true, includeHidden: true })
  ).toContainText(second.title);
  await menu.getByRole("menuitem", { name: "Manage memberships" }).click();
  await page.getByRole("menuitem", { name: "Add to Collection…" }).click();
  await page
    .getByRole("combobox", { name: "Add to Collection" })
    .fill(collection.name);
  await page.getByRole("option", { name: collection.name }).click();
  await expect(row).toHaveCount(0);
  await expect(selected).toContainText(first.title);
  await page
    .getByRole("button", { name: `Undo add to ${collection.name}` })
    .click();
  await expect(row).toBeVisible();

  const { credential } = await owner.agentAccess.create({
    name: `Actions Agent ${suffix}`,
    create: true,
    read: false,
  });
  const agent = await connectAgent(baseURL, credential);
  const title = `Suggested ${suffix}`;
  try {
    await agent.callTool({
      name: "create_item",
      arguments: { title, content: [{ kind: "text", text: "Agent body" }] },
    });
  } finally {
    await agent.close();
  }
  await page.goto("/unreviewed-agent-items");
  await showNewestFirst(page);
  const pane = page.getByRole("article", { name: title });
  await expect(pane).toBeVisible();
  menu = await openActions(page, title);
  await expect(menu.getByRole("menuitem")).toHaveText([
    "Open",
    "Edit",
    "Copy for agent",
    "Copy link",
    "Manage memberships",
    "Edit Stance",
    "Move to Trash",
  ]);
  await menu.getByRole("menuitem", { name: "Edit Stance" }).click();
  await page.getByRole("menuitemradio", { name: "Preference" }).click();
  await expect(pane.getByText("Preference", { exact: true })).toBeVisible();
  await page
    .getByRole("option")
    .filter({ hasText: title })
    .click({ button: "right" });
  await page.getByRole("menuitem", { name: "Move to Trash" }).click();
  await expect(pane).toHaveCount(0);
  await page
    .getByRole("button", { name: "Undo moving 1 Item to Trash" })
    .click();
  await expect(
    page.getByRole("option").filter({ hasText: title })
  ).toBeVisible();
});

test("a cleared Collection selection starts a new range", async ({
  page,
  context,
  baseURL,
}) => {
  const { suffix, collection, item } = await setUp(context, baseURL);
  for (const name of ["Cleared one", "Cleared two", "Cleared three"]) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- Saved in list order.
    await item(name, [collection.id]);
  }
  await page.goto(`/collections/${collection.id}`);
  await page.getByRole("button", { name: "List", exact: true }).click();
  const boxes = page.getByRole("checkbox", { name: new RegExp(suffix, "u") });
  await expect(boxes).toHaveCount(3);
  await boxes.first().click();
  await page.keyboard.press("Escape");
  await expect(boxes.first()).not.toBeChecked();
  await boxes.last().click({ modifiers: ["Shift"] });
  await expect(boxes.last()).toBeChecked();
  await expect(boxes.first()).not.toBeChecked();
  await boxes.first().click({ modifiers: ["Shift"] });
  await expect(boxes.nth(1)).toBeChecked();
});

test("Inbox Content that fails to load can be retried", async ({
  page,
  context,
  baseURL,
}) => {
  const { item } = await setUp(context, baseURL);
  const failing = await item("Unread");
  const detailRpc = "**/api/rpc/items/detail";
  await page.route(detailRpc, async (route) => {
    await route.abort("failed");
  });
  await page.goto("/inbox");
  await showNewestFirst(page);
  await page.getByRole("option").filter({ hasText: failing.title }).click();
  const pane = page.getByRole("article", { name: failing.title });
  await expect(pane.getByRole("alert")).toContainText("Unable to load", {
    timeout: 15_000,
  });
  await page.unroute(detailRpc);
  await pane.getByRole("button", { name: "Retry" }).click();
  await expect(pane.getByRole("region", { name: "Content" })).toBeVisible();
});

test("the Inbox files, tags and trashes a selected range, and Undo returns the focus", async ({
  page,
  context,
  baseURL,
}) => {
  const { owner, suffix, collection, item } = await setUp(context, baseURL);
  const first = await item("Range one");
  await item("Range two");
  const last = await item("Range three");
  await page.goto("/inbox");
  await showNewestFirst(page);
  const row = (title: string) =>
    page.getByRole("option").filter({ hasText: title });
  const heading = page.getByRole("heading", { name: "Inbox", exact: true });
  const select = page.getByRole("button", { name: "Select", exact: true });
  await select.click();
  await row(last.title).click();
  await row(first.title).click({ modifiers: ["Shift"] });
  await expect(page.getByRole("option", { selected: true })).toHaveCount(3);

  await page.getByRole("button", { name: "Add 3" }).click();
  await page.getByPlaceholder("Find a Collection").fill(collection.name);
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("button", { name: `Add to ${collection.name}` })
  ).toBeEnabled();
  // Command or Control with Enter confirms from the search field.
  await page.keyboard.press("ControlOrMeta+Enter");
  await expect(row(suffix)).toHaveCount(0);
  await expect
    .poll(async () => await owner.collections.itemIds({ id: collection.id }))
    .toHaveLength(3);
  await page.getByRole("button", { name: /^Undo/u }).first().click();
  await expect(row(suffix)).toHaveCount(3);

  await select.click();
  await row(last.title).click();
  await row(first.title).click({ modifiers: ["Shift"] });
  await page.getByRole("button", { name: "Move 3 to Trash" }).click();
  await expect(row(suffix)).toHaveCount(0);
  await page
    .getByRole("button", { name: "Undo moving 3 Items to Trash" })
    .press("Enter");
  await expect(row(suffix)).toHaveCount(3);
  await expect(heading).toBeFocused();
});

test("an archived Item returns from its row in Archive", async ({
  page,
  context,
  baseURL,
}) => {
  const { owner, collection, item } = await setUp(context, baseURL);
  const kept = await item("Archived row", [collection.id]);
  await owner.items.archive({ id: kept.id });
  await page.goto("/archive");
  await waitForHydration(page);
  await page
    .getByRole("button", { name: `Unarchive ${kept.title}` })
    .press("Enter");
  await expect(
    page.getByText("Item unarchived", { exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: `Unarchive ${kept.title}` })
  ).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "Archive", exact: true })
  ).toBeFocused();
  const detail = await owner.items.detail({ id: kept.id });
  expect(detail.lifecycle).toBe("active");
});

test("Undo of Archive and Trash gives the focus back to the page", async ({
  page,
  context,
  baseURL,
}) => {
  const { collection, item } = await setUp(context, baseURL);
  const { id, title } = await item("Undo focus", [collection.id]);
  await page.goto(`/items/${id}`);
  await waitForHydration(page);
  const actions = page.getByRole("button", { name: "More Item actions" });
  const choose = async (action: string) => {
    await actions.click();
    await page.getByRole("menuitem", { name: action }).press("Enter");
  };
  const undo = page.getByRole("button", { name: "Undo", exact: true });
  await choose("Archive");
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Archive", exact: true })
    .press("Enter");
  await expect(actions).toBeFocused();
  await undo.press("Enter");
  await expect(
    page.getByText("Item unarchived", { exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: title, exact: true })
  ).toBeFocused();
  await expect(undo).toHaveCount(0);
  // Trash leaves for the list, where the restored Item returns.
  await choose("Move to Trash");
  const list = page.getByRole("heading", { name: "All Items", exact: true });
  await expect(list).toBeFocused();
  await undo.press("Enter");
  await expect(page.getByText("Item restored", { exact: true })).toBeVisible();
  await expect(list).toBeFocused();
});
