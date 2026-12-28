import { AxeBuilder } from "@axe-core/playwright";
import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import { test } from "./fixtures/browser";
import { openMemberships } from "./fixtures/item-page";
import { ownerClient } from "./fixtures/owner-client";

const openAction = async (page: Page, name: string) => {
  await page.getByRole("button", { name: "Collection actions" }).click();
  await page.getByRole("menuitem", { name, exact: true }).click();
};

const openGuidance = async (page: Page) => {
  await openAction(page, "Collection guidance");
  return page.getByRole("dialog", { name: "Collection guidance" });
};

test("owner organizes a collection tree with stable links and validated edits", async ({
  page,
  context,
  baseURL,
}) => {
  test.skip(
    process.env.PRIVATE_ACCESS_TEST_DATABASE !== "1",
    "Requires the isolated owner fixture from the PostgreSQL integration test"
  );
  test.setTimeout(60_000);
  const owner = await ownerClient(context, baseURL);
  const reference = await owner.items.capture({
    title: `Notes reference ${crypto.randomUUID()}`,
    content: { kind: "text", text: "An example for Collection guidance." },
    collectionIds: [],
    itemType: "Reference",
  });
  const space = `Browser ${crypto.randomUUID()}`;
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Spaces", exact: true })
  ).toBeVisible();
  const libraryNavigation = page.getByRole("navigation", {
    name: "Library navigation",
  });
  await expect(
    libraryNavigation.getByRole("link", { name: "Library", exact: true })
  ).toHaveAttribute("aria-current", "page");
  const spaces = page.getByRole("list", { name: "Spaces" });
  await expect(
    spaces.getByRole("link", { name: "Design", exact: true })
  ).toBeVisible();
  await expect(
    spaces.getByRole("link", { name: "AI & Workflows", exact: true })
  ).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole("button", { name: "New Space" })).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth
    )
  ).toBe(true);
  const libraryAccessibility = await new AxeBuilder({ page }).analyze();
  expect(libraryAccessibility.violations).toEqual([]);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.getByRole("button", { name: "New Space" }).click();
  await page.getByLabel("Name", { exact: true }).fill("   ");
  await page.getByRole("button", { name: "Create Space", exact: true }).click();
  await expect(page.getByRole("alert")).toHaveText("Enter a name.");
  await expect(page.getByLabel("Name", { exact: true })).toHaveAttribute(
    "aria-invalid",
    "true"
  );
  await page.getByLabel("Name", { exact: true }).fill("Design");
  await expect(
    page.getByRole("button", { name: "Create Space" })
  ).toBeDisabled();
  await expect(page.getByRole("alert")).toContainText("Design already exists");
  await page.getByLabel("Name", { exact: true }).fill(`  ${space}  `);
  await expect(page.getByRole("alert")).toHaveCount(0);
  await page.getByLabel("Name", { exact: true }).press("Enter");
  await expect(
    page.getByRole("heading", { name: space, exact: true })
  ).toBeVisible();
  const spaceURL = page.url();
  const spaceId = new URL(spaceURL).pathname.split("/").at(-1);
  if (spaceId === undefined) {
    throw new Error("The new Space has no Collection ID.");
  }
  await Promise.all(
    ["First", "Second", "Third", "Zebra"].map(
      async (name) =>
        await owner.collections.create({ name, parentId: spaceId })
    )
  );
  await page.reload();
  // The server-rendered Pin button is enabled before hydration.
  await expect(
    page
      .getByRole("navigation", { name: "Library navigation" })
      .getByRole("button", { name: "New Item", exact: true })
  ).toBeEnabled({
    timeout: 15_000,
  });
  await expect(
    page.getByRole("button", { name: "Pin", exact: true })
  ).toBeEnabled();
  await page.getByRole("button", { name: "Pin", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Pinned", exact: true })
  ).toBeVisible();
  await expect(
    page
      .getByRole("navigation", { name: "Pinned", exact: true })
      .getByRole("link", { name: `Open pinned ${space}` })
  ).toBeVisible();

  await page.getByRole("button", { name: "New Collection" }).first().click();
  const parents = page.getByRole("tree", { name: "Create inside" });
  await expect(
    parents.getByRole("treeitem", { name: space, exact: true })
  ).toHaveAttribute("aria-selected", "true");
  await page.getByLabel("Name", { exact: true }).fill("Navigation");
  await expect(
    parents.getByRole("treeitem", { name: "Navigation", exact: true })
  ).toHaveAttribute("aria-disabled", "true");
  await expect(
    parents.getByRole("treeitem", { name: "Zebra", exact: true })
  ).toHaveCount(0);
  await parents
    .getByRole("treeitem", { name: "Show 1 more", exact: true })
    .press("Enter");
  await expect(
    parents.getByRole("treeitem", { name: "Zebra", exact: true })
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Create Collection", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Navigation", exact: true })
  ).toBeVisible();
  const childURL = page.url();
  const openPages = page.getByRole("navigation", {
    name: "Open pages",
  });
  await expect(
    openPages.getByRole("button", { name: "Close Navigation page" })
  ).toBeVisible();
  await openPages
    .getByRole("button", { name: "Close Navigation page" })
    .click();
  await expect(page).toHaveURL(spaceURL);
  await page.getByRole("button", { name: /open pages?$/u }).click();
  const pages = page.getByRole("dialog", { name: "Pages", exact: true });
  await pages.getByRole("button", { name: "Recently closed" }).click();
  await pages.getByRole("link", { name: /^Navigation/u }).click();
  await expect(page).toHaveURL(childURL);

  await openAction(page, "Move to");
  // The integration fixture has a Navigation Collection under Design.
  await page
    .getByRole("searchbox", { name: "Choose a destination" })
    .fill("Design");
  const destination = page.getByRole("tree", { name: "Choose a destination" });
  await destination
    .getByRole("treeitem", { name: "Design", exact: true })
    .press("Enter");
  await expect(
    page.getByRole("button", { name: "Move Collection", exact: true })
  ).toBeDisabled();
  await expect(page.getByRole("alert")).toContainText(
    "Navigation already exists in Design"
  );
  await page.getByRole("button", { name: "Cancel" }).click();
  await page.getByRole("button", { name: "New Collection" }).first().click();
  await page.getByLabel("Name", { exact: true }).fill("Breadcrumbs");
  await page
    .getByRole("button", { name: "Create Collection", exact: true })
    .click();

  await expect(
    page.getByRole("heading", { name: "Breadcrumbs", exact: true })
  ).toBeVisible();
  const breadcrumbURL = page.url();
  await expect(
    page.getByRole("region", { name: "Items", exact: true })
  ).toContainText("No Items in Breadcrumbs yet");
  // A Collection without child Collections shows no Collections section.
  await expect(
    page.getByRole("region", { name: "Collections", exact: true })
  ).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth
    )
  ).toBe(true);
  const collectionAccessibility = await new AxeBuilder({ page }).analyze();
  expect(collectionAccessibility.violations).toEqual([]);
  await page.setViewportSize({ width: 1280, height: 720 });
  const guidance = await openGuidance(page);
  await expect(guidance.getByText("No guidance yet")).toBeVisible();
  await guidance
    .getByRole("button", { name: /^(?:Add|Edit) guidance$/u })
    .press("Enter");
  await expect(page.getByLabel("Purpose", { exact: true })).toBeFocused();
  await page.keyboard.insertText("Find reusable breadcrumb patterns");
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Description", { exact: true })).toBeFocused();
  await page.keyboard.insertText("Navigation reference");
  const notes = page.getByRole("textbox", { name: "Notes", exact: true });
  await notes.click();
  await page.getByRole("button", { name: "Bold", exact: true }).click();
  await page.keyboard.insertText("Prefer keyboard-accessible examples.");
  await page.keyboard.press("Enter");
  await page.keyboard.insertText("Include narrow layouts.");
  await guidance.getByRole("button", { name: "Link Item" }).click();
  await page
    .getByRole("combobox", { name: "Find an Item" })
    .fill(reference.title);
  // The first match is ready for Enter.
  await expect(
    page.getByRole("option", { name: reference.title, exact: true })
  ).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("Enter");
  await expect(
    guidance.getByRole("link", { name: reference.title })
  ).toBeVisible();
  await expect(guidance.getByRole("status")).toContainText("Saved");
  const guidanceAccessibility = await new AxeBuilder({ page }).analyze();
  expect(guidanceAccessibility.violations).toEqual([]);
  await guidance
    .getByRole("button", { name: "Done", exact: true })
    .press("Enter");
  await expect(
    guidance.getByText("Find reusable breadcrumb patterns")
  ).toBeVisible();
  await page.goto(spaceURL);
  await page.goto(breadcrumbURL);
  await openGuidance(page);
  await expect(guidance.getByText("Navigation reference")).toBeVisible();
  await expect(
    guidance.locator("strong").getByText("Prefer keyboard-accessible examples.")
  ).toBeVisible();
  await expect(
    guidance.getByRole("link", { name: reference.title })
  ).toHaveAttribute("href", `/items/${reference.id}`);
  await expect(guidance.getByText(/Created by you on /u)).toBeVisible();
  await guidance
    .getByRole("button", { name: /^(?:Add|Edit) guidance$/u })
    .press("Enter");
  await expect(page.getByLabel("Purpose", { exact: true })).toHaveValue(
    "Find reusable breadcrumb patterns"
  );
  await page
    .getByLabel("Purpose", { exact: true })
    .fill("Find accessible navigation patterns");
  await guidance
    .getByRole("button", { name: "Done", exact: true })
    .press("Enter");
  await expect(
    guidance.getByText("Find accessible navigation patterns")
  ).toBeVisible();
  await page.reload();
  await openGuidance(page);
  await expect(
    guidance.getByText("Find accessible navigation patterns")
  ).toBeVisible();
  // Hold the first real autosave while the owner makes another edit.
  const releaseAutosave = Promise.withResolvers<undefined>();
  const autosaveStarted = Promise.withResolvers<undefined>();
  await page.route(
    "**/api/rpc/collections/updateGuidance",
    async (route) => {
      autosaveStarted.resolve(undefined);
      await releaseAutosave.promise;
      await route.continue();
    },
    { times: 1 }
  );
  await guidance
    .getByRole("button", { name: /^(?:Add|Edit) guidance$/u })
    .press("Enter");
  await page.getByLabel("Description", { exact: true }).fill("First edit");
  try {
    await autosaveStarted.promise;
    await page
      .getByLabel("Description", { exact: true })
      .fill("Latest navigation reference");
    await page.keyboard.press("Escape");
    await expect(guidance).toBeVisible();
    await expect(page).toHaveURL(breadcrumbURL);
    await guidance
      .getByRole("button", { name: "Done", exact: true })
      .press("Enter");
  } finally {
    releaseAutosave.resolve(undefined);
  }
  await expect(guidance.getByText("Latest navigation reference")).toBeVisible();
  const stalePage = await context.newPage();
  await stalePage.goto(breadcrumbURL);
  const staleGuidance = await openGuidance(stalePage);
  await staleGuidance.getByRole("button", { name: "Edit guidance" }).click();
  await page.bringToFront();
  await guidance
    .getByRole("button", { name: /^(?:Add|Edit) guidance$/u })
    .press("Enter");
  await page
    .getByRole("textbox", { name: "Notes", exact: true })
    .fill("Latest saved notes");
  await guidance
    .getByRole("button", { name: "Done", exact: true })
    .press("Enter");
  await expect(guidance.getByText("Latest saved notes")).toBeVisible();
  await stalePage.bringToFront();
  await stalePage
    .getByRole("textbox", { name: "Notes", exact: true })
    .fill("Stale draft");
  await expect(staleGuidance.getByRole("alert")).toHaveText(
    "Guidance changed in another session. Your edits have not been saved."
  );
  await expect(
    stalePage.getByRole("textbox", { name: "Notes", exact: true })
  ).toHaveText("Stale draft");
  const discard = staleGuidance.getByRole("button", {
    name: "Discard edits and reload",
  });
  await expect(discard).toBeEnabled();
  await discard.press("Enter");
  await expect(staleGuidance.getByText("Latest saved notes")).toBeVisible();
  await stalePage.close();
  await page.bringToFront();
  await page.goto(spaceURL);
  await openAction(page, "Rename");
  const rename = page.getByRole("dialog", { name: "Rename Collection" });
  const name = rename.getByLabel("Collection name");
  await expect(name).toHaveValue(space);
  await name.fill("   ");
  await rename.getByRole("button", { name: "Save name" }).click();
  await expect(rename.getByRole("alert")).toHaveText("Enter a name.");
  await name.fill("Design");
  await expect(
    rename.getByRole("button", { name: "Save name" })
  ).toBeDisabled();
  await expect(rename.getByRole("alert")).toContainText(
    "Design already exists"
  );
  await name.fill(`${space} renamed`);
  await rename.getByRole("button", { name: "Save name" }).click();
  await expect(
    page.getByRole("heading", { name: `${space} renamed`, exact: true })
  ).toBeVisible();
  await openAction(page, "Move to");
  const move = page.getByRole("dialog", { name: "Rename and move" });
  // The moving Collection is visible for context and cannot be selected.
  await expect(
    move.getByRole("treeitem", {
      name: `${space} renamed`,
      exact: true,
    })
  ).toBeDisabled();
  await move
    .getByRole("searchbox", { name: "Choose a destination" })
    .fill("Engineering");
  const engineering = move.getByRole("treeitem", {
    name: "Engineering",
    exact: true,
  });
  await engineering.focus();
  await engineering.press("Enter");
  await expect(engineering).toHaveAttribute("aria-selected", "true");
  await move.getByLabel("Collection name").fill(`${space} moved`);
  await move.getByRole("button", { name: "Move & rename" }).click();
  await expect(move).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: `${space} moved`, exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Pinned", exact: true })
  ).toBeVisible();
  await expect(
    page
      .getByRole("navigation", { name: "breadcrumb" })
      .getByRole("link", { name: "Engineering" })
  ).toBeVisible();
  await page.reload();
  await expect(page).toHaveURL(spaceURL);
  await expect(
    page.getByRole("button", { name: "Pinned", exact: true })
  ).toBeVisible();
  await page.getByRole("button", { name: "Pinned", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Pin", exact: true })
  ).toBeVisible();
  await expect(
    page
      .getByRole("navigation", { name: "breadcrumb" })
      .getByRole("link", { name: "Engineering" })
  ).toBeVisible();
  await page.getByRole("link", { name: "Navigation", exact: true }).click();
  await expect(page).toHaveURL(childURL);
  await expect(
    page.getByRole("heading", { name: "Navigation", exact: true })
  ).toBeVisible();
  const accessibility = await new AxeBuilder({ page }).analyze();
  expect(accessibility.violations).toEqual([]);
});

