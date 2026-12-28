import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import { test } from "./fixtures/browser";
import { editItem } from "./fixtures/item-page";
import { ownerClient } from "./fixtures/owner-client";

// What the owner typed, and where the keyboard is, survive a reload, a lost
// session, an Item removed elsewhere and a control that disappears.

const newItemButton = (page: Page) =>
  page
    .getByRole("navigation", { name: "Library navigation" })
    .getByRole("button", { name: "New Item", exact: true });

// New Item is enabled once hydration ends.
const waitForHydration = async (page: Page) => {
  await expect(newItemButton(page)).toBeEnabled();
};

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
  return {
    owner,
    suffix,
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

test("a reload asks before it drops a New Item draft", async ({
  page,
  context,
  baseURL,
}) => {
  await setUp(context, baseURL);
  const asked: string[] = [];
  page.on("dialog", (dialog) => {
    asked.push(dialog.type());
    void dialog.accept();
  });
  const dialog = page.getByRole("dialog", { name: "New Item" });
  const content = dialog.getByRole("textbox", { name: "Content", exact: true });
  await page.goto("/");
  await waitForHydration(page);
  await newItemButton(page).click();
  await expect(content).toBeVisible();
  await page.reload();
  expect(asked).toEqual([]);

  await waitForHydration(page);
  await newItemButton(page).click();
  await content.fill("Not saved yet");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  // The draft is kept for later, so it is still at risk while closed.
  await page.reload();
  expect(asked).toEqual(["beforeunload"]);
});

test("a session that ended says so and keeps the edits until the owner signs in", async ({
  page,
  context,
  baseURL,
}) => {
  const { owner, item } = await setUp(context, baseURL);
  const { id } = await item("Signed out");
  const cookies = await context.cookies();

  await page.goto(`/items/${id}`);
  await editItem(page);
  await context.clearCookies();
  const title = `Kept ${crypto.randomUUID()}`;
  await page.getByLabel("Title", { exact: true }).fill(title);
  await expect(page.getByRole("alert")).toContainText(
    "Sign in again in another tab, then retry."
  );
  await context.addCookies(cookies);
  await page.getByRole("button", { name: "Retry and finish" }).click();
  await expect(page.getByRole("heading", { name: title })).toBeFocused();
  const saved = await owner.items.detail({ id });
  expect(saved.title).toBe(title);

  await newItemButton(page).click();
  const dialog = page.getByRole("dialog", { name: "New Item" });
  await dialog
    .getByRole("textbox", { name: "Content", exact: true })
    .fill("Written before the session ended");
  await context.clearCookies();
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog.getByRole("alert")).toContainText(
    "Your draft is still here. Sign in again in another tab, then retry."
  );
  await context.addCookies(cookies);
  await dialog.getByRole("button", { name: "Retry save" }).click();
  await expect(page.getByText("Item saved")).toBeVisible();
});

test("editing an Item that was removed elsewhere explains it and leads out", async ({
  page,
  context,
  baseURL,
}) => {
  const { owner, item } = await setUp(context, baseURL);
  const removed = await item("Removed elsewhere");
  await page.goto(`/items/${removed.id}`);
  await editItem(page);
  await owner.items.trashMany({ ids: [removed.id] });
  await page.getByLabel("Title", { exact: true }).fill("Too late");
  await expect(page.getByRole("alert")).toContainText(
    "This Item was moved to Trash or deleted"
  );
  await page.getByRole("button", { name: "Discard edits and leave" }).click();
  await expect(page).toHaveURL(new RegExp(`/trash/${removed.id}`, "u"));
  await expect(
    page.getByRole("heading", { name: removed.title }).first()
  ).toBeVisible();
});