test("owner moves selected Items, adds a Membership from the Item menu and undoes Move to Trash", async ({
  page,
  context,
  baseURL,
}) => {
  test.skip(
    process.env.PRIVATE_ACCESS_TEST_DATABASE !== "1",
    "Requires the isolated owner fixture from the PostgreSQL integration test"
  );
  const owner = await ownerClient(context, baseURL);
  const suffix = crypto.randomUUID().slice(0, 8);
  const space = await owner.collections.create({
    name: `Selection ${suffix}`,
    parentId: null,
  });
  const [source, target] = await Promise.all(
    ["Source", "Target"].map(
      async (name) =>
        await owner.collections.create({ name, parentId: space.id })
    )
  );
  if (!source || !target) {
    throw new Error("Missing test Collections.");
  }
  await owner.collections.setDefaultView({
    id: source.id,
    defaultView: "list",
  });
  const capture = async (title: string) =>
    await owner.items.capture({
      title,
      content: { kind: "text", text: `${title} Content` },
      collectionIds: [source.id],
    });
  const targetOption = new RegExp(`Selection ${suffix} › Target$`, "u");
  const first = await capture(`First ${suffix}`);
  const second = await capture(`Second ${suffix}`);
  const third = await capture(`Third ${suffix}`);
  await page.goto(`/collections/${source.id}`);
  const items = page.getByRole("list", { name: "Collection Items" });
  await expect(items.getByRole("link", { name: third.title })).toBeVisible();

  // The corner checkbox starts selection; a card click then toggles it.
  await page.getByRole("checkbox", { name: `Select ${first.title}` }).click();
  const bar = page.getByRole("toolbar", { name: "Selected Items" });
  await expect(bar.getByText("1 selected")).toBeVisible();
  await expect(
    bar.getByRole("button", { name: "Select all 3 in Source" })
  ).toBeVisible();
  await items.getByRole("link", { name: second.title }).click();
  await expect(page).not.toHaveURL(/item=/u);
  await expect(bar.getByText("2 selected")).toBeVisible();
  await bar.getByRole("button", { name: "Move to…" }).click();
  await page
    .getByRole("combobox", { name: "Move to" })
    .fill(`Selection ${suffix} / Target`);
  await page.getByRole("option", { name: targetOption }).click();
  await expect(page.getByText("Moved 2 Items to Target")).toBeVisible();
  await expect(bar).toHaveCount(0);
  await expect(items.getByRole("link", { name: first.title })).toHaveCount(0);
  await expect(items.getByRole("link", { name: second.title })).toHaveCount(0);
  const moved = await owner.collections.listItems({ id: target.id, page: 0 });
  expect(new Set(moved.items.map(({ id }) => id))).toEqual(
    new Set([first.id, second.id])
  );
  // A failed Undo is offered again; a successful one takes its toast away.
  const undoMove = page.getByRole("button", { name: "Undo move to Target" });
  await page.route(
    "**/api/rpc/collections/undoMoveItems",
    async (route) => {
      await route.abort("failed");
    },
    { times: 1 }
  );
  await undoMove.click();
  await expect(
    page.getByText("Unable to undo the move. Try again.")
  ).toBeVisible();
  await expect(undoMove).toHaveCount(1);
  await undoMove.click();
  await expect(page.getByText("Move undone")).toBeVisible();
  await expect(page.getByText("Unable to undo the move")).toHaveCount(0);
  await expect(undoMove).toHaveCount(0);
  await expect(items.getByRole("link", { name: first.title })).toBeVisible();

  // Item menu: Add to Collection lists Memberships by full path.
  await page
    .getByRole("button", { name: `Actions for ${third.title}` })
    .click();
  await page.getByRole("menuitem", { name: "Manage memberships" }).click();
  await page.getByRole("menuitem", { name: "Add to Collection…" }).click();
  const current = page.getByRole("option", {
    name: new RegExp(`Selection ${suffix} › Source\\s*(?:here|Added)$`, "u"),
  });
  await expect(current).toBeDisabled();
  await expect(current).toContainText("Added");
  await page.getByRole("option", { name: targetOption }).click();
  await expect(
    page.getByRole("option", {
      name: `Selection ${suffix} › Target Added`,
      exact: true,
    })
  ).toBeDisabled();
  const detail = await owner.items.detail({ id: third.id });
  expect(
    new Set(detail.memberships.map(({ collectionId }) => collectionId))
  ).toEqual(new Set([source.id, target.id]));
  await page.keyboard.press("Escape");

  // Move to Trash says it can be undone, and Undo restores the Item.
  await page.getByRole("checkbox", { name: `Select ${third.title}` }).click();
  await bar.getByRole("button", { name: "Move to Trash" }).click();
  await expect(page.getByText("Moved 1 Item to Trash")).toBeVisible();
  await expect(page.getByText("You can undo this.")).toBeVisible();
  await expect(items.getByRole("link", { name: third.title })).toHaveCount(0);
  const restore = page.getByRole("button", {
    name: "Undo moving 1 Item to Trash",
  });
  await restore.click();
  await expect(page.getByText("Restored 1 Item")).toBeVisible();
  await expect(restore).toHaveCount(0);
  await expect(items.getByRole("link", { name: third.title })).toBeVisible();
  const restored = await owner.items.detail({ id: third.id });
  expect(restored.lifecycle).toBe("active");
});

test("Undo takes back only the Tags and Memberships the action added or removed", async ({
  page,
  context,
  baseURL,
}) => {
  test.skip(
    process.env.PRIVATE_ACCESS_TEST_DATABASE !== "1",
    "Requires the isolated owner fixture from the PostgreSQL integration test"
  );
  const owner = await ownerClient(context, baseURL);
  const suffix = crypto.randomUUID().slice(0, 8);
  const space = await owner.collections.create({
    name: `Undo ${suffix}`,
    parentId: null,
  });
  const [source, target] = await Promise.all(
    ["Source", "Target"].map(
      async (name) =>
        await owner.collections.create({ name, parentId: space.id })
    )
  );
  if (!source || !target) {
    throw new Error("Missing test Collections.");
  }
  const capture = async (
    title: string,
    collectionIds: string[],
    tags: string[]
  ) =>
    await owner.items.capture({
      title: `${title} ${suffix}`,
      content: { kind: "text", text: `${title} Content` },
      collectionIds,
      tags,
    });
  const tagged = await capture("Tagged", [source.id, target.id], ["old"]);
  const plain = await capture("Plain", [source.id], []);
  const state = async ({ id }: { id: string }) => {
    const { tags, memberships } = await owner.items.detail({ id });
    return {
      tags,
      collections: memberships.map(({ collectionId }) => collectionId),
    };
  };
  const taggedBefore = await state(tagged);
  const plainBefore = await state(plain);
  const bar = page.getByRole("toolbar", { name: "Selected Items" });
  const selectBoth = async () => {
    await page
      .getByRole("checkbox", { name: `Select ${tagged.title}` })
      .click();
    await page
      .getByRole("list", { name: "Collection Items" })
      .getByRole("link", { name: plain.title })
      .click();
    await expect(bar.getByText("2 selected")).toBeVisible();
  };
  await page.goto(`/collections/${source.id}`);

  await selectBoth();
  await bar.getByRole("button", { name: "Tag", exact: true }).click();
  const tags = page.getByLabel("Add Tags");
  await tags.fill("old, new");
  await tags.press("Enter");
  await expect(page.getByText("Tagged 2 Items")).toBeVisible();
  const taggedAfter = await state(tagged);
  expect(taggedAfter.tags).toEqual(["old", "new"]);
  await page.getByRole("button", { name: "Undo Tags on 2 Items" }).click();
  await expect(page.getByText("Tags removed from 2 Items")).toBeVisible();
  expect(await state(tagged)).toEqual(taggedBefore);
  expect(await state(plain)).toEqual(plainBefore);

  await selectBoth();
  await bar.getByRole("button", { name: "Add to Collection" }).click();
  await page
    .getByRole("combobox", { name: "Add to Collection" })
    .fill(`Undo ${suffix} / Target`);
  await page
    .getByRole("option", { name: new RegExp(`Undo ${suffix} › Target$`, "u") })
    .click();
  await expect(page.getByText("Added 2 Items to Target")).toBeVisible();
  const plainAfter = await state(plain);
  expect(new Set(plainAfter.collections)).toEqual(
    new Set([source.id, target.id])
  );
  await page.getByRole("button", { name: "Undo add to Target" }).click();
  await expect(page.getByText("Removed 1 Item from Target")).toBeVisible();
  expect(await state(tagged)).toEqual(taggedBefore);
  expect(await state(plain)).toEqual(plainBefore);

  await page.goto(`/items/${tagged.id}`);
  const memberships = await openMemberships(page);
  const removeTarget = memberships.getByRole("button", {
    name: `Remove from Collection: ${space.name} / Target`,
  });
  await removeTarget.click();
  await expect(removeTarget).toHaveCount(0);
  await page.getByRole("button", { name: "Undo removal from Target" }).click();
  await expect(removeTarget).toBeVisible();
  expect(await state(tagged)).toEqual(taggedBefore);
});