test("the question about leaving takes the focus and gives it back", async ({
  page,
  context,
  baseURL,
}) => {
  const { owner, suffix } = await setUp(context, baseURL);
  const { id } = await owner.items.capture({
    title: `Long ${suffix}`,
    content: {
      kind: "text",
      text: Array.from({ length: 80 }, (_, line) => `Line ${line}`).join(
        "\n\n"
      ),
    },
    collectionIds: [],
  });
  await page.goto(`/items/${id}`);
  await editItem(page);
  await page.getByLabel("Title", { exact: true }).fill("");
  await expect(page.getByText("Enter a title.")).toBeVisible();
  await page
    .getByRole("textbox", { name: "Content", exact: true })
    .locator("p")
    .last()
    .scrollIntoViewIfNeeded();
  // The message stays in sight above the scrolled fields.
  await expect(page.getByLabel("Title", { exact: true })).not.toBeInViewport();
  await expect(page.getByText("Enter a title.")).toBeInViewport();
  const inbox = page
    .getByRole("navigation", { name: "Library navigation" })
    .getByRole("link", { name: "Inbox" });
  await inbox.click();
  const stay = page.getByRole("button", { name: "Stay here" });
  await expect(stay).toBeFocused();
  await expect(stay).toBeInViewport();
  await page.keyboard.press("Enter");
  await expect(stay).toHaveCount(0);
  await expect(inbox).toBeFocused();
});

test("removing an Item or a Collection keeps the focus on the page", async ({
  page,
  context,
  baseURL,
}) => {
  const { owner, suffix, item } = await setUp(context, baseURL);
  const space = await owner.collections.create({
    name: `Focus ${suffix}`,
    parentId: null,
  });
  const child = await owner.collections.create({
    name: `Child ${suffix}`,
    parentId: space.id,
  });
  const entry = await item("Trashed", [space.id]);
  const selected = await item("Selected", [space.id]);
  const filed = await item("Filed");
  await item("Still in Inbox");

  await page.goto(`/collections/${space.id}`);
  await waitForHydration(page);
  const heading = page.getByRole("heading", { level: 1, name: space.name });
  await page
    .getByRole("button", { name: `Actions for ${entry.title}`, exact: true })
    .click();
  await page.getByRole("menuitem", { name: "Move to Trash" }).click();
  await expect(
    page.getByRole("link", { name: entry.title, exact: true })
  ).toHaveCount(0);
  await expect(heading).toBeFocused();

  await page
    .getByRole("checkbox", { name: `Select ${selected.title}` })
    .click();
  await page.getByRole("button", { name: "Clear selection" }).click();
  await expect(heading).toBeFocused();

  await page.getByRole("button", { name: `Actions for ${child.name}` }).click();
  await page.getByRole("menuitem", { name: /Delete/u }).click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Delete Collection" })
    .click();
  await expect(
    page.getByRole("link", { name: child.name, exact: true })
  ).toHaveCount(0);
  await expect(heading).toBeFocused();

  await page.goto(`/inbox?item=${filed.id}`);
  await waitForHydration(page);
  await page
    .getByRole("article", { name: filed.title })
    .getByRole("button", { name: "Add to Collection" })
    .click();
  await page
    .getByRole("option")
    .filter({ hasText: space.name })
    .first()
    .click();
  await page.getByRole("button", { name: `Add to ${space.name}` }).click();
  await expect(page.getByRole("article", { name: filed.title })).toHaveCount(0);
  await expect(
    page
      .getByRole("listbox", { name: "Inbox Items" })
      .getByRole("option", { selected: true })
  ).toBeFocused();
});

test("emptying the last page of a Collection shows the page before it", async ({
  page,
  context,
  baseURL,
}) => {
  const { owner, suffix, item } = await setUp(context, baseURL);
  const { id } = await owner.collections.create({
    name: `Pages ${suffix}`,
    parentId: null,
  });
  await Promise.all(
    Array.from(
      { length: 25 },
      async (_, index) => await item(`P${index}`, [id])
    )
  );
  await page.goto(`/collections/${id}?page=1`);
  await waitForHydration(page);
  await page.getByRole("button", { name: /^Actions for P/u }).click();
  await page.getByRole("menuitem", { name: "Move to Trash" }).click();
  await expect(page).toHaveURL(new RegExp(`/collections/${id}$`, "u"));
  await expect(
    page.getByRole("list", { name: "Collection Items" }).getByRole("listitem")
  ).toHaveCount(24);
});

test("Trash stays readable on a phone", async ({ page, context, baseURL }) => {
  const { owner, item } = await setUp(context, baseURL);
  const entry = await item("Readable title in Trash");
  await owner.items.trashMany({ ids: [entry.id] });
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/trash");
  const title = page
    .getByRole("link", { name: entry.title, exact: true })
    .getByText(entry.title)
    .last();
  await expect(title).toBeVisible();
  const box = await title.boundingBox();
  // Narrower than this, a title breaks inside its words.
  expect(box?.width).toBeGreaterThan(110);
});