test("Collection guidance saves when it is closed or left right after typing", async ({
  page,
  context,
  baseURL,
}) => {
  test.skip(
    process.env.PRIVATE_ACCESS_TEST_DATABASE !== "1",
    "Requires the isolated owner fixture from the PostgreSQL integration test"
  );
  const owner = await ownerClient(context, baseURL);
  const name = `Guidance ${crypto.randomUUID().slice(0, 8)}`;
  const { id } = await owner.collections.create({ name, parentId: null });
  await page.goto("/");
  await expect(
    page
      .getByRole("navigation", { name: "Library navigation" })
      .getByRole("button", { name: "New Item", exact: true })
  ).toBeEnabled();
  await page
    .getByRole("main")
    .getByRole("link", { name, exact: true })
    .first()
    .click();
  await expect(page).toHaveURL(new RegExp(id, "u"));
  const guidance = await openGuidance(page);
  await guidance.getByRole("button", { name: "Add guidance" }).click();
  await guidance.getByLabel("Purpose", { exact: true }).fill("Closed at once");
  await page.keyboard.press("Escape");
  await expect(
    guidance.getByRole("button", { name: "Edit guidance" })
  ).toBeVisible();
  await expect(guidance.getByText("Closed at once")).toBeVisible();

  await guidance.getByRole("button", { name: "Edit guidance" }).click();
  await guidance
    .getByLabel("Description", { exact: true })
    .fill("Left at once");
  await page.goBack();
  // Back changes the address before the save it waits for is done.
  await expect(
    page.getByRole("heading", { name: "Library", exact: true })
  ).toBeVisible();
  const saved = await owner.collections.getGuidance({ id });
  expect(saved).toMatchObject({
    purpose: "Closed at once",
    description: "Left at once",
  });
});

test("a Collection list fits a narrow screen", async ({
  page,
  context,
  baseURL,
}) => {
  test.skip(
    process.env.PRIVATE_ACCESS_TEST_DATABASE !== "1",
    "Requires the isolated owner fixture from the PostgreSQL integration test"
  );
  const owner = await ownerClient(context, baseURL);
  const space = await owner.collections.create({
    name: `Narrow ${crypto.randomUUID().slice(0, 8)}`,
    parentId: null,
  });
  await owner.collections.setDefaultView({
    id: space.id,
    defaultView: "list",
  });
  await owner.items.capture({
    title: "An Item with a title that is longer than a narrow screen",
    content: { kind: "text", text: "Narrow" },
    collectionIds: [space.id],
  });
  await page.setViewportSize({ width: 375, height: 740 });
  await page.goto(`/collections/${space.id}`);
  await expect(
    page.getByRole("list", { name: "Collection Items" }).getByRole("link")
  ).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth)
  ).toBeLessThanOrEqual(375);
});
