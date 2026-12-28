import { execFileSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import nodePath from "node:path";
import { fileURLToPath } from "node:url";

import { AxeBuilder } from "@axe-core/playwright";
import { expect } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";
import {
  Uint8ArrayReader,
  Uint8ArrayWriter,
  ZipReader,
  ZipWriter,
} from "@zip.js/zip.js";
import { z } from "zod";

import { openFromAccountMenu } from "./fixtures/account-menu";
import { test } from "./fixtures/browser";
import { settleEditorFocus } from "./fixtures/editor-focus";
import {
  archiveItem,
  inspector,
  addMembership,
  findMembershipTarget,
  openMemberships,
  openInspectorTab,
  openRelationships,
  moveToTrash,
} from "./fixtures/item-page";
import { ownerClient } from "./fixtures/owner-client";
import { loadEveryRow, revealRow } from "./fixtures/workbench-list";

// Collection cards open the Item modal; "Open as page" reaches the Item page.
const openItemPageFromModal = async (page: Page, title: string) => {
  await page
    .getByRole("dialog", { name: title })
    .getByRole("link", { name: "Open as page" })
    .click();
  await expect(
    page.getByRole("heading", { level: 1, name: title, exact: true })
  ).toBeVisible();
};
// Inbox rows are listbox options; the selected Item's pane links to its page.
const inboxEntry = (page: Page, title: string) =>
  page
    .getByRole("listbox", { name: "Inbox Items" })
    .getByRole("option")
    .filter({ hasText: title });
const openFromInbox = async (page: Page, title: string) => {
  await revealRow(inboxEntry(page, title));
  await inboxEntry(page, title).click();
  await page
    .getByRole("article", { name: title })
    .getByRole("link", { name: "Open", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { level: 1, name: title, exact: true })
  ).toBeVisible();
};
// Collection pages show four child Collections until "View all" is chosen.
const revealCollections = async (page: Page) => {
  const viewAll = page.getByRole("button", { name: /^View all/u });
  if ((await viewAll.count()) > 0) {
    await viewAll.click();
  }
};
const samePath = (expected: string) => (url: URL) =>
  url.pathname === new URL(expected, url).pathname;

test.beforeEach(async ({ page, context, baseURL }) => {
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
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Library" })).toBeVisible();
  // Enabled once the page hydrates; a cold dev server compiling modules for
  // parallel workers can take longer than the default 5s.
  await expect(
    page
      .getByRole("navigation", { name: "Library navigation" })
      .getByRole("button", { name: "New Item", exact: true })
  ).toBeEnabled({
    timeout: 20_000,
  });
});

// Tiptap's focus command refocuses the editor on the next animation frame.
// Let that settle before moving focus elsewhere, or a slow frame steals it
// back: typed text lands in Content, or an opening popover dismisses itself.
// Block insertion, block moves and history live in the toolbar's Insert,
// Block actions and More actions menus.
const toolbarMenu = async (
  scope: Locator,
  menu: "Insert" | "Block actions" | "More actions",
  item: string,
  { keyboard = false }: { keyboard?: boolean } = {}
) => {
  const trigger = scope.getByRole("button", { name: menu, exact: true });
  await (keyboard ? trigger.press("Enter") : trigger.click());
  const entry = scope.page().getByRole("menuitem", { name: item, exact: true });
  await (keyboard ? entry.press("Enter") : entry.click());
};

const fillTitleAfterEditor = async (
  page: Page,
  dialog: Locator,
  title: string
) => {
  await settleEditorFocus(page);
  const input = dialog.getByLabel("Title", { exact: true });
  await input.fill(title);
  await expect(input).toHaveValue(title);
};

const paste = async (page: Page, value: string) => {
  await page.evaluate(async (text) => {
    await navigator.clipboard.writeText(text);
  }, value);
  await page.keyboard.press("ControlOrMeta+V");
};

// Quick drafts (one link, text, code, image or file) have no toolbar; the grow
// line turns them into a full document. It appends a blank paragraph, which
// Backspace removes again so the blocks stay as they were.
const showToolbar = async (dialog: Locator) => {
  const toolbar = dialog.getByRole("group", {
    name: "Content toolbar",
    exact: true,
  });
  const content = dialog.getByLabel("Content", { exact: true });
  await expect(content).toBeVisible();
  if ((await toolbar.count()) === 0) {
    const blocks = content.locator(":scope > *");
    const count = await blocks.count();
    await dialog
      .getByRole("button", { name: "Write, or drop code, images and files" })
      .click();
    await expect(toolbar).toBeVisible();
    await expect(blocks).toHaveCount(count + 1);
    await settleEditorFocus(dialog.page());
    await blocks.last().click();
    await dialog.page().keyboard.press("Backspace");
    await expect(blocks).toHaveCount(count);
  }
  return toolbar;
};

// The aside's "Where it goes" names the first destination, or Inbox; the
// footer repeats it with +N for further Memberships.
const whereItGoes = (dialog: Locator) =>
  dialog.getByRole("region", { name: "Where it goes", exact: true });
const expectDestination = async (
  dialog: Locator,
  path: string,
  { others = [] }: { others?: string[] } = {}
) => {
  await expect(
    whereItGoes(dialog).getByText(path, { exact: true }).first()
  ).toBeVisible();
  if (path === "Inbox") {
    await expect(
      whereItGoes(dialog).getByText(
        "Not in a Collection yet. Organize it later from Inbox."
      )
    ).toBeVisible();
  }
  await expect(dialog.getByText(/^Saves to /u)).toContainText(
    `Saves to ${path}${others.length > 0 ? ` +${others.length}` : ""}`
  );
  const also = whereItGoes(dialog).getByRole("list", { name: "Also saves to" });
  await (others.length > 0
    ? expect(also.getByRole("listitem")).toHaveText(others)
    : expect(also).toHaveCount(0));
};
// Picks a destination in the Collection tree: "Change" replaces the first
// destination; "Add another Collection" adds a Membership. Inbox has no
// Membership yet, so adding to it replaces it.
const chooseDestination = async (
  dialog: Locator,
  path: string,
  { add = false, keyboard = false }: { add?: boolean; keyboard?: boolean } = {}
) => {
  const page = dialog.page();
  const another = whereItGoes(dialog).getByRole("button", {
    name: "Add another Collection",
  });
  const adding = add && (await another.count()) > 0;
  const label = adding ? "Add another Collection" : "Destination";
  const trigger = adding
    ? another
    : whereItGoes(dialog).getByRole("button", { name: "Change" });
  await (keyboard ? trigger.press("Enter") : trigger.click());
  const name = path.split(" / ").at(-1) ?? path;
  const search = page.getByRole("searchbox", { name: label, exact: true });
  if (path !== "Inbox") {
    await search.fill(name);
  }
  const tree = page.getByRole("tree", { name: label, exact: true });
  // Rows nest their children; the row's own label comes first.
  await tree
    .getByRole("treeitem", { name, exact: true })
    .getByText(name, { exact: true })
    .first()
    .click();
  await expect(tree).toHaveCount(0);
};

// Optional Item type and Stance are listbox selects named by their row.
const chooseOption = async (dialog: Locator, label: string, option: string) => {
  const select = dialog.getByRole("combobox", { name: label, exact: true });
  await select.click();
  await dialog
    .page()
    .getByRole("option", { name: option, exact: true })
    .click();
  await expect(select).toContainText(option);
};

// One Source per capture: URL, Project, Commit and Document are tabs.
const fillSource = async (
  dialog: Locator,
  fields: Partial<Record<"URL" | "Project" | "Commit" | "Document", string>>
) => {
  // The form loads after its dialog opens.
  await expect(
    dialog.getByRole("button", { name: "Save", exact: true })
  ).toBeVisible();
  const add = dialog.getByRole("button", {
    name: /^(?:Add source|Edit Source .+)$/iu,
  });
  if ((await add.count()) > 0) {
    await add.click();
  }
  for (const [tab, value] of Object.entries(fields)) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- Each tab shows only its own field.
    await dialog.getByRole("tab", { name: tab, exact: true }).click();
    // oxlint-disable-next-line eslint/no-await-in-loop -- Filled while its tab is open.
    await dialog.getByLabel(`Source ${tab}`, { exact: true }).fill(value);
  }
};

// File blocks show the filename; image blocks follow it with size and
// dimensions: "pixel.png · 70 B · 1×1".
const fileLabel = (filename: string) =>
  new RegExp(`^${filename.replaceAll(".", "\\.")}(?: · .*)?$`, "u");

// Shown after Save when the Source is already in the library.
const duplicateDecision = (dialog: Locator) =>
  dialog
    .getByRole("alert")
    .filter({ hasText: /This link is already in your library/u });

test("owner captures pasted text in two actions and defaults to Inbox", async ({
  page,
}) => {
  await paste(page, "Keyboard capture note");
  const dialog = page.getByRole("dialog", { name: "New Item" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel("Title", { exact: true })).toHaveValue(
    "Keyboard capture note"
  );
  await expectDestination(dialog, "Inbox");
  await expect(
    dialog.getByRole("button", { name: "Save", exact: true })
  ).toBeFocused();
  const accessibility = await new AxeBuilder({ page }).analyze();
  expect(accessibility.violations).toEqual([]);
  await page.keyboard.press("Enter");
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText("Item saved", { exact: true })).toBeVisible();
});

test("ordinary capture refreshes a previously opened Relationship target list", async ({
  page,
}) => {
  const suffix = crypto.randomUUID();
  const source = `Relationship source ${suffix}`;
  const targetTitle = `New Relationship target ${suffix}`;
  await paste(page, source);
  const capture = page.getByRole("dialog", { name: "New Item" });
  await capture.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByRole("button", { name: `Open Item: ${source}` }).click();
  await expect(page.getByRole("heading", { name: source })).toBeVisible();

  const relationships = await openRelationships(page);
  const addRelationship = relationships.getByRole("button", {
    name: "Add Relationship",
    exact: true,
  });
  const openTargets = async () => {
    // The capture toast can overlap the Inspector at this viewport size.
    await expect(addRelationship).toBeEnabled();
    await addRelationship.press("Enter");
    const dialog = page.getByRole("dialog", { name: "Add Relationship" });
    await dialog
      .getByRole("searchbox", { name: "Search Items", exact: true })
      .fill(targetTitle);
    return dialog;
  };
  const first = await openTargets();
  await expect(
    page.getByText("No matching Items.", { exact: true })
  ).toBeVisible();
  await first.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(addRelationship).toBeFocused();

  await paste(page, targetTitle);
  await expect(capture.getByLabel("Title", { exact: true })).toHaveValue(
    targetTitle
  );
  const saveTarget = async () => {
    const response = page.waitForResponse((entry) =>
      entry.url().endsWith("/api/rpc/items/capture")
    );
    await capture.getByRole("button", { name: "Save", exact: true }).click();
    await expect(capture).toHaveCount(0);
    const result = await response;
    return z
      .object({ json: z.object({ id: z.uuid() }) })
      .parse(await result.json()).json.id;
  };
  const firstId = await saveTarget();
  const second = await openTargets();
  const inboxLabel = `${targetTitle} — Inbox`;
  await expect(
    page.getByRole("option", { name: inboxLabel, exact: true })
  ).toBeVisible();

  await second.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(addRelationship).toBeFocused();
  await paste(page, targetTitle);
  const secondId = await saveTarget();
  const ambiguous = await openTargets();
  const secondLabel = `${inboxLabel} — Item ID: ${secondId}`;
  await expect(
    page.getByRole("option", {
      name: `${inboxLabel} — Item ID: ${firstId}`,
      exact: true,
    })
  ).toBeVisible();
  await expect(
    page.getByRole("option", { name: secondLabel, exact: true })
  ).toBeVisible();
  await page.getByRole("option", { name: secondLabel, exact: true }).click();
  await ambiguous
    .getByRole("button", { name: "Add Relationship", exact: true })
    .press("Enter");
  await expect(ambiguous).toHaveCount(0);
  // Each row reads its meaning, title, type and location.
  await expect(
    relationships.getByRole("link", { name: targetTitle })
  ).toHaveAttribute("href", `/items/${secondId}`);
});

test("owner searches for a Relationship target across Spaces and opens the original Item", async ({
  page,
}) => {
  const suffix = crypto.randomUUID();
  const reference = `Sidebar reference ${suffix}`;
  const implementation = `Sidebar implementation ${suffix}`;
  const imageSample = samples.find(({ kind }) => kind === "image");
  if (!imageSample) {
    throw new Error("Missing sample image");
  }
  const captureIn = async (space: string, title: string, visual = false) => {
    await page.getByRole("link", { name: "Library", exact: true }).click();
    await page.getByRole("link", { name: space, exact: true }).click();
    await expect(
      page.getByRole("heading", { name: space, exact: true })
    ).toBeVisible();
    await paste(page, title);
    const capture = page.getByRole("dialog", { name: "New Item" });
    await expectDestination(capture, space);
    if (title === reference) {
      await chooseOption(capture, "Item type", "Reference");
    }
    if (visual) {
      await capture.getByLabel("Choose a file").setInputFiles({
        name: imageSample.filename,
        mimeType: imageSample.type,
        buffer: Buffer.from(imageSample.bytes),
      });
      await expect(
        capture
          .getByLabel("Content", { exact: true })
          .getByRole("img", { name: "Preview: pixel.png" })
      ).toBeVisible();
      await capture.getByLabel("Title", { exact: true }).fill(title);
    }
    const save = capture.getByRole("button", { name: "Save", exact: true });
    await expect(save).toBeEnabled();
    await save.press("Enter");
    await expect(capture).toHaveCount(0);
    await page.getByRole("link", { name: title, exact: true }).press("Enter");
    await openItemPageFromModal(page, title);
    return page.url();
  };
  const referenceUrl = await captureIn("Design", reference, true);
  const content = page.getByRole("region", { name: "Content" });
  const image = content.getByRole("img", { name: imageSample.filename });
  await expect(image).toBeVisible();
  const imageSrc = await image.getAttribute("src");
  if (imageSrc === null) {
    throw new Error("Missing original image URL");
  }
  const decoyUrl = await captureIn("Product", reference);
  expect(decoyUrl).not.toBe(referenceUrl);
  const implementationUrl = await captureIn("Engineering", implementation);
  const relationships = await openRelationships(page);
  await relationships
    .getByRole("button", { name: "Add Relationship", exact: true })
    .press("Enter");
  const dialog = page.getByRole("dialog", { name: "Add Relationship" });
  const target = dialog.getByRole("searchbox", { name: "Search Items" });
  await target.fill(`not a matching title ${suffix}`);
  await expect(
    page.getByText("No matching Items.", { exact: true })
  ).toBeVisible();
  await target.fill(reference);
  const designLabel = `${reference} — Reference — Design`;
  const productLabel = `${reference} — Reference — Product`;
  await expect(
    page.getByRole("option", { name: designLabel, exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole("option", { name: productLabel, exact: true })
  ).toBeVisible();
  await page.getByRole("option", { name: designLabel, exact: true }).click();
  await dialog.getByRole("radio", { name: "implements", exact: true }).click();
  // This Item is the subject; Swap turns the Relationship around.
  const sentence = dialog.getByText(/implements/u).last();
  await expect(sentence).toHaveText(`This Item implements ${reference}`);
  await dialog.getByRole("button", { name: "Swap", exact: true }).click();
  await expect(sentence).toHaveText(`${reference} implements This Item`);
  await dialog.getByRole("button", { name: "Swap", exact: true }).click();
  await dialog
    .getByRole("button", { name: "Add Relationship", exact: true })
    .press("Enter");
  await expect(dialog).toHaveCount(0);
  await expect(
    relationships.getByText("Implements", { exact: true })
  ).toBeVisible();
  await expect(
    relationships.getByRole("link", { name: reference })
  ).toHaveAttribute("href", new URL(referenceUrl).pathname);
  await page.reload();
  await openRelationships(page);
  await expect(
    relationships.getByRole("link", { name: reference })
  ).toBeVisible();
  await expect(page.getByRole("region", { name: "Content" })).toContainText(
    implementation
  );
  const accessibility = await new AxeBuilder({ page }).analyze();
  expect(accessibility.violations).toEqual([]);
  await relationships.getByRole("link", { name: reference }).press("Enter");
  await expect(page).toHaveURL(samePath(referenceUrl));
  await expect(content).toContainText(reference);
  await expect(image).toBeVisible();
  await expect(image).toHaveAttribute("src", imageSrc);
  await expect
    .poll(
      async () =>
        await image.evaluate(
          (element) =>
            element instanceof HTMLImageElement && element.naturalWidth
        )
    )
    .toBe(1);
  const original = await page.request.get(imageSrc);
  expect(original.ok()).toBe(true);
  expect(await original.body()).toEqual(Buffer.from(imageSample.bytes));
  await openRelationships(page);
  await expect(
    relationships.getByText("Implemented by", { exact: true })
  ).toBeVisible();
  await relationships
    .getByRole("link", { name: implementation })
    .press("Enter");
  await expect(page).toHaveURL(samePath(implementationUrl));
});

test("owner derives a Recipe from a Reference and can open both Items", async ({
  page,
}) => {
  const suffix = crypto.randomUUID();
  const reference = `Reference ${suffix}`;
  const recipe = `Recipe ${suffix}`;
  const sourceUrl = `http://localhost/derive-reference-${suffix}`;
  await page.getByRole("link", { name: "Design", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Design", exact: true })
  ).toBeVisible();
  await paste(page, sourceUrl);
  const capture = page.getByRole("dialog", { name: "New Item" });
  await capture.getByLabel("Title", { exact: true }).fill(reference);
  await chooseOption(capture, "Item type", "Reference");
  await capture.getByRole("button", { name: "Save", exact: true }).click();
  await expect(capture).toHaveCount(0);
  await page.getByRole("link", { name: reference, exact: true }).press("Enter");
  await openItemPageFromModal(page, reference);
  const referenceUrl = page.url();
  const sourceLink = page
    .getByRole("region", { name: "Content" })
    .getByRole("link", { name: sourceUrl, exact: true });
  // The Inspector lists the recorded Source without its scheme.
  const recordedSource = inspector(page)
    .getByRole("region", { name: "Source", exact: true })
    .getByRole("link", {
      name: sourceUrl.replace("http://", ""),
      exact: true,
    });
  await expect(sourceLink).toHaveAttribute("href", sourceUrl);
  await expect(recordedSource).toHaveAttribute("href", sourceUrl);
  const relationships = await openRelationships(page);
  await relationships
    .getByRole("button", { name: "Derive Item", exact: true })
    .press("Enter");
  const derive = page.getByRole("dialog", { name: "Derive Item" });
  await derive.getByLabel("Title", { exact: true }).fill("Unsaved recipe");
  await page.keyboard.press("Escape");
  const discard = page.getByRole("alertdialog", {
    name: "Discard this draft?",
  });
  await discard.getByRole("button", { name: "Keep editing" }).click();
  await expect(derive.getByLabel("Title", { exact: true })).toHaveValue(
    "Unsaved recipe"
  );
  await derive.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(derive).toHaveCount(0);
  await relationships
    .getByRole("button", { name: "Derive Item", exact: true })
    .press("Enter");
  const sourceItem = derive.getByRole("region", { name: "Source Item" });
  await expect(sourceItem.getByText(reference, { exact: true })).toBeVisible();
  await expect(derive).toHaveAccessibleDescription(
    `Derived from ${reference} · Source stays unchanged.`
  );
  // Item type sits beside the insert row; Stance and Tags under More properties.
  const itemType = derive.getByRole("combobox", {
    name: "Item type",
    exact: true,
  });
  const editor = derive.getByLabel("Content", { exact: true });
  await expect(editor).toBeFocused();
  await page.keyboard.insertText("Discarded recipe draft");
  await chooseOption(derive, "Item type", "Note");
  await derive.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(derive).toHaveCount(0);
  await relationships
    .getByRole("button", { name: "Derive Item", exact: true })
    .press("Enter");
  await expect(editor).toBeFocused();
  await expect(derive.getByLabel("Title", { exact: true })).toHaveValue("");
  await expect(editor).not.toContainText("Discarded recipe draft");
  await page.keyboard.insertText(recipe);
  await expect(itemType).toContainText("Recipe");
  const destination = derive.getByRole("region", { name: "Destination" });
  await destination.getByRole("button", { name: "Add to Collection" }).click();
  await page
    .getByRole("searchbox", { name: "Search Collections", exact: true })
    .fill("Engineering");
  await page
    .getByRole("tree", { name: "Collections", exact: true })
    .getByRole("treeitem", { name: "Engineering", exact: true })
    .click();
  const picker = page.getByRole("dialog", { name: "Add to Collection" });
  await picker.getByRole("button", { name: "Close", exact: true }).click();
  await expect(picker).toHaveCount(0);
  await expect(
    destination.getByText("Engineering", { exact: true })
  ).toBeVisible();
  await expect(derive).toBeVisible();
  const accessibility = await new AxeBuilder({ page }).analyze();
  expect(accessibility.violations).toEqual([]);
  await derive
    .getByRole("button", { name: "Create Item", exact: true })
    .press("Enter");
  await expect(derive).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: recipe, exact: true })
  ).toBeVisible();
  const recipeUrl = page.url();
  expect(recipeUrl).not.toBe(referenceUrl);
  await expect(page.getByRole("region", { name: "Content" })).toContainText(
    recipe
  );
  await openRelationships(page);
  await expect(
    relationships.getByText("Derived from", { exact: true })
  ).toBeVisible();
  await relationships.getByRole("link", { name: reference }).press("Enter");
  await expect(page).toHaveURL(samePath(referenceUrl));
  await expect(
    page.getByRole("heading", { name: reference, exact: true })
  ).toBeVisible();
  await expect(sourceLink).toHaveAttribute("href", sourceUrl);
  await openInspectorTab(page, "Details");
  await expect(recordedSource).toHaveAttribute("href", sourceUrl);
  await expect(
    page
      .getByRole("list", { name: "Item status" })
      .getByText("Reference", { exact: true })
  ).toBeVisible();
  await expect(
    inspector(page)
      .getByRole("region", { name: "In 1 Collection" })
      .getByRole("link", { name: "Design", exact: true })
  ).toBeVisible();
  await openRelationships(page);
  await expect(
    relationships.getByText("Source of", { exact: true })
  ).toBeVisible();
  await page.reload();
  await openRelationships(page);
  await relationships.getByRole("link", { name: recipe }).press("Enter");
  await expect(page).toHaveURL(recipeUrl);
});

test("owner files an Inbox Item into two Spaces and removes each Membership without losing the Item", async ({
  page,
}) => {
  const suffix = crypto.randomUUID();
  const firstName = `Design reference ${suffix}`;
  const secondName = `Engineering reference ${suffix}`;
  const createDestination = async (space: string, name: string) => {
    await page.getByRole("link", { name: space, exact: true }).click();
    await expect(
      page.getByRole("heading", { name: space, exact: true })
    ).toBeVisible();
    await page.getByRole("button", { name: "Collection actions" }).click();
    await page
      .getByRole("menuitem", { name: "New Collection inside", exact: true })
      .click();
    await page.getByLabel("Name", { exact: true }).fill(name);
    await page
      .getByRole("button", { name: "Create Collection", exact: true })
      .press("Enter");
    await expect(
      page.getByRole("heading", { name, exact: true })
    ).toBeVisible();
    const url = page.url();
    await page.getByRole("link", { name: "Library", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Library", exact: true })
    ).toBeVisible();
    return url;
  };
  const firstURL = await createDestination("Design", firstName);
  const secondURL = await createDestination("Engineering", secondName);

  await page.getByRole("link", { name: "Inbox", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Inbox", exact: true })
  ).toBeVisible();
  const title = `Shared reference ${suffix}`;
  await paste(page, title);
  const dialog = page.getByRole("dialog", { name: "New Item" });
  await expect(
    dialog.getByRole("button", { name: "Save", exact: true })
  ).toBeFocused();
  await expectDestination(dialog, "Inbox");
  await page.keyboard.press("Enter");
  await expect(dialog).toHaveCount(0);
  const itemLink = page.getByRole("link", { name: title, exact: true });
  await openFromInbox(page, title);
  const itemURL = page.url();
  // Memberships are managed in the Inspector's Organize tab.
  const membership = await openMemberships(page);
  await expect(membership.getByText("In Inbox", { exact: true })).toBeVisible();
  const destination = membership.getByRole("button", {
    name: "Add to Collection",
  });
  await expect(destination).toBeVisible();
  // The narrow layout keeps the Inspector out of the reading flow.
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth
    )
  ).toBe(true);
  await page.setViewportSize({ width: 1280, height: 720 });
  await expect(destination).toBeVisible();
  await addMembership(page, `Design / ${firstName}`);
  await addMembership(page, `Engineering / ${secondName}`);
  const accessibility = await new AxeBuilder({ page }).analyze();
  expect(accessibility.violations).toEqual([]);
  const openFromCollection = async (path: string, url: string) => {
    const panel = await openMemberships(page);
    await panel.getByRole("link", { name: path, exact: true }).click();
    await expect(page).toHaveURL(url);
    await expect(itemLink).toBeVisible();
    await itemLink.press("Enter");
    await openItemPageFromModal(page, title);
    await expect(page).toHaveURL(samePath(itemURL));
    await expect(page.getByRole("region", { name: "Content" })).toContainText(
      title
    );
  };
  await openFromCollection(`Design / ${firstName}`, firstURL);
  await openFromCollection(`Engineering / ${secondName}`, secondURL);
  const visitInbox = async () => {
    await page.getByRole("link", { name: "Inbox", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Inbox", exact: true })
    ).toBeVisible();
    await loadEveryRow(page);
  };
  await visitInbox();
  await expect(inboxEntry(page, title)).toHaveCount(0);
  const visitCollection = async (space: string, name: string) => {
    await page.getByRole("link", { name: "Library", exact: true }).click();
    await page.getByRole("link", { name: space, exact: true }).click();
    await expect(
      page.getByRole("heading", { name: space, exact: true })
    ).toBeVisible();
    await revealCollections(page);
    await page.getByRole("link", { name, exact: true }).click();
    await expect(
      page.getByRole("heading", { name, exact: true })
    ).toBeVisible();
  };
  await visitCollection("Engineering", secondName);
  await itemLink.press("Enter");
  await openItemPageFromModal(page, title);
  const firstPath = `Design / ${firstName}`;
  const secondPath = `Engineering / ${secondName}`;
  await openMemberships(page);
  await membership
    .getByRole("button", {
      name: `Remove from Collection: ${firstPath}`,
      exact: true,
    })
    .press("Enter");
  await expect(
    page.getByText(`Removed from ${firstName}`, { exact: true })
  ).toBeVisible();
  await expect(
    membership.getByRole("link", { name: firstPath, exact: true })
  ).toHaveCount(0);
  await expect(
    membership.getByRole("link", { name: secondPath, exact: true })
  ).toBeVisible();
  await visitCollection("Design", firstName);
  await expect(page).toHaveURL(firstURL);
  await expect(itemLink).toHaveCount(0);
  await visitInbox();
  await expect(inboxEntry(page, title)).toHaveCount(0);
  await visitCollection("Engineering", secondName);
  await itemLink.press("Enter");
  await openItemPageFromModal(page, title);
  await expect(page).toHaveURL(samePath(itemURL));
  await openMemberships(page);
  await membership
    .getByRole("button", {
      name: `Remove from Collection: ${secondPath}`,
      exact: true,
    })
    .press("Enter");
  await expect(membership.getByText("In Inbox", { exact: true })).toBeVisible();
  await expect(
    page.getByText("This Item is now in Inbox.", { exact: false })
  ).toBeVisible();
  await visitCollection("Engineering", secondName);
  await expect(itemLink).toHaveCount(0);
  await visitInbox();
  await openFromInbox(page, title);
  await expect(page).toHaveURL(samePath(itemURL));
  await expect(page.getByRole("region", { name: "Content" })).toContainText(
    title
  );
});

test("Membership refresh failures hide stale controls and Retry only reads", async ({
  page,
}) => {
  await page.getByRole("link", { name: "Inbox", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Inbox", exact: true })
  ).toBeVisible();
  const title = `Membership refresh ${crypto.randomUUID()}`;
  await paste(page, title);
  const dialog = page.getByRole("dialog", { name: "New Item" });
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await openFromInbox(page, title);
  const membership = await openMemberships(page);
  const destination = membership.getByRole("button", {
    name: "Add to Collection",
  });
  const design = await findMembershipTarget(page, "Design");
  const addRpc = "**/api/rpc/collections/addMembership";
  const detailRpc = "**/api/rpc/items/detail";
  let writes = 0;
  await page.route(addRpc, async (route) => {
    writes += 1;
    await route.continue();
  });
  await page.route(detailRpc, async (route) => {
    await route.abort("failed");
  });
  await design.getByText("Design", { exact: true }).first().click();
  await expect(
    page.getByRole("alert").filter({ hasText: "Unable to refresh Item" })
  ).toBeVisible({ timeout: 15_000 });
  await expect(destination).toHaveCount(0);
  await page.unroute(detailRpc);
  await page.getByRole("button", { name: "Retry", exact: true }).click();
  // The refresh failure replaced the page; open the Organize tab again.
  await openMemberships(page);
  await expect(
    membership.getByRole("button", { name: "Remove from Collection: Design" })
  ).toBeVisible();
  await expect(
    await findMembershipTarget(page, "Design")
  ).toHaveAccessibleDescription("Added");
  await page.keyboard.press("Escape");
  expect(writes).toBe(1);

  const listRpc = "**/api/rpc/collections/list";
  await page.route(listRpc, async (route) => {
    await route.abort("failed");
  });
  // Advance just the wall clock beyond the query freshness interval and
  // simulate returning to the visible page, which triggers background reads.
  await page.clock.setFixedTime(new Date(Date.now() + 60_000));
  await page.evaluate(() =>
    window.dispatchEvent(new Event("visibilitychange"))
  );
  await expect(
    page.getByRole("alert").filter({ hasText: "Unable to load Collections" })
  ).toBeVisible({ timeout: 15_000 });
  await expect(destination).toHaveCount(0);
  await page.unroute(listRpc);
  await page.getByRole("button", { name: "Retry", exact: true }).click();
  await expect(destination).toBeVisible();
  await expect(await findMembershipTarget(page, "Engineering")).toHaveCount(1);
  await page.keyboard.press("Escape");
  expect(writes).toBe(1);
});

test("owner reviews Collection deletion impact, cancels, then deletes without losing Items", async ({
  page,
}) => {
  const suffix = crypto.randomUUID();
  const root = `Delete subtree ${suffix}`;
  const child = `Nested ${suffix}`;
  await page.getByRole("link", { name: "Inbox", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Inbox" })).toBeVisible();
  await page.getByRole("link", { name: "Library", exact: true }).click();
  await page.getByRole("link", { name: "Design", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Design", exact: true })
  ).toBeVisible();
  const parentURL = page.url();
  const createChild = async (name: string) => {
    await page.getByRole("button", { name: "Collection actions" }).click();
    await page
      .getByRole("menuitem", { name: "New Collection inside", exact: true })
      .click();
    await page.getByLabel("Name", { exact: true }).fill(name);
    await page
      .getByRole("button", { name: "Create Collection", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name, exact: true })
    ).toBeVisible();
    return page.url();
  };
  const rootURL = await createChild(root);
  const activeTitle = `Unfiled after deletion ${suffix}`;
  const capture = async (title: string) => {
    await paste(page, title);
    const dialog = page.getByRole("dialog", { name: "New Item" });
    await expect(
      dialog.getByRole("button", { name: "Save", exact: true })
    ).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(dialog).toHaveCount(0);
    await page.getByRole("link", { name: title, exact: true }).click();
    await openItemPageFromModal(page, title);
    const opened = new URL(page.url());
    return `${opened.origin}${opened.pathname}`;
  };
  const activeURL = await capture(activeTitle);
  // "Open as page" replaces the modal entry: Back returns to the Collection.
  await page.goBack();
  await expect(page).toHaveURL(rootURL);
  await expect(page.getByRole("dialog", { name: activeTitle })).toHaveCount(0);
  const childURL = await createChild(child);
  const sharedTitle = `Shared after deletion ${suffix}`;
  const sharedURL = await capture(sharedTitle);
  await addMembership(page, "Engineering");
  const membership = await openMemberships(page);
  await membership
    .getByRole("link", { name: `Design / ${root} / ${child}` })
    .click();
  await expect(page).toHaveURL(childURL);
  await page.getByRole("link", { name: "Library", exact: true }).click();
  await page.getByRole("link", { name: "Design", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Design", exact: true })
  ).toBeVisible();
  await revealCollections(page);
  await page.getByRole("link", { name: root, exact: true }).click();
  await expect(page).toHaveURL(rootURL);
  await expect(
    page.getByRole("heading", { name: root, exact: true })
  ).toBeVisible();

  const trigger = page.getByRole("button", { name: "Collection actions" });
  const openDelete = async () => {
    await trigger.click();
    await page
      .getByRole("menuitem", { name: "Delete Collection", exact: true })
      .click();
  };
  await openDelete();
  const confirmation = page.getByRole("alertdialog", {
    name: "Delete Collection?",
  });
  await expect(confirmation).toContainText(`Design / ${root}`);
  await expect(confirmation).toContainText("1 child Collection");
  await expect(
    confirmation.getByRole("heading", { name: "Items kept in your Library 2" })
  ).toBeVisible();
  await expect(confirmation).toContainText("1 stay in their other Collections");
  await expect(confirmation).toContainText("1 return to Inbox");
  await expect(
    confirmation.getByRole("button", { name: "Cancel" })
  ).toBeFocused();
  const accessibility = await new AxeBuilder({ page }).analyze();
  expect(accessibility.violations).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(confirmation).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await expect(
    page.getByRole("link", { name: child, exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: activeTitle, exact: true })
  ).toBeVisible();
  await openDelete();
  await confirmation.getByRole("button", { name: "Cancel" }).click();
  await expect(confirmation).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await openDelete();
  await confirmation
    .getByRole("button", { name: "Delete 2 Collections" })
    .click();
  await expect(page).toHaveURL(parentURL);
  await expect(page.getByRole("link", { name: root, exact: true })).toHaveCount(
    0
  );
  await page.getByRole("link", { name: "Inbox", exact: true }).click();
  await openFromInbox(page, activeTitle);
  await expect(page).toHaveURL(activeURL);
  await expect(page.getByRole("region", { name: "Content" })).toContainText(
    activeTitle
  );
  await page.getByRole("link", { name: "Library", exact: true }).click();
  await page.getByRole("link", { name: "Engineering", exact: true }).click();
  // Library home lists the same Item; there its link opens the page directly.
  await expect(
    page.getByRole("heading", { name: "Engineering", exact: true })
  ).toBeVisible();
  await page.getByRole("link", { name: sharedTitle, exact: true }).click();
  await openItemPageFromModal(page, sharedTitle);
  await expect(page).toHaveURL(samePath(sharedURL));
  // The Item page breadcrumb also links to the Space.
  const collections = inspector(page).getByRole("region", {
    name: "In 1 Collection",
  });
  await expect(
    collections.getByRole("link", { name: "Engineering", exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: `Design / ${root} / ${child}` })
  ).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Content" })).toContainText(
    sharedTitle
  );
  // A direct request for the deleted route exercises the SSR error boundary.
  // Isolate its expected production error from the successful owner flow.
  const missingPage = await page.context().newPage();
  try {
    await missingPage.goto(childURL);
    await expect(
      missingPage.getByRole("heading", { name: "Collection not found" })
    ).toBeVisible();
    const errors = await missingPage.pageErrors();
    for (const error of errors) {
      expect(error.message).toMatch(/^(?:redacted|Collection not found\.?)$/u);
    }
  } finally {
    await missingPage.close();
  }
});

test("Inbox opens a newly captured Item and excludes Items saved to a Space", async ({
  page,
}) => {
  await page.getByRole("link", { name: "Inbox", exact: true }).press("Enter");
  await expect(
    page.getByRole("heading", { name: "Inbox", exact: true })
  ).toBeVisible();
  const title = `Inbox note ${crypto.randomUUID()}`;
  await paste(page, title);
  const dialog = page.getByRole("dialog", { name: "New Item" });
  await expectDestination(dialog, "Inbox");
  await expect(
    dialog.getByRole("button", { name: "Save", exact: true })
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(dialog).toHaveCount(0);
  const itemRow = inboxEntry(page, title);
  await revealRow(itemRow);
  await expect(itemRow.locator("time:visible")).toHaveAttribute(
    "datetime",
    /\d{4}-\d{2}-\d{2}T/u
  );
  await expect(page.getByText("Oldest first", { exact: true })).toBeVisible();
  const accessibility = await new AxeBuilder({ page }).analyze();
  expect(accessibility.violations).toEqual([]);
  await openFromInbox(page, title);
  await expect(page.getByRole("region", { name: "Content" })).toContainText(
    title
  );

  await page.getByRole("link", { name: "Library", exact: true }).click();
  await page.getByRole("link", { name: "Design", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Design", exact: true })
  ).toBeVisible();
  const filedTitle = `Space note ${crypto.randomUUID()}`;
  await paste(page, filedTitle);
  await expectDestination(dialog, "Design");
  await expect(
    dialog.getByRole("button", { name: "Save", exact: true })
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(dialog).toHaveCount(0);
  await page.getByRole("link", { name: "Inbox", exact: true }).click();
  await revealRow(itemRow);
  await loadEveryRow(page);
  await expect(inboxEntry(page, filedTitle)).toHaveCount(0);
  await page.reload();
  await revealRow(itemRow);
  await loadEveryRow(page);
  await expect(inboxEntry(page, filedTitle)).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(
    page
      .getByRole("navigation", { name: "Library navigation" })
      .getByRole("button", { name: "New Item", exact: true })
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth
    )
  ).toBe(true);
  await itemRow.click();
  await expect(
    page.getByRole("heading", { name: title, exact: true })
  ).toBeVisible();
});

test("Inbox distinguishes an empty result from a failed refresh after saving", async ({
  page,
}) => {
  const inboxRpc = "**/api/rpc/items/inbox";
  // Control the empty response independently of Items created by parallel tests.
  await page.route(
    inboxRpc,
    async (route) => {
      await route.fulfill({
        json: {
          json: {
            items: [],
            next: null,
            counts: { total: 0, origins: [] },
          },
        },
      });
    },
    { times: 1 }
  );
  await page.getByRole("link", { name: "Inbox", exact: true }).press("Enter");
  await expect(page.getByText("Inbox is clear", { exact: true })).toBeVisible();
  await page.route(inboxRpc, async (route) => {
    await route.abort("failed");
  });

  const title = `Inbox refresh note ${crypto.randomUUID()}`;
  await paste(page, title);
  const dialog = page.getByRole("dialog", { name: "New Item" });
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog).toHaveCount(0, { timeout: 15_000 });
  await expect(page.getByText("Item saved", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Unable to load Inbox" })
  ).toBeVisible();
  await expect(page.getByText("Inbox is clear", { exact: true })).toHaveCount(
    0
  );

  await page.unroute(inboxRpc);
  await page.getByRole("button", { name: "Retry" }).click();
  await revealRow(inboxEntry(page, title));
});

test("the grow line stays after the first block so more links can follow", async ({
  page,
}) => {
  const dialog = page.getByRole("dialog", { name: "New Item" });
  const links = [
    `https://example.invalid/first-${crypto.randomUUID()}`,
    `https://example.invalid/second-${crypto.randomUUID()}`,
    `https://example.invalid/third-${crypto.randomUUID()}`,
  ] as const;
  const grow = dialog.getByRole("button", {
    name: "Write, or drop code, images and files",
  });
  const growAndPaste = async (link: string) => {
    await grow.click();
    await settleEditorFocus(page);
    await paste(page, link);
  };
  await paste(page, links[0]);
  await growAndPaste(links[1]);
  await growAndPaste(links[2]);
  const urls = dialog.getByLabel("Link URL", { exact: true });
  await expect(urls).toHaveCount(links.length);
  await expect(urls.nth(0)).toHaveValue(links[0]);
  await expect(urls.nth(1)).toHaveValue(links[1]);
  await expect(urls.nth(2)).toHaveValue(links[2]);
  await expect(grow).toBeVisible();
});

test("a dismissed draft can be resumed across pages until Save or Cancel", async ({
  page,
  context,
  baseURL,
}) => {
  const owner = await ownerClient(context, baseURL);
  const empty = await owner.collections.create({
    name: `Draft destination ${crypto.randomUUID()}`,
    parentId: null,
  });
  const rail = page.getByRole("navigation", { name: "Library navigation" });
  const newItem = rail.getByRole("button", { name: "New Item", exact: true });
  const resumeDraft = rail.getByRole("button", {
    name: "Resume draft",
    exact: true,
  });
  const dialog = page.getByRole("dialog", { name: "New Item" });
  const content = dialog.getByLabel("Content", { exact: true });
  const title = dialog.getByLabel("Title", { exact: true });
  const suffix = crypto.randomUUID();
  const library = page.getByRole("region", { name: "Library", exact: true });

  await page.reload();
  await library.getByRole("button", { name: "New Item", exact: true }).click();
  await expect(content).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(newItem).toHaveAccessibleDescription("Saves to Inbox");

  await newItem.click();
  await expect(content).toBeFocused();
  await content.fill(`Typed draft ${suffix}`);
  await fillTitleAfterEditor(page, dialog, `Named ${suffix}`);
  await chooseOption(dialog, "Item type", "Note");
  await chooseDestination(dialog, "Design");
  await showToolbar(dialog);
  const chooser = page.waitForEvent("filechooser");
  await toolbarMenu(dialog, "Insert", "Choose files");
  const fileChooser = await chooser;
  await fileChooser.setFiles({
    name: "kept.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("kept bytes"),
  });
  await expect(content.getByText(fileLabel("kept.txt"))).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText("Draft kept in this tab")).toBeVisible();

  // A different Collection offers to resume the draft with its chosen destination.
  await page
    .getByRole("list", { name: "Spaces" })
    .getByRole("link", { name: empty.name, exact: true })
    .click();
  await page
    .getByRole("region", { name: "Items", exact: true })
    .getByRole("button", { name: "Resume draft", exact: true })
    .click();
  await expect(title).toHaveValue(`Named ${suffix}`);
  await expectDestination(dialog, "Design");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);

  // The kept draft follows the owner to another page of this tab.
  await page.getByRole("link", { name: "Inbox", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Inbox", exact: true })
  ).toBeVisible();
  await expect(resumeDraft).toHaveAccessibleDescription("Continues your draft");
  // A closed draft leaves the app's keyboard shortcuts working.
  await page.keyboard.press("ControlOrMeta+K");
  const palette = page.getByRole("dialog", { name: "Command Palette" });
  await expect(
    palette.getByRole("button", { name: "Resume draft", exact: true })
  ).toHaveAccessibleDescription("Continues your draft");
  await page.keyboard.press("Escape");
  await expect(palette).toHaveCount(0);

  // A paste opens its own draft; the kept one is next again after Cancel.
  await paste(page, `Pasted draft ${suffix}`);
  await expect(title).toHaveValue(`Pasted draft ${suffix}`);
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(dialog).toHaveCount(0);

  await page.getByRole("link", { name: "Library home", exact: true }).click();
  await library
    .getByRole("button", { name: "Resume draft", exact: true })
    .press("Enter");
  await expect(content).toBeFocused();
  await expect(content).toContainText(`Typed draft ${suffix}`);
  await expect(title).toHaveValue(`Named ${suffix}`);
  await expect(
    dialog.getByRole("combobox", { name: "Item type", exact: true })
  ).toContainText("Note");
  await expectDestination(dialog, "Design");
  await dialog.getByRole("button", { name: "Close", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await resumeDraft.click();
  await expect(content.getByText(fileLabel("kept.txt"))).toBeVisible();
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await page
    .getByRole("button", { name: `Open Item: Named ${suffix}` })
    .click();
  await expect(
    page.getByRole("region", { name: "Content" }).getByText("kept.txt").first()
  ).toBeVisible();

  await newItem.click();
  await expect(content).toBeFocused();
  await expect(content).toHaveText("");
  await expect(dialog.getByText("Draft", { exact: true })).toBeVisible();
  // Enter in the title continues in the Content.
  await title.press("Enter");
  await expect(content).toBeFocused();
  await content.fill("Discarded draft");
  await expect(dialog.getByText("Draft · ready to save")).toBeVisible();
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  // Undo brings it back as it was.
  await page.getByRole("button", { name: "Undo discarding the draft" }).click();
  await expect(content).toHaveText("Discarded draft");
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await newItem.click();
  await expect(content).toBeFocused();
  await expect(content).toHaveText("");
});

test("New Item keeps the editor and insert actions inside a narrow dialog", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 844 });
  await page
    .getByRole("region", { name: "Library", exact: true })
    .getByRole("button", { name: "New Item", exact: true })
    .click();
  const dialog = page.getByRole("dialog", { name: "New Item" });
  const grow = dialog.getByRole("button", {
    name: "Write, or drop code, images and files",
  });
  await expect(grow).toBeVisible();
  expect(
    await grow.evaluate((control) => {
      const editor = control.closest("fieldset");
      return !!editor && editor.scrollWidth <= editor.clientWidth;
    })
  ).toBe(true);
  await grow.click();
  const content = dialog.getByLabel("Content", { exact: true });
  await expect(content).toBeFocused();
  const note =
    "Mobile review checklist. Verify that the drawer actions remain visible, that resizing keeps the current work in view, and that a saved checklist can be opened and used in the next review.";
  await content.fill(note);
  const title = dialog.getByLabel("Title", { exact: true });
  await expect(title).toHaveValue(/^Mobile review checklist\./u);
  expect(
    await title.evaluate((input) => input.scrollHeight > input.clientHeight)
  ).toBe(true);
  await title.fill("Mobile review checklist");
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await page
    .getByRole("button", { name: "Open Item: Mobile review checklist" })
    .click();
  await expect(page.getByRole("region", { name: "Content" })).toContainText(
    note
  );
});

test("a dismissed draft reopens at its duplicate Source decision", async ({
  page,
}) => {
  const url = `http://localhost/kept-duplicate-${crypto.randomUUID()}`;
  const dialog = page.getByRole("dialog", { name: "New Item" });
  const save = dialog.getByRole("button", { name: "Save", exact: true });
  await paste(page, url);
  await save.click();
  await expect(dialog).toHaveCount(0);
  await paste(page, url);
  await save.click();
  await expect(duplicateDecision(dialog)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await page
    .getByRole("navigation", { name: "Library navigation" })
    .getByRole("button", { name: "Resume draft", exact: true })
    .click();
  await expect(duplicateDecision(dialog)).toBeVisible();
  await dialog.getByRole("button", { name: "Create separate Item" }).click();
  await expect(dialog).toHaveCount(0);
});

test("a lost capture response keeps a changed retry available as a separate Item", async ({
  page,
}) => {
  const dialog = page.getByRole("dialog", { name: "New Item" });
  const suffix = crypto.randomUUID();
  const original = `Saved draft ${suffix}`;
  const changed = `Edited draft ${suffix}`;
  await paste(page, original);
  await expect(dialog.getByLabel("Title", { exact: true })).toHaveValue(
    original
  );
  await page.route(
    "**/api/rpc/items/capture",
    async (route) => {
      const response = await route.fetch();
      expect(response.ok()).toBe(true);
      await route.abort("failed");
    },
    { times: 1 }
  );
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog.getByRole("alert")).toContainText(
    /Couldn’t save Item\s*Your draft is still here\./u
  );
  await dialog.getByLabel("Title", { exact: true }).fill(changed);
  await dialog.getByRole("button", { name: "Retry save", exact: true }).click();
  await expect(
    dialog.getByRole("status").filter({ hasText: "was already saved" })
  ).toContainText(original);
  await expect(dialog.getByLabel("Title", { exact: true })).toHaveValue(
    changed
  );
  await expect(
    dialog.getByRole("link", { name: "Open saved Item" })
  ).toBeVisible();
  await dialog.getByRole("button", { name: "Create separate Item" }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByRole("link", { name: "Inbox", exact: true }).click();
  const inbox = page.getByRole("listbox", { name: "Inbox Items" });
  await loadEveryRow(page);
  await expect(
    inbox.getByRole("option", { name: new RegExp(`^${original}`, "u") })
  ).toHaveCount(1);
  await expect(
    inbox.getByRole("option", { name: new RegExp(`^${changed}`, "u") })
  ).toHaveCount(1);
});

test("pasted URLs and code use the open Collection and preserve a changed draft on retry", async ({
  page,
}) => {
  await page.getByRole("link", { name: "Design", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Design", exact: true })
  ).toBeVisible();
  const dialog = page.getByRole("dialog", { name: "New Item" });
  const link = `https://example.invalid/reference-${crypto.randomUUID()}`;
  await paste(page, link);
  await expect(dialog.getByLabel("Link URL", { exact: true })).toHaveValue(
    link
  );
  await expectDestination(dialog, "Design");
  await page.keyboard.press("Enter");
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText("Item saved", { exact: true })).toBeVisible();

  await revealCollections(page);
  await page.getByRole("link", { name: "Navigation", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Navigation", exact: true })
  ).toBeVisible();
  const code = "const reusable = 42;\n";
  await paste(page, code);
  await expect(dialog.getByLabel("Language")).toBeVisible();
  await expectDestination(dialog, "Design / Navigation");
  await expect(dialog.locator(".content-editor pre code")).toHaveText(code, {
    useInnerText: false,
  });
  await expect(
    dialog.getByRole("button", { name: "Save", exact: true })
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(dialog).toHaveCount(0);
  await paste(page, code);
  await expect(dialog.locator(".content-editor pre code")).toHaveText(code, {
    useInnerText: false,
  });
  await dialog.getByLabel("Title", { exact: true }).fill("Revised code title");
  await chooseDestination(dialog, "Inbox");
  await expectDestination(dialog, "Inbox");
  await page.route(
    "**/api/rpc/items/capture",
    async (route) => {
      await route.abort("failed");
    },
    { times: 1 }
  );
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog.getByRole("alert")).toContainText(
    /Couldn’t save Item\s*Your draft is still here\./u
  );
  await expect(dialog.getByLabel("Title", { exact: true })).toHaveValue(
    "Revised code title"
  );
  await expect(dialog.locator(".content-editor pre code")).toHaveText(code, {
    useInnerText: false,
  });
  await expectDestination(dialog, "Inbox");
  await dialog.getByLabel("Title", { exact: true }).press("ControlOrMeta+A");
  await paste(page, "Edited through clipboard");
  await expect(dialog.getByLabel("Title", { exact: true })).toHaveValue(
    "Edited through clipboard"
  );
  await expect(dialog).toHaveCount(1);
  await dialog.getByRole("button", { name: "Retry save", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  // The newest toast is first; older stacked toasts are hidden.
  await expect(
    page.getByText("Item saved", { exact: true }).first()
  ).toBeVisible();

  await page.getByRole("button", { name: "Collection actions" }).click();
  await page.getByRole("menuitem", { name: "Collection guidance" }).click();
  const guidance = page.getByRole("dialog", { name: "Collection guidance" });
  await guidance
    .getByRole("button", { name: /^(?:Add|Edit) guidance$/u })
    .click();
  await guidance
    .getByLabel("Purpose", { exact: true })
    .press("ControlOrMeta+A");
  await paste(page, "Guidance paste");
  await expect(guidance.getByLabel("Purpose", { exact: true })).toHaveValue(
    "Guidance paste"
  );
  await expect(dialog).toHaveCount(0);
});

const responseSchema = z.object({
  json: z.object({
    content: z.object({
      version: z.literal(1),
      doc: z.object({
        content: z.array(
          z.object({
            type: z.string(),
            attrs: z.object({
              assetId: z.uuid(),
              filename: z.string(),
              relativePath: z.string().nullish(),
            }),
          })
        ),
      }),
    }),
  }),
});

// Included files are a tree, folders first; file rows are named by their
// original relative path, so they are compared as sets.
const includedPaths = async (dialog: Locator) =>
  await dialog
    .getByRole("region", { name: "Included files" })
    .getByRole("listitem")
    .evaluateAll((rows) =>
      rows.flatMap((row) => row.getAttribute("aria-label") ?? [])
    );

const captureZip = async (files: { path: string; bytes: number[] }[]) => {
  const archive = new ZipWriter(new Uint8ArrayWriter(), {
    useWebWorkers: false,
  });
  await Promise.all(
    files.map(async ({ path, bytes }) => {
      await archive.add(path, new Uint8ArrayReader(Uint8Array.from(bytes)));
    })
  );
  return await archive.close();
};

for (const method of ["folder", "ZIP"] as const) {
  test(`owner can reuse a Skill saved from ${method} and download its original files`, async ({
    page,
  }, testInfo) => {
    const title = `Research Skill ${crypto.randomUUID()}`;
    const usage = "Use when checking claims against primary sources.";
    const entry = "research/SKILL.md";
    const guide = "research/references/guide.md";
    const originals = [
      {
        path: entry,
        bytes: Buffer.from(
          "\uFEFF---\r\nname: research\r\ndescription: >-\r\n  Use when checking claims\r\n  against primary sources.\r\nmetadata:\r\n  version: '2.04'\r\n---\r\n\r\n# Start with the source\r\n"
        ),
      },
      {
        path: guide,
        bytes: Buffer.from("Record the quotation verbatim.  \r\n"),
      },
      {
        path: "research/assets/example.gif",
        bytes: Buffer.from(
          "R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7",
          "base64"
        ),
      },
    ];
    await page
      .getByRole("button", { name: "Import folder or ZIP" })
      .press("Enter");
    const importDialog = page.getByRole("dialog", { name: "New Item" });
    if (method === "ZIP") {
      await importDialog.getByLabel("Choose ZIP").setInputFiles({
        name: "research.zip",
        mimeType: "application/zip",
        buffer: Buffer.from(
          await captureZip(
            originals.map(({ path, bytes }) => ({ path, bytes: [...bytes] }))
          )
        ),
      });
    } else {
      await Promise.all(
        originals.map(async ({ path, bytes }) => {
          const filename = testInfo.outputPath(path);
          await mkdir(nodePath.dirname(filename), { recursive: true });
          await writeFile(filename, bytes);
        })
      );
      await importDialog
        .getByLabel("Choose folder")
        .setInputFiles(testInfo.outputPath("research"));
    }
    await expect
      .poll(async () => await includedPaths(importDialog))
      .toContain(entry);
    await importDialog.getByLabel("Title", { exact: true }).fill(title);
    await fillSource(importDialog, { Project: "Research handbook" });
    await importDialog
      .getByRole("button", { name: "Save", exact: true })
      .click();
    await page
      .getByRole("button", { name: `Open Item: ${title}`, exact: true })
      .click();
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
    await expect(
      page.getByRole("region", { name: "When to use" })
    ).toContainText(usage);
    await expect(page.getByRole("list", { name: "Item status" })).toContainText(
      "v2.04"
    );
    await expect(
      inspector(page)
        .getByRole("region", { name: "Source", exact: true })
        .getByText("Research handbook", { exact: true })
    ).toBeVisible();

    const tree = page.getByRole("tree", { name: "Stored files" });
    const entryRow = tree.getByRole("treeitem", {
      name: `${entry} · Entry file`,
      exact: true,
    });
    await expect(entryRow).toContainText("Entry file");
    const preview = page.getByRole("region", { name: "Selected file" });
    await expect(
      preview.getByRole("heading", { name: "Start with the source" })
    ).toBeVisible();
    await preview
      .getByRole("button", { name: "File text", exact: true })
      .click();
    await expect(preview).toContainText("# Start with the source");
    await tree
      .getByRole("treeitem", { name: guide, exact: true })
      .press("Enter");
    await expect(preview).toContainText("Record the quotation verbatim.");
    await tree
      .getByRole("treeitem", {
        name: "research/assets/example.gif",
        exact: true,
      })
      .press("Enter");
    await expect(
      preview.getByRole("img", { name: "example.gif" })
    ).toHaveJSProperty("naturalWidth", 1);

    const pending = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download package" }).press("Enter");
    const download = await pending;
    const zip = new ZipReader(
      new Uint8ArrayReader(await readFile(await download.path()))
    );
    try {
      const entries = await zip.getEntries();
      expect(entries.map(({ filename }) => filename)).toEqual(
        expect.arrayContaining(originals.map(({ path }) => path))
      );
      expect(entries).toHaveLength(originals.length);
      await Promise.all(
        entries.map(async (file) => {
          if (file.directory) {
            throw new Error("Expected an original Skill file");
          }
          const bytes = await file.getData(new Uint8ArrayWriter(), {
            checkCrc32: true,
          });
          expect(Buffer.from(bytes)).toEqual(
            originals.find(({ path }) => path === file.filename)?.bytes
          );
        })
      );
    } finally {
      await zip.close();
    }
  });
}

const dropCapturePath = async (page: Page, path: string) => {
  const heading = page.getByRole("heading", { name: "Library", exact: true });
  await expect(heading).toBeVisible();
  const box = await heading.boundingBox();
  if (box === null) {
    throw new Error("Missing Library drop target");
  }
  const session = await page.context().newCDPSession(page);
  const target = {
    x: Math.round(box.x + box.width / 2),
    y: Math.round(box.y + box.height / 2),
    data: { items: [], files: [path], dragOperationsMask: 1 },
  };
  try {
    await session.send("Input.dispatchDragEvent", {
      ...target,
      type: "dragEnter",
    });
    await session.send("Input.dispatchDragEvent", {
      ...target,
      type: "dragOver",
    });
    await session.send("Input.dispatchDragEvent", { ...target, type: "drop" });
  } finally {
    await session.detach();
  }
};

test("folder and equivalent ZIP capture preview and save the same paths and original bytes", async ({
  page,
  request,
}, testInfo) => {
  const folderName = "Example component";
  const folder = testInfo.outputPath(folderName);
  const files = [
    { path: "README.md", bytes: [239, 187, 191, 116, 32, 13, 10] },
    { path: "media/example.bin", bytes: [0, 13, 255, 42] },
    { path: ".git/config", bytes: [1] },
    { path: "node_modules/dependency/index.js", bytes: [2] },
    { path: "media/.DS_Store", bytes: [3] },
  ];
  await Promise.all(
    files.map(async ({ path: relativePath, bytes }) => {
      const filename = nodePath.join(folder, relativePath);
      await mkdir(nodePath.dirname(filename), { recursive: true });
      await writeFile(filename, Uint8Array.from(bytes));
    })
  );
  const zipPath = testInfo.outputPath(`${folderName}.zip`);
  await writeFile(
    zipPath,
    await captureZip(
      files.map((file) => ({ ...file, path: `${folderName}/${file.path}` }))
    )
  );

  const preview = page.getByRole("dialog", { name: "New Item" });
  const save = async (method: string, checkAccessibility = false) => {
    const skipped = preview
      .getByRole("region", { name: "Skipped files" })
      .getByRole("listitem");
    await expect
      .poll(async () => new Set(await includedPaths(preview)))
      .toEqual(
        new Set([`${folderName}/README.md`, `${folderName}/media/example.bin`])
      );
    // Skipped entries are listed below the common root folder.
    await expect(skipped).toHaveCount(3);
    await expect(skipped).toContainText([
      ".git/",
      "media/.DS_Store",
      "node_modules/",
    ]);
    const titleInput = preview.getByLabel("Title", { exact: true });
    await expect(titleInput).toHaveValue(folderName);
    const title = `${folderName} ${method} ${crypto.randomUUID()}`;
    await titleInput.fill(title);
    if (checkAccessibility) {
      const accessibility = await new AxeBuilder({ page }).analyze();
      expect(accessibility.violations).toEqual([]);
    }
    const response = page.waitForResponse((result) =>
      result.url().endsWith("/api/rpc/items/capture")
    );
    await preview
      .getByRole("button", { name: "Save", exact: true })
      .press("Enter");
    const result = await response;
    expect(result.ok()).toBe(true);
    const saved = responseSchema.parse(await result.json()).json;
    await expect(preview).toHaveCount(0);
    await page
      .getByRole("button", { name: `Open Item: ${title}`, exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: title, exact: true })
    ).toBeVisible();
    const attachments = saved.content.doc.content.map(({ attrs }) => attrs);
    expect(
      attachments.map(({ filename, relativePath }) => ({
        filename,
        relativePath,
      }))
    ).toEqual([
      { filename: "README.md", relativePath: `${folderName}/README.md` },
      {
        filename: "example.bin",
        relativePath: `${folderName}/media/example.bin`,
      },
    ]);
    const originals = await Promise.all(
      attachments.map(async ({ assetId }) => {
        const url = `/api/assets/${assetId}`;
        const denied = await request.get(url);
        expect(denied.status()).toBe(401);
        const original = await page.request.get(url);
        expect(original.ok()).toBe(true);
        return [...(await original.body())];
      })
    );
    expect(originals).toEqual(files.slice(0, 2).map((file) => file.bytes));
    await page.getByRole("link", { name: "Library", exact: true }).click();
  };

  await page
    .getByRole("button", { name: "Import folder or ZIP" })
    .press("Enter");
  await preview.getByLabel("Choose folder").setInputFiles(folder);
  await save("picked folder", true);

  await dropCapturePath(page, folder);
  await save("dropped folder");

  await dropCapturePath(page, zipPath);
  await save("dropped ZIP");
});

test("owner uses the file tree to copy selected source and download its original", async ({
  page,
  context,
  baseURL,
}) => {
  const owner = await ownerClient(context, baseURL);
  const filename = "Örnek component.ts";
  const text = "  const label = 'örnek';\r\n\t// original spaces  \r\n";
  const bytes = Buffer.concat([
    Buffer.from([255, 254]),
    Buffer.from(text, "utf16le"),
  ]);
  const otherSource = `other source\n${"// sample line\n".repeat(1200)}  final line  \r\n`;
  const other = Buffer.from(otherSource);
  const files = [bytes, other].map((original) => ({
    assetId: crypto.randomUUID(),
    file: new File([original], filename, { type: "text/plain" }),
  }));
  const [source, example] = files.map(({ assetId, file }, index) => ({
    type: "file" as const,
    attrs: {
      assetId,
      filename,
      mediaType: file.type,
      size: file.size,
      relativePath: `Project/${index === 0 ? "src" : "examples"}/${filename}`,
    },
  }));
  if (source === undefined || example === undefined) {
    throw new Error("Missing test files");
  }
  const item = await owner.items.capture({
    title: `File tree ${crypto.randomUUID()}`,
    collectionIds: [],
    content: {
      document: {
        version: 1,
        doc: {
          type: "doc",
          // The file tree shows an Item made only of pathed files.
          content: [source, example],
        },
      },
      files,
    },
  });
  await page.goto(`/items/${item.id}`);

  await expect(
    page
      .getByRole("navigation", { name: "Library navigation" })
      .getByRole("button", { name: "New Item", exact: true })
  ).toBeEnabled();
  const filesView = page.getByRole("tree", { name: "Stored files" });
  const project = filesView.getByRole("treeitem", {
    name: "Item overview: Project",
    exact: true,
  });
  // Files alone also read as a list in the page itself.
  await expect(
    page.getByRole("region", { name: "Files" }).getByRole("button").first()
  ).toBeVisible();
  await expect(project).toHaveAttribute("aria-expanded", "true");
  await project.press("ArrowLeft");
  await expect(project).toHaveAttribute("aria-expanded", "false");
  await project.press("ArrowRight");
  await project.press("ArrowDown");
  const src = filesView.getByRole("treeitem", { name: "src", exact: true });
  await expect(src).toBeFocused();
  await src.press("ArrowDown");
  const sourceFile = filesView.getByRole("treeitem", {
    name: `Project/src/${filename}`,
    exact: true,
  });
  await expect(sourceFile).toBeFocused();
  await sourceFile.press("Enter");

  const selected = page.getByRole("region", { name: "Selected file" });
  await expect(
    selected.getByRole("heading", { name: `src/${filename}` })
  ).toHaveAttribute("title", `Project/src/${filename}`);
  await expect(selected.getByText(/TypeScript/u)).toBeVisible();
  await expect(selected.getByText("const label = 'örnek';")).toBeVisible();
  const copy = selected.getByRole("button", { name: `Copy file: ${filename}` });
  await copy.press("Enter");
  await expect
    .poll(
      async () =>
        await page.evaluate(async () => await navigator.clipboard.readText())
    )
    .toBe(text);

  const pending = page.waitForEvent("download");
  await selected
    .getByRole("button", { name: `Download file: ${filename}` })
    .press("Enter");
  const download = await pending;
  expect(download.suggestedFilename()).toBe(filename);
  expect(await readFile(await download.path())).toEqual(bytes);

  await filesView
    .getByRole("treeitem", {
      name: `Project/examples/${filename}`,
      exact: true,
    })
    .press("Enter");
  await expect(
    selected.getByRole("heading", { name: `examples/${filename}` })
  ).toBeVisible();
  await expect(
    selected.getByText("Preview shortened. Copy or download the full file.")
  ).toBeVisible();
  await expect(selected.getByText("final line", { exact: true })).toHaveCount(
    0
  );
  await page.evaluate(() => {
    Object.defineProperty(navigator.clipboard, "writeText", {
      configurable: true,
      value: async () =>
        await Promise.reject(
          new DOMException("Clipboard denied", "NotAllowedError")
        ),
    });
  });
  await copy.press("Enter");
  await expect(page.getByText("Copy failed", { exact: true })).toBeVisible();
  const originalText = selected.getByLabel("Original text", { exact: true });
  await expect(originalText).toBeVisible();
  expect(await originalText.textContent()).toBe(otherSource);
  const accessibility = await new AxeBuilder({ page }).analyze();
  expect(accessibility.violations).toEqual([]);
});

test("owner downloads only the selected Item's original files in one ZIP", async ({
  page,
  context,
  baseURL,
  request,
}) => {
  const owner = await ownerClient(context, baseURL);
  const title = `Örnek package ${crypto.randomUUID()}`;
  const originals = [
    {
      path: "Project/src/örnek.txt",
      bytes: Buffer.from([255, 254, 32, 0, 13, 0, 10, 0]),
    },
    { path: "Project/data/örnek.txt", bytes: Buffer.from([0, 255, 13, 10]) },
  ];
  const files = [
    ...originals,
    { path: "Project/removed.txt", bytes: Buffer.from("retained file") },
  ].map(({ path, bytes }) => {
    const assetId = crypto.randomUUID();
    const file = new File([bytes], nodePath.posix.basename(path), {
      type: "application/octet-stream",
    });
    return {
      upload: { assetId, file },
      node: {
        type: "file" as const,
        attrs: {
          assetId,
          filename: file.name,
          size: file.size,
          mediaType: file.type,
          relativePath: path,
        },
      },
    };
  });
  await owner.items.capture({
    title: `Unrelated package ${crypto.randomUUID()}`,
    collectionIds: [],
    content: {
      kind: "file",
      file: new File(["unrelated"], "unrelated.txt", { type: "text/plain" }),
    },
  });
  const item = await owner.items.capture({
    title,
    collectionIds: [],
    content: {
      document: {
        version: 1,
        doc: {
          type: "doc",
          content: [
            { type: "blockquote", content: files.map(({ node }) => node) },
            {
              type: "linkBlock",
              attrs: { url: `https://example.com/${crypto.randomUUID()}` },
            },
          ],
        },
      },
      files: files.map(({ upload }) => upload),
    },
  });
  const detail = await owner.items.detail({ id: item.id });
  const currentContent = detail.content.doc.content.map((node) =>
    node.type === "blockquote"
      ? { ...node, content: node.content?.slice(0, originals.length) }
      : node
  );
  await owner.items.update({
    id: item.id,
    revision: detail.revision,
    content: {
      document: {
        ...detail.content,
        doc: { ...detail.content.doc, content: currentContent },
      },
      files: [],
    },
  });

  await page.goto(`/items/${item.id}`);
  await expect(
    page
      .getByRole("navigation", { name: "Library navigation" })
      .getByRole("button", { name: "New Item", exact: true })
  ).toBeEnabled();
  const endpoint = `/api/items/${item.id}/package`;
  const responsePending = page.waitForResponse((entry) =>
    entry.url().endsWith(endpoint)
  );
  const downloadPending = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Download original", exact: true })
    .press("Enter");
  const response = await responsePending;
  expect(response.status()).toBe(200);
  expect(response.headers()["cache-control"]).toBe("private, no-store");
  expect(response.headers()["content-type"]).toBe("application/zip");
  expect(response.headers()["content-disposition"]).toMatch(/^attachment;/u);
  const download = await downloadPending;
  expect(download.suggestedFilename()).toBe(`${title}.zip`);
  const zip = new ZipReader(
    new Uint8ArrayReader(await readFile(await download.path()))
  );
  try {
    const entries = await zip.getEntries();
    expect(entries).toHaveLength(originals.length);
    expect(entries.map(({ filename }) => filename)).toEqual(
      expect.arrayContaining(originals.map(({ path }) => path))
    );
    await Promise.all(
      entries.map(async (entry) => {
        if (entry.directory) {
          throw new Error("Expected a stored file");
        }
        const bytes = await entry.getData(new Uint8ArrayWriter(), {
          checkCrc32: true,
        });
        expect(Buffer.from(bytes)).toEqual(
          originals.find(({ path }) => path === entry.filename)?.bytes
        );
      })
    );
  } finally {
    await zip.close();
  }
  const anonymous = await request.get(endpoint);
  expect(anonymous.status()).toBe(401);
  await owner.items.trash({ id: item.id });
  const trashed = await page.request.get(endpoint);
  expect(trashed.status()).toBe(404);
});

test("an Archived Item with one unpathed file offers its original and package downloads", async ({
  page,
  context,
  baseURL,
}) => {
  const owner = await ownerClient(context, baseURL);
  const item = await owner.items.capture({
    title: `Single package ${crypto.randomUUID()}`,
    collectionIds: [],
    content: {
      kind: "file",
      file: new File(["single file\r\n"], "original.txt", {
        type: "text/plain",
      }),
    },
  });
  await owner.items.archive({ id: item.id });
  await page.goto(`/items/${item.id}`);
  await expect(
    page
      .getByRole("navigation", { name: "Library navigation" })
      .getByRole("button", { name: "New Item", exact: true })
  ).toBeEnabled();
  const content = page.getByRole("region", { name: "Content", exact: true });
  await expect(
    content.getByText("original.txt", { exact: true })
  ).toBeVisible();
  // One unpathed file is shown in Content, not a file tree; Download original
  // returns its original bytes and the package endpoint still serves it.
  const pending = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Download original", exact: true })
    .press("Enter");
  const download = await pending;
  expect(download.suggestedFilename()).toBe("original.txt");
  expect(await readFile(await download.path(), "utf-8")).toBe(
    "single file\r\n"
  );
  const packaged = await page.request.get(`/api/items/${item.id}/package`);
  expect(packaged.ok()).toBe(true);
  const zip = new ZipReader(new Uint8ArrayReader(await packaged.body()));
  try {
    const [entry] = await zip.getEntries();
    expect(entry?.filename).toBe("original.txt");
  } finally {
    await zip.close();
  }
});

test("an Archived Item can be unarchived with a stored file open", async ({
  page,
  context,
  baseURL,
}) => {
  const owner = await ownerClient(context, baseURL);
  const title = `Archive source ${crypto.randomUUID()}`;
  const item = await owner.items.capture({
    title,
    collectionIds: [],
    content: {
      kind: "file",
      relativePath: "src/original.txt",
      file: new File(["archived source"], "original.txt", {
        type: "text/plain",
      }),
    },
  });
  await owner.items.archive({ id: item.id });
  await page.goto(`/items/${item.id}`);

  const notice = page.getByRole("region", {
    name: "Archived Item",
    exact: true,
  });
  await expect(
    notice.getByRole("button", { name: "Unarchive", exact: true })
  ).toBeEnabled();
  await page
    .getByRole("treeitem", { name: "src/original.txt", exact: true })
    .press("Enter");
  const selected = page.getByRole("region", { name: "Selected file" });
  await expect(selected).toContainText("archived source");
  await expect(notice).toBeInViewport();
  await notice
    .getByRole("button", { name: "Unarchive", exact: true })
    .press("Enter");
  await expect(notice).toHaveCount(0);
  await expect(selected).toContainText("archived source");
});

test("mixed Content keeps its Collection navigation when a file is open", async ({
  page,
  context,
  baseURL,
}) => {
  const owner = await ownerClient(context, baseURL);
  const title = `Mixed sources ${crypto.randomUUID()}`;
  const collection = await owner.collections.create({
    name: title,
    parentId: null,
  });
  await owner.items.capture({
    title: "Companion Item",
    collectionIds: [collection.id],
    content: { kind: "text", text: "Another Item in the Collection" },
  });
  const item = await owner.items.capture({
    title,
    collectionIds: [collection.id],
    content: [
      { kind: "text", text: "Notes about the sources" },
      ...["one", "two"].map((name) => ({
        kind: "file" as const,
        relativePath: `src/${name}.txt`,
        file: new File([name], `${name}.txt`, { type: "text/plain" }),
      })),
    ],
  });
  await page.goto(`/items/${item.id}?from=${collection.id}`);
  const navigation = page.getByRole("navigation", {
    name: "Items in this Collection",
    exact: true,
  });
  await expect(
    navigation.getByRole("link", { name: "Next Item", exact: true })
  ).toBeVisible();
  await page
    .getByRole("treeitem", { name: "src/one.txt", exact: true })
    .press("Enter");
  await expect(
    page.getByRole("region", { name: "Selected file" })
  ).toContainText("one");
  await expect(
    page.getByRole("region", { name: "Content", exact: true })
  ).toContainText("Notes about the sources");
  await expect(
    navigation.getByRole("link", { name: "Next Item", exact: true })
  ).toBeVisible();
});

test("a storage read failure leaves no package to download and the owner can retry", async ({
  page,
  context,
  baseURL,
}) => {
  const owner = await ownerClient(context, baseURL);
  const item = await owner.items.capture({
    title: `Package retry ${crypto.randomUUID()}`,
    collectionIds: [],
    content: ["first", "second"].map((name) => ({
      kind: "file" as const,
      relativePath: `src/${name}.txt`,
      file: new File([`${name} file\r\n`], `${name}.txt`, {
        type: "text/plain",
      }),
    })),
  });
  const detail = await owner.items.detail({ id: item.id });
  const failing = detail.content.doc.content.find(
    (node) =>
      node.type === "file" && node.attrs.relativePath === "src/second.txt"
  );
  if (failing?.type !== "file") {
    throw new Error("Missing stored test file");
  }
  const failure = new URL("/__test_fail_get", process.env.S3_ENDPOINT);
  failure.searchParams.set("assetId", failing.attrs.assetId);
  await page.goto(`/items/${item.id}`);
  await expect(
    page
      .getByRole("navigation", { name: "Library navigation" })
      .getByRole("button", { name: "New Item", exact: true })
  ).toBeEnabled();
  const action = page.getByRole("button", { name: "Download package" });
  const downloads: string[] = [];
  page.on("download", (download) => {
    downloads.push(download.suggestedFilename());
  });
  const toggle = await fetch(failure, { method: "PUT" });
  expect(toggle.ok).toBe(true);
  try {
    await action.press("Enter");
    await expect(page.getByText("Download failed. Try again.")).toBeVisible();
    await expect(action).toBeEnabled();
    expect(downloads).toEqual([]);
  } finally {
    await fetch(failure, { method: "DELETE" });
  }
  const pending = page.waitForEvent("download");
  await action.press("Enter");
  const download = await pending;
  expect(await download.failure()).toBeNull();
});

test("a package preserves legacy files with colliding or invalid names and rejects conflicting explicit paths", async ({
  page,
  context,
  baseURL,
}) => {
  const owner = await ownerClient(context, baseURL);
  const item = await owner.items.capture({
    title: `Legacy package paths ${crypto.randomUUID()}`,
    collectionIds: [],
    content: [
      { kind: "file", file: new File(["unpathed"], "same.txt") },
      {
        kind: "file",
        relativePath: "same.txt",
        file: new File(["explicit"], "same.txt"),
      },
      {
        kind: "file",
        relativePath: "_files/kept.txt",
        file: new File(["kept"], "kept.txt"),
      },
      {
        kind: "file",
        file: new File(["legacy"], "notes: draft.md"),
      },
    ],
  });
  await page.goto(`/items/${item.id}`);
  await expect(
    page
      .getByRole("navigation", { name: "Library navigation" })
      .getByRole("button", { name: "New Item", exact: true })
  ).toBeEnabled();
  const action = page.getByRole("button", {
    name: "Download original",
    exact: true,
  });
  const endpoint = `/api/items/${item.id}/package`;
  const originalPackage = page.waitForResponse((entry) =>
    entry.url().endsWith(endpoint)
  );
  const pending = page.waitForEvent("download");
  await action.press("Enter");
  const originalResponse = await originalPackage;
  expect(originalResponse.status()).toBe(200);
  const download = await pending;
  const zip = new ZipReader(
    new Uint8ArrayReader(await readFile(await download.path()))
  );
  try {
    const files = await zip.getEntries();
    const entries = await Promise.all(
      files.map(async (entry) => {
        if (entry.directory) {
          throw new Error("Expected a stored file");
        }
        return [
          entry.filename,
          await entry.getData(new Uint8ArrayWriter(), { checkCrc32: true }),
        ] as const;
      })
    );
    expect(Object.fromEntries(entries)).toEqual({
      "same.txt": new TextEncoder().encode("explicit"),
      "_files/kept.txt": new TextEncoder().encode("kept"),
      "_files-2/1/same.txt": new TextEncoder().encode("unpathed"),
      "_files-2/2/notes%3A%20draft.md": new TextEncoder().encode("legacy"),
    });
  } finally {
    await zip.close();
  }

  const detail = await owner.items.detail({ id: item.id });
  await owner.items.update({
    id: item.id,
    revision: detail.revision,
    content: {
      document: {
        ...detail.content,
        doc: {
          ...detail.content.doc,
          content: detail.content.doc.content.map((node) =>
            node.type === "file" &&
            (node.attrs.relativePath === undefined ||
              node.attrs.relativePath === null)
              ? {
                  ...node,
                  attrs: { ...node.attrs, relativePath: "same.txt/child.txt" },
                }
              : node
          ),
        },
      },
      files: [],
    },
  });
  const responsePending = page.waitForResponse((entry) =>
    entry.url().endsWith(endpoint)
  );
  await action.press("Enter");
  const response = await responsePending;
  expect(response.status()).toBe(409);
  await expect(
    page.getByText("Rename conflicting file paths and try again.")
  ).toBeVisible();
});

test("owner can download a stored binary file from the tree", async ({
  page,
  context,
  baseURL,
}) => {
  const owner = await ownerClient(context, baseURL);
  const bytes = Buffer.from([0, 255, 65, 13, 10]);
  const item = await owner.items.capture({
    title: `Binary file ${crypto.randomUUID()}`,
    collectionIds: [],
    content: {
      kind: "file",
      relativePath: "media/sample.bin",
      file: new File([bytes], "sample.bin", {
        type: "application/octet-stream",
      }),
    },
  });
  await page.goto(`/items/${item.id}`);
  await expect(
    page
      .getByRole("navigation", { name: "Library navigation" })
      .getByRole("button", { name: "New Item", exact: true })
  ).toBeEnabled();
  const tree = page.getByRole("tree", { name: "Stored files" });
  await tree.getByRole("treeitem", { name: "media/sample.bin" }).press("Enter");
  const selected = page.getByRole("region", { name: "Selected file" });
  await expect(
    selected.getByText("application/octet-stream", { exact: true })
  ).toBeVisible();
  await expect(selected.getByRole("button", { name: /Copy/u })).toHaveCount(0);
  const pending = page.waitForEvent("download");
  await selected
    .getByRole("button", { name: "Download file: sample.bin" })
    .press("Enter");
  const download = await pending;
  expect(download.suggestedFilename()).toBe("sample.bin");
  expect(await readFile(await download.path())).toEqual(bytes);
});

test("an external-only Item offers its link without stored file actions", async ({
  page,
  context,
  baseURL,
}) => {
  const owner = await ownerClient(context, baseURL);
  const url = "https://files.example.invalid/external.txt";
  const item = await owner.items.capture({
    title: `External link ${crypto.randomUUID()}`,
    collectionIds: [],
    content: { kind: "link", url },
    allowDuplicate: true,
  });
  await page.goto(`/items/${item.id}`);
  const content = page.getByRole("region", { name: "Content", exact: true });
  await expect(content.getByRole("link", { name: url })).toHaveAttribute(
    "href",
    url
  );
  await expect(
    content.getByText("External link · Not stored in Library")
  ).toBeVisible();
  await expect(page.getByRole("tree", { name: "Stored files" })).toHaveCount(0);
  await expect(
    content.getByRole("button", { name: /Copy|Download/u })
  ).toHaveCount(0);
});

test("ZIP capture keeps the preview and rolls back storage when one upload fails", async ({
  page,
  request,
}) => {
  const { S3_BUCKET: bucket, S3_ENDPOINT: endpoint } = process.env;
  if (bucket === undefined || endpoint === undefined) {
    throw new Error("Missing isolated storage fixture");
  }
  const failure = new URL("/__test_fail_put?after=1", endpoint).href;
  const listObjects = async () => {
    const listing = await request.get(
      new URL(`${bucket}/?list-type=2`, endpoint).href
    );
    expect(listing.ok()).toBe(true);
    const xml = await listing.text();
    return [...xml.matchAll(/<Key>(?<key>[^<]+)<\/Key>/gu)].map(
      (match) => match.groups?.key
    );
  };
  const before = await listObjects();
  const title = `Original files after retry ${crypto.randomUUID()}`;
  const files = [
    { path: "README.md", bytes: [13, 10] },
    { path: "subdir/backup.bin", bytes: [0, 255] },
  ];
  await page
    .getByRole("button", { name: "Import folder or ZIP" })
    .press("Enter");
  const preview = page.getByRole("dialog", { name: "New Item" });
  await preview.getByLabel("Choose ZIP").setInputFiles({
    name: "Source.zip",
    mimeType: "application/zip",
    buffer: Buffer.from(await captureZip(files)),
  });
  await preview.getByLabel("Title", { exact: true }).fill(title);
  const included = async () => new Set(await includedPaths(preview));
  const save = preview.getByRole("button", { name: "Save", exact: true });
  await expect.poll(included).toEqual(new Set(files.map(({ path }) => path)));
  try {
    const enabledFailure = await request.put(failure);
    expect(enabledFailure.ok()).toBe(true);
    await save.click();
    await expect(preview.getByRole("alert")).toHaveText(
      /^Couldn’t save Item\s*Your draft is still here\.$/u
    );
    expect(await listObjects()).toEqual(before);
  } finally {
    const disabledFailure = await request.delete(failure);
    expect(disabledFailure.ok()).toBe(true);
  }
  const inbox = await page.context().newPage();
  try {
    await inbox.goto("/inbox");
    await expect(
      inbox.getByRole("heading", { name: "Inbox", exact: true })
    ).toBeVisible();
    await expect(
      inbox.getByRole("link", { name: title, exact: true })
    ).toHaveCount(0);
    await expect(preview.getByLabel("Title", { exact: true })).toHaveValue(
      title
    );
    await expect.poll(included).toEqual(new Set(files.map(({ path }) => path)));
    await preview
      .getByRole("button", { name: "Retry save", exact: true })
      .click();
    await expect(preview).toHaveCount(0);
    await inbox.reload();
    await revealRow(inboxEntry(inbox, title));
    await expect(inboxEntry(inbox, title)).toHaveCount(1);
  } finally {
    await inbox.close();
  }
});
const samples = [
  {
    filename: "pixel.png",
    type: "image/png",
    kind: "image",
    bytes: [
      ...Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAADUlEQVQImWMQck3/DwAC6QG+MU8cLwAAAABJRU5ErkJggg==",
        "base64"
      ),
    ],
  },
  {
    filename: "original.bin",
    type: "application/octet-stream",
    kind: "file",
    bytes: [0, 255, 65, 13, 10],
  },
];
test("capture lets users correct Content kind and preserves code context", async ({
  page,
}) => {
  await paste(page, "SELECT title FROM item");
  const dialog = page.getByRole("dialog", { name: "New Item" });
  await showToolbar(dialog);
  await dialog.getByLabel("Content", { exact: true }).click();
  await toolbarMenu(dialog, "Insert", "Code block");
  await dialog.getByLabel("Language").fill("SQL");
  await dialog.getByLabel("Filename").fill("query.sql");
  await dialog.getByLabel("Usage").fill("List titles");
  await dialog.locator(".content-editor pre").click();
  await page.keyboard.press(
    process.platform === "darwin" ? "Meta+ArrowRight" : "End"
  );
  await page.keyboard.insertText(" WHERE active");
  await expect(dialog.getByLabel("Language")).toHaveValue("SQL");
  await expect(dialog.getByLabel("Filename")).toHaveValue("query.sql");
  const response = page.waitForResponse((result) =>
    result.url().endsWith("/api/rpc/items/capture")
  );
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  const result = await response;
  expect(result.ok()).toBe(true);
  expect(await result.json()).toMatchObject({
    json: {
      content: {
        version: 1,
        doc: {
          content: [
            {
              type: "codeBlock",
              attrs: {
                language: "SQL",
                filename: "query.sql",
                usage: "List titles",
              },
              content: [
                { type: "text", text: "SELECT title FROM item WHERE active" },
              ],
            },
          ],
        },
      },
    },
  });
  await expect(dialog).toHaveCount(0);
});

test("corrects a URL block to Text and Code and back without changing its value", async ({
  page,
}) => {
  const url = `https://example.test/kind-correction-${crypto.randomUUID()}`;
  await paste(page, url);
  const dialog = page.getByRole("dialog", { name: "New Item" });
  const editor = dialog.getByLabel("Content", { exact: true });
  await showToolbar(dialog);
  await editor
    .locator("[data-node-view-wrapper]")
    .click({ position: { x: 3, y: 3 } });
  await dialog.getByLabel("Block style", { exact: true }).selectOption("text");
  await expect(editor.locator("p")).toHaveText(url);
  await toolbarMenu(dialog, "Insert", "Code block");
  await expect(editor.locator("pre code")).toHaveText(url);
  await toolbarMenu(dialog, "Insert", "Link block");
  await expect(dialog.getByLabel("Link URL", { exact: true })).toHaveValue(url);
  await expect(editor.locator("p")).toHaveCount(0);
  await expect(editor).toBeFocused();
  const link = dialog.getByLabel("Link URL", { exact: true });
  await link.click();
  await expect(link).toBeFocused();
  await link.fill("Not a URL");
  await expect(link).toHaveValue("Not a URL");
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog.getByRole("alert")).toContainText(
    "Enter a full URL, for example https://example.com."
  );
  await expect(link).toHaveAttribute("aria-invalid", "true");
  await link.fill(url);
  await expect(link).toHaveValue(url);
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog).toHaveCount(0);
});

test("dual-format clipboard keeps plain text in code and on explicit plain paste", async ({
  page,
}) => {
  await page
    .getByRole("navigation", { name: "Library navigation" })
    .getByRole("button", { name: "New Item", exact: true })
    .click();
  const dialog = page.getByRole("dialog", { name: "New Item" });
  const editor = dialog.getByLabel("Content", { exact: true });
  await expect(editor).toBeFocused();
  const plain = "  first\n\tsecond\n";
  // Exercise paste events with both clipboard formats in Chromium, including
  // ProseMirror's explicit plain-paste mode independently of OS shortcuts.
  const pasteBothFormats = async () => {
    await editor.evaluate((element, text) => {
      const data = new DataTransfer();
      data.setData("text/plain", text);
      data.setData("text/html", "<p><strong>HTML alternative</strong></p>");
      element.dispatchEvent(
        new ClipboardEvent("paste", {
          clipboardData: data,
          bubbles: true,
          cancelable: true,
        })
      );
    }, plain);
  };
  await toolbarMenu(dialog, "Insert", "Code block");
  await expect(editor).toBeFocused();
  await pasteBothFormats();
  await expect(editor.locator("pre code")).toHaveText(plain);
  await toolbarMenu(dialog, "Insert", "Add paragraph");
  await expect(editor).toBeFocused();
  await page.keyboard.down("Shift");
  await pasteBothFormats();
  await page.keyboard.up("Shift");
  await expect(editor.locator("p")).toHaveText(plain);
  await toolbarMenu(dialog, "Insert", "Add paragraph");
  await expect(editor).toBeFocused();
  await pasteBothFormats();
  await expect(editor.locator("strong")).toHaveText("HTML alternative");
  const response = page.waitForResponse((entry) =>
    entry.url().endsWith("/api/rpc/items/capture")
  );
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  const result = await response;
  expect(result.ok()).toBe(true);
  expect(await result.json()).toMatchObject({
    json: {
      content: {
        doc: {
          content: [
            { type: "codeBlock", content: [{ type: "text", text: plain }] },
            { type: "paragraph", content: [{ type: "text", text: plain }] },
            {
              type: "paragraph",
              content: [
                {
                  type: "text",
                  text: "HTML alternative",
                  marks: [{ type: "bold" }],
                },
              ],
            },
          ],
        },
      },
    },
  });
});

test("invalid Source URL explains how to correct the draft", async ({
  page,
}) => {
  await paste(page, "Reference notes");
  const dialog = page.getByRole("dialog", { name: "New Item" });
  await fillSource(dialog, { URL: "not a URL" });
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog.getByRole("alert")).toContainText(
    "Enter an HTTP or HTTPS URL."
  );
  await expect(dialog.getByLabel("Source URL", { exact: true })).toHaveValue(
    "not a URL"
  );
  await dialog
    .getByLabel("Source URL", { exact: true })
    .fill(`https://example.invalid/correction-${crypto.randomUUID()}`);
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog).toHaveCount(0);
});

test("image clipboard paste opens capture and additional file paste stays in dialog", async ({
  page,
}) => {
  await page.setViewportSize({ width: 680, height: 760 });
  const [sample] = samples;
  if (!sample) {
    throw new Error("Missing sample image");
  }
  await page.evaluate(async ({ bytes, type }) => {
    await navigator.clipboard.write([
      new ClipboardItem({
        [type]: new Blob([Uint8Array.from(bytes)], { type }),
      }),
    ]);
  }, sample);
  await page.keyboard.press("ControlOrMeta+V");
  const dialog = page.getByRole("dialog", { name: "New Item" });
  await expect(dialog.getByLabel("File path").first()).toBeVisible();
  // The aside's draft tile repeats the first image; count the document's.
  const previews = dialog
    .getByLabel("Content", { exact: true })
    .getByRole("img", { name: /Preview:/u });
  await expect(previews).toHaveCount(1);
  await expect(previews.first()).toBeVisible();
  await expect
    .poll(
      async () =>
        await previews
          .first()
          .evaluate(
            (image) => image instanceof HTMLImageElement && image.naturalWidth
          )
    )
    .toBeGreaterThan(0);
  await expect(
    dialog.getByRole("button", { name: "Save", exact: true })
  ).toBeFocused();
  await page.keyboard.press("ControlOrMeta+V");
  await expect(dialog.getByLabel("File path").nth(1)).toBeVisible();
  await expect(previews).toHaveCount(2);
  await expect(previews.last()).toBeVisible();
  await expect(dialog).toHaveCount(1);
  await expect(
    dialog.getByRole("button", { name: "Save", exact: true })
  ).toBeInViewport();
  const response = page.waitForResponse((result) =>
    result.url().endsWith("/api/rpc/items/capture")
  );
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  const result = await response;
  expect(result.ok()).toBe(true);
  const stored = responseSchema.parse(await result.json()).json.content.doc
    .content;
  expect(stored.map(({ type }) => type)).toEqual(["image", "image"]);
  await expect(dialog).toHaveCount(0);
});

test("capture retains every pasted file and offers reliable multiple-file selection", async ({
  page,
}) => {
  await page
    .getByRole("navigation", { name: "Library navigation" })
    .getByRole("button", { name: "New Item", exact: true })
    .click();
  const dialog = page.getByRole("dialog", { name: "New Item" });
  const editor = dialog.getByLabel("Content", { exact: true });
  await expect(editor).toBeFocused();
  await editor.evaluate((element, files) => {
    const clipboardData = new DataTransfer();
    for (const { filename, bytes, type } of files) {
      clipboardData.items.add(
        new File([Uint8Array.from(bytes)], filename, { type })
      );
    }
    element.dispatchEvent(
      new ClipboardEvent("paste", {
        clipboardData,
        bubbles: true,
        cancelable: true,
      })
    );
  }, samples);
  await Promise.all(
    samples.map(async ({ filename }) => {
      await expect(editor.getByText(fileLabel(filename))).toBeVisible();
    })
  );
  await expect(
    dialog.getByText(
      "Some browsers paste only one file. Choose or drop multiple files instead.",
      { exact: true }
    )
  ).toBeVisible();
  const chosen = samples.map((sample) => ({
    ...sample,
    filename: `chosen-${sample.filename}`,
  }));
  const chooser = page.waitForEvent("filechooser");
  await toolbarMenu(dialog, "Insert", "Choose files", { keyboard: true });
  const fileChooser = await chooser;
  await fileChooser.setFiles(
    chosen.map(({ filename, type, bytes }) => ({
      name: filename,
      mimeType: type,
      buffer: Buffer.from(bytes),
    }))
  );
  await Promise.all(
    chosen.map(async ({ filename }) => {
      await expect(editor.getByText(fileLabel(filename))).toBeVisible();
    })
  );
  const expected = [...samples, ...chosen];
  const response = page.waitForResponse((result) =>
    result.url().endsWith("/api/rpc/items/capture")
  );
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  const result = await response;
  expect(result.ok()).toBe(true);
  const stored = responseSchema.parse(await result.json()).json.content.doc
    .content;
  expect(stored.map(({ attrs }) => attrs.filename)).toEqual(
    expected.map(({ filename }) => filename)
  );
  await Promise.all(
    expected.map(async (sample, index) => {
      const file = stored[index];
      if (!file) {
        throw new Error("Missing original attachment");
      }
      const downloaded = await page.request.get(
        `/api/assets/${file.attrs.assetId}`
      );
      expect(downloaded.ok()).toBe(true);
      expect([...(await downloaded.body())]).toEqual(sample.bytes);
    })
  );
  await expect(dialog).toHaveCount(0);
});

for (const sample of samples) {
  test(`single ${sample.kind} drop saves original bytes`, async ({
    page,
    request,
  }) => {
    const dialog = page.getByRole("dialog", { name: "New Item" });
    // The browser receives a native File in an OS-drop-shaped DataTransfer.
    const transfer = await page.evaluateHandle(({ filename, bytes, type }) => {
      const data = new DataTransfer();
      data.items.add(new File([Uint8Array.from(bytes)], filename, { type }));
      return data;
    }, sample);
    await page
      .getByRole("heading", { name: "Library" })
      .dispatchEvent("drop", { dataTransfer: transfer });
    // The aside's draft tile repeats the file; check the document's block.
    const document = dialog.getByLabel("Content", { exact: true });
    await expect(document.getByText(fileLabel(sample.filename))).toBeVisible();
    if (sample.kind === "image") {
      const preview = document.getByRole("img", {
        name: `Preview: ${sample.filename}`,
      });
      await expect(preview).toBeVisible();
      await expect
        .poll(
          async () =>
            await preview.evaluate(
              (image) => image instanceof HTMLImageElement && image.naturalWidth
            )
        )
        .toBeGreaterThan(0);
    }
    const response = page.waitForResponse((result) =>
      result.url().endsWith("/api/rpc/items/capture")
    );
    await dialog.getByRole("button", { name: "Save", exact: true }).click();
    const result = await response;
    expect(result.ok()).toBe(true);
    const saved = responseSchema.parse(await result.json());
    const [file] = saved.json.content.doc.content;
    if (!file) {
      throw new Error("Expected stored attachment.");
    }
    expect(file).toMatchObject({
      attrs: { filename: sample.filename },
      type: sample.kind,
    });
    const downloaded = await page.request.get(
      `/api/assets/${file.attrs.assetId}`
    );
    expect(downloaded.ok()).toBe(true);
    const bytes = await downloaded.body();
    expect([...bytes]).toEqual(sample.bytes);
    await expect(dialog).toHaveCount(0);
    const denied = await request.get(`/api/assets/${file.attrs.assetId}`);
    expect(denied.status()).toBe(401);
  });
}

test("mixed capture saves and reopens original Content, actions and metadata after a failed submission", async ({
  page,
  request,
}) => {
  const dialog = page.getByRole("dialog", { name: "New Item" });
  const linkSource = `http://localhost/mixed-link-${crypto.randomUUID()}`;
  const explicitSource = `http://localhost/mixed-source-${crypto.randomUUID()}`;
  await paste(page, linkSource);
  await dialog.getByLabel("Title", { exact: true }).fill("Original link");
  await dialog
    .getByRole("button", { name: "Save", exact: true })
    .press("Enter");
  await expect(dialog).toHaveCount(0);
  await paste(page, explicitSource);
  await dialog.getByLabel("Title", { exact: true }).fill("Original Source");
  await dialog
    .getByRole("button", { name: "Save", exact: true })
    .press("Enter");
  await expect(dialog).toHaveCount(0);
  await paste(page, "Original mixed text");
  await showToolbar(dialog);
  await dialog.getByLabel("Content", { exact: true }).click();
  await toolbarMenu(dialog, "Insert", "Add paragraph", { keyboard: true });
  await expect(dialog.getByLabel("Content", { exact: true })).toBeFocused();
  await toolbarMenu(dialog, "Insert", "Code block", { keyboard: true });
  await paste(page, "const x = 1;\n");
  await dialog.getByLabel("Language", { exact: true }).fill("TypeScript");
  await dialog.getByLabel("Filename", { exact: true }).fill("x.ts");
  await dialog.getByLabel("Usage", { exact: true }).fill("Navigation module");
  await toolbarMenu(dialog, "Insert", "Add paragraph", { keyboard: true });
  await expect(dialog.getByLabel("Content", { exact: true })).toBeFocused();
  await page.keyboard.press("ControlOrMeta+b");
  await page.keyboard.type("Formatted mixed paragraph");
  await page.keyboard.press("ControlOrMeta+b");
  await expect(dialog.locator(".content-editor strong")).toHaveText(
    "Formatted mixed paragraph"
  );
  await toolbarMenu(dialog, "Insert", "Add paragraph", { keyboard: true });
  await expect(dialog.getByLabel("Content", { exact: true })).toBeFocused();
  await toolbarMenu(dialog, "Insert", "Link block", { keyboard: true });
  await settleEditorFocus(page);
  await dialog.getByLabel("Link URL", { exact: true }).fill(linkSource);
  await dialog.getByLabel("Choose a file").setInputFiles(
    samples.map((sample) => ({
      name: sample.filename,
      mimeType: sample.type,
      buffer: Buffer.from(sample.bytes),
    }))
  );
  await settleEditorFocus(page);
  await dialog.getByLabel("File path").first().fill("images/pixel.png");
  await dialog.getByLabel("File path").nth(1).fill("src/original.bin");
  await fillSource(dialog, {
    URL: explicitSource,
    Project: "Library",
    Commit: "abc123",
    Document: "Reference",
  });
  await dialog.getByLabel("Notes", { exact: true }).fill("My context");
  await chooseDestination(dialog, "Design", { add: true, keyboard: true });
  await chooseDestination(dialog, "Engineering", {
    add: true,
    keyboard: true,
  });
  await expectDestination(dialog, "Design", { others: ["Engineering"] });
  await page.route(
    "**/api/rpc/items/capture",
    async (route) => {
      await route.abort("failed");
    },
    { times: 1 }
  );
  const save = dialog.getByRole("button", { name: /^(?:Save|Retry save)$/u });
  await save.press("Enter");
  await expect(dialog.getByRole("alert")).toContainText(
    /Couldn’t save Item\s*Your draft is still here\./u
  );
  await expect(dialog.getByLabel("Notes", { exact: true })).toHaveValue(
    "My context"
  );
  await expect(dialog.getByLabel("File path").nth(1)).toHaveValue(
    "src/original.bin"
  );
  await expect(dialog.locator(".content-editor pre code")).toHaveText(
    "const x = 1;\n"
  );
  const warning = duplicateDecision(dialog);
  const createSeparate = dialog.getByRole("button", {
    name: "Create separate Item",
  });
  await save.press("Enter");
  await expect(
    warning.getByRole("link", { name: "Open existing Original link" })
  ).toBeVisible();
  await expect(
    warning.getByRole("link", { name: "Open existing Original Source" })
  ).toBeVisible();
  await page.route(
    "**/api/rpc/items/capture",
    async (route) => {
      await route.abort("failed");
    },
    { times: 1 }
  );
  await createSeparate.press("Enter");
  await expect(warning).toHaveCount(0);
  await expect(dialog.getByRole("alert")).toContainText(
    /Couldn’t save Item\s*Your draft is still here\./u
  );
  await expect(dialog.getByLabel("File path").nth(1)).toHaveValue(
    "src/original.bin"
  );
  await save.press("Enter");
  await expect(
    warning.getByRole("link", { name: "Open existing Original link" })
  ).toBeVisible();
  await expect(
    warning.getByRole("link", { name: "Open existing Original Source" })
  ).toBeVisible();
  const response = page.waitForResponse((result) =>
    result.url().endsWith("/api/rpc/items/capture")
  );
  await createSeparate.press("Enter");
  const result = await response;
  expect(result.ok()).toBe(true);
  const saved = z
    .object({
      json: z.object({
        id: z.uuid(),
        content: z.object({
          version: z.literal(1),
          doc: z.object({
            content: z.array(
              z
                .object({
                  type: z.string(),
                  attrs: z
                    .object({ assetId: z.uuid().optional() })
                    .loose()
                    .optional(),
                })
                .loose()
            ),
          }),
        }),
        sources: z.array(z.object({ url: z.string() }).loose()),
        notes: z.string(),
        collectionIds: z.array(z.uuid()),
      }),
    })
    .parse(await result.json()).json;
  expect(saved).toMatchObject({
    notes: "My context",
    content: {
      version: 1,
      doc: {
        content: [
          {
            type: "paragraph",
            content: [{ type: "text", text: "Original mixed text" }],
          },
          {
            type: "codeBlock",
            attrs: {
              language: "TypeScript",
              filename: "x.ts",
              usage: "Navigation module",
            },
            content: [{ type: "text", text: "const x = 1;\n" }],
          },
          {
            type: "paragraph",
            content: [
              {
                type: "text",
                text: "Formatted mixed paragraph",
                marks: [{ type: "bold" }],
              },
            ],
          },
          { type: "linkBlock", attrs: { url: linkSource } },
          {
            type: "image",
            attrs: { filename: "pixel.png", relativePath: "images/pixel.png" },
          },
          {
            type: "file",
            attrs: {
              filename: "original.bin",
              relativePath: "src/original.bin",
            },
          },
        ],
      },
    },
    sources: [
      {
        url: explicitSource,
        project: "Library",
        commit: "abc123",
        document: "Reference",
      },
      { url: linkSource },
    ],
  });
  expect(saved.collectionIds).toHaveLength(2);
  await Promise.all(
    samples.map(async (sample, index) => {
      const entry = saved.content.doc.content[index + 4];
      const downloaded = await page.request.get(
        `/api/assets/${entry?.attrs?.assetId}`
      );
      expect(downloaded.ok()).toBe(true);
      expect([...(await downloaded.body())]).toEqual(sample.bytes);
    })
  );
  await expect(dialog).toHaveCount(0);
  execFileSync("bun", [
    fileURLToPath(new URL("fixtures/item-detail-metadata.ts", import.meta.url)),
    saved.id,
  ]);
  await page
    .getByRole("button", {
      name: "Open Item: Original mixed text",
      exact: true,
    })
    .press("Enter");
  await expect(page).toHaveURL(`/items/${saved.id}`);
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Original mixed text", exact: true })
  ).toBeVisible();
  await expect(
    page.getByText("A stored description", { exact: true })
  ).toBeVisible();
  const content = page.getByRole("region", { name: "Content", exact: true });
  await expect(
    content.getByText("Original mixed text", { exact: true })
  ).toBeVisible();
  await expect(
    content.getByText("const x = 1;", { exact: false })
  ).toBeVisible();
  await expect(content.getByText("x.ts", { exact: true })).toBeVisible();
  await expect(
    content.getByText("Navigation module", { exact: true })
  ).toBeVisible();
  await expect(content.locator("strong")).toHaveText(
    "Formatted mixed paragraph"
  );
  const image = content.getByRole("img", { name: "pixel.png" });
  await expect(image).toBeVisible();
  const inspect = content.getByRole("button", {
    name: "Inspect image: pixel.png",
  });
  await expect(inspect).toBeVisible();
  // The image viewer replaces the page and starts focus at Back to Item.
  const viewer = page.getByRole("region", { name: "Original image" });
  const back = page.getByRole("button", { name: "Back to Item" });
  // Retries the key: the reloaded page may still be hydrating.
  await expect(async () => {
    if (!(await viewer.isVisible())) {
      await inspect.press("Enter", { timeout: 1000 });
    }
    await expect(viewer).toBeVisible({ timeout: 1000 });
  }).toPass();
  await expect(back).toBeFocused();
  await expect(viewer.getByRole("img", { name: "pixel.png" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Zoom in" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Zoom out" })).toBeVisible();
  const imageAccessibility = await new AxeBuilder({ page }).analyze();
  expect(imageAccessibility.violations).toEqual([]);
  await back.press("Enter");
  await expect(viewer).toHaveCount(0);
  await expect(inspect).toBeFocused();
  await expect
    .poll(
      async () =>
        await image.evaluate(
          (element) =>
            element instanceof HTMLImageElement && element.naturalWidth
        )
    )
    .toBe(1);
  // The Inspector lists each stored file by its original relative path.
  const stored = inspector(page).getByRole("region", { name: "Stored files" });
  await expect(
    stored.getByRole("treeitem", { name: "images/pixel.png", exact: true })
  ).toBeVisible();
  await expect(
    stored.getByRole("treeitem", { name: "src/original.bin", exact: true })
  ).toBeVisible();
  await expect(
    content.getByRole("link", { name: linkSource, exact: true })
  ).toHaveAttribute("href", linkSource);
  await content
    .getByRole("button", { name: "Copy code", exact: true })
    .press("Enter");
  await expect
    .poll(
      async () =>
        await page.evaluate(async () => await navigator.clipboard.readText())
    )
    .toBe("const x = 1;\n");
  // Text is copied with the rest of the Item through Copy for agent.
  await page
    .getByRole("button", { name: "More Item actions", exact: true })
    .press("Enter");
  await page
    .getByRole("menuitem", { name: "Copy for agent", exact: true })
    .press("Enter");
  await expect
    .poll(
      async () =>
        await page.evaluate(async () => await navigator.clipboard.readText())
    )
    .toContain("Original mixed text");
  await page.evaluate(() => {
    Object.defineProperty(navigator.clipboard, "writeText", {
      configurable: true,
      value: async () =>
        await Promise.reject(
          new DOMException("Clipboard denied", "NotAllowedError")
        ),
    });
  });
  await content
    .getByRole("button", { name: "Copy code", exact: true })
    .press("Enter");
  await expect(page.getByText("Copy failed", { exact: true })).toBeVisible();
  await expect(
    page.getByText("Select the original text to copy it manually.")
  ).toBeVisible();
  await expect(
    content.getByText("Original mixed text", { exact: true })
  ).toBeVisible();
  expect(
    await page.evaluate(async () => await navigator.clipboard.readText())
  ).toContain("Original mixed text");
  await stored
    .getByRole("treeitem", { name: "src/original.bin", exact: true })
    .press("Enter");
  await expect(content.locator("strong")).toHaveText(
    "Formatted mixed paragraph"
  );
  await expect(
    page.getByRole("region", { name: "Related Items", exact: true })
  ).toBeVisible();
  await expect(
    inspector(page).getByRole("region", { name: "In this Item", exact: true })
  ).toBeVisible();
  const downloadPromise = page.waitForEvent("download");
  await page
    .getByRole("region", { name: "Selected file" })
    .getByRole("button", { name: "Download file: original.bin" })
    .press("Enter");
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("original.bin");
  expect([...(await readFile(await download.path()))]).toEqual(
    samples[1]?.bytes
  );
  const source = inspector(page).getByRole("region", {
    name: "Source",
    exact: true,
  });
  await expect(
    source.getByText("Library · abc123 · Reference", { exact: true })
  ).toBeVisible();
  await expect(
    source.getByRole("link", {
      name: explicitSource.replace(/^https?:\/\//u, ""),
      exact: true,
    })
  ).toHaveAttribute("href", explicitSource);
  const useIt = inspector(page).getByRole("region", { name: "Use it" });
  await expect(
    useIt.getByText("Example for a keyboard-operated navigation", {
      exact: true,
    })
  ).toBeVisible();
  await expect(useIt.getByText("Desktop web", { exact: true })).toBeVisible();
  await expect(
    inspector(page)
      .getByRole("region", { name: "Your note" })
      .getByText("My context", { exact: true })
  ).toBeVisible();
  const membership = inspector(page).getByRole("region", {
    name: "In 2 Collections",
  });
  await expect(
    membership.getByRole("link", { name: "Design", exact: true })
  ).toBeVisible();
  await expect(
    membership.getByRole("link", { name: "Engineering", exact: true })
  ).toBeVisible();
  const origin = inspector(page).getByRole("region", { name: "Origin" });
  await expect(origin).toContainText("Saved by Codex");
  await expect(origin).toContainText("Agent explanation · Codex");
  await expect(
    origin.getByText("A separate Agent explanation", { exact: true })
  ).toBeVisible();
  await openInspectorTab(page, "History");
  await expect(
    inspector(page).getByRole("region", { name: "Timeline" })
  ).toContainText("26 Nov 2026 · Codex (Agent)");
  // The same route and image URL never disclose private Content without a session.
  const visitor = await request.get(`/items/${saved.id}`);
  expect(visitor.url()).toContain("/login");
  expect(await visitor.text()).not.toContain("A separate Agent explanation");
  const originalImage = saved.content.doc.content[4]?.attrs?.assetId;
  const originalFile = saved.content.doc.content[5]?.attrs?.assetId;
  if (originalImage === undefined || originalFile === undefined) {
    throw new Error("Missing captured assets");
  }
  const deniedPreview = await request.get(
    `/api/assets/${originalImage}?view=inline`
  );
  expect(deniedPreview.status()).toBe(401);
  const deniedDownload = await request.get(`/api/assets/${originalFile}`);
  expect(deniedDownload.status()).toBe(401);
  const accessibility = await new AxeBuilder({ page }).analyze();
  expect(accessibility.violations).toEqual([]);
  await page.route(`**/api/assets/${originalFile}`, async (route) => {
    await route.fulfill({ status: 503 });
  });
  await openInspectorTab(page, "Details");
  await page
    .getByRole("region", { name: "Selected file" })
    .getByRole("button", { name: "Download file: original.bin" })
    .press("Enter");
  await expect(
    page.getByText("Download failed. Try again.", { exact: true })
  ).toBeVisible();
  await page.goto(`/items/${crypto.randomUUID()}`);
  await expect(
    page.getByRole("heading", { name: "Item not found" })
  ).toBeVisible();
});

test("normalized duplicate Source warns, cancels and explicitly creates a separate Item", async ({
  page,
}) => {
  const url = `http://localhost/duplicate-${crypto.randomUUID()}`;
  const original = `${url}#original`;
  const dialog = page.getByRole("dialog", { name: "New Item" });
  await page.getByRole("link", { name: "Design", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Design", exact: true })
  ).toBeVisible();
  await paste(page, original);
  await expectDestination(dialog, "Design");
  await dialog.getByLabel("Title", { exact: true }).fill("Original reference");
  const response = page.waitForResponse((entry) =>
    entry.url().endsWith("/api/rpc/items/capture")
  );
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  const result = await response;
  const saved = z
    .object({ json: z.object({ id: z.uuid() }) })
    .parse(await result.json());
  await expect(dialog).toHaveCount(0);
  await paste(page, `${url}#repeated`);
  const choose = async (choice: string) => {
    await dialog.getByRole("button", { name: "Save", exact: true }).click();
    const warning = duplicateDecision(dialog);
    await expect(warning).toBeVisible();
    // The match is identified by its link to the existing Item's page.
    const match = warning.getByRole("link", {
      name: "Open existing Original reference",
      exact: true,
    });
    await expect(match).toHaveCount(1);
    await expect(match).toHaveAttribute("href", `/items/${saved.json.id}`);
    await expect(warning.getByText("Active", { exact: true })).toBeVisible();
    await expect(warning.getByText("Design", { exact: true })).toBeVisible();
    await expect(
      warning.getByText(original.replace(/^https?:\/\//u, ""), { exact: true })
    ).toBeVisible();
    const button = dialog.getByRole("button", { name: choice, exact: true });
    await expect(button).toBeVisible();
    if (choice === "Cancel") {
      // The kept draft is disabled behind the decision. axe counts links in
      // a disabled fieldset as unfocusable, so it reports the scrolling
      // draft panes; every other rule still runs on the whole page.
      const accessibility = await new AxeBuilder({ page })
        .disableRules(["scrollable-region-focusable"])
        .analyze();
      expect(accessibility.violations).toEqual([]);
    }
    await button.click();
    await expect(warning).toHaveCount(0);
  };
  await choose("Cancel");
  await expect(dialog.getByLabel("Link URL", { exact: true })).toHaveValue(
    `${url}#repeated`
  );
  await choose("Create separate Item");
  await expect(dialog).toHaveCount(0);
  await expect(
    page.getByText("Item saved", { exact: true }).first()
  ).toBeVisible();
});

test("duplicate Source matches open the chosen existing Item by identity from the keyboard", async ({
  page,
}) => {
  const url = `http://localhost/detail-duplicate-${crypto.randomUUID()}`;
  const dialog = page.getByRole("dialog", { name: "New Item" });
  const warning = duplicateDecision(dialog);
  await paste(page, url);
  await dialog.getByLabel("Title", { exact: true }).fill("First matching Item");
  const firstResponse = page.waitForResponse((entry) =>
    entry.url().endsWith("/api/rpc/items/capture")
  );
  await dialog
    .getByRole("button", { name: "Save", exact: true })
    .press("Enter");
  const firstResult = await firstResponse;
  const first = z
    .object({ json: z.object({ id: z.uuid() }) })
    .parse(await firstResult.json());
  await expect(dialog).toHaveCount(0);
  await paste(page, `${url}#second`);
  await dialog
    .getByLabel("Title", { exact: true })
    .fill("Second matching Item");
  await dialog
    .getByRole("button", { name: "Save", exact: true })
    .press("Enter");
  await expect(warning).toBeVisible();
  await dialog
    .getByRole("button", { name: "Create separate Item" })
    .press("Enter");
  await expect(dialog).toHaveCount(0);
  await page.getByRole("heading", { name: "Library", exact: true }).click();
  await paste(page, `${url}#third`);
  const save = dialog.getByRole("button", { name: "Save", exact: true });
  // The opening dialog moves focus to Save; an earlier key press is lost.
  await expect(save).toBeFocused();
  await save.press("Enter");
  await expect(
    warning.getByRole("link", { name: "Open existing Second matching Item" })
  ).toBeVisible();
  const open = warning.getByRole("link", {
    name: "Open existing First matching Item",
  });
  await expect(open).toBeVisible();
  await open.press("Enter");
  await expect(warning).toHaveCount(0);
  await expect(dialog).toHaveCount(0);
  await expect(page).toHaveURL(`/items/${first.json.id}`);
  await expect(
    page.getByRole("heading", { name: "First matching Item" })
  ).toBeVisible();
});

test("migrated Item opens at its original URL and retains its stored content", async ({
  page,
}) => {
  await page.goto("/items/f0589c10-34a5-43e2-81e5-f5d332d4aa1e");
  await expect(
    page.getByRole("heading", { name: "Migrated mixed Item" })
  ).toBeVisible();
  const content = page.getByRole("region", { name: "Content", exact: true });
  await expect(content.getByText("Legacy text", { exact: true })).toBeVisible();
  await expect(content.getByText("legacy.ts", { exact: true })).toBeVisible();
  await expect(
    content.getByText("Legacy example", { exact: true })
  ).toBeVisible();
  await expect(
    content.getByRole("link", { name: "https://example.test/legacy#original" })
  ).toBeVisible();
  await expect(content.getByRole("img", { name: "legacy.png" })).toBeVisible();
  const legacyFile = inspector(page).getByRole("treeitem", {
    name: "files/legacy.bin",
    exact: true,
  });
  await expect(legacyFile).toBeVisible();
  await expect(
    content.getByRole("button", { name: "Copy code" })
  ).toBeVisible();
  // The tree answers once hydration ends.
  await expect(
    page
      .getByRole("navigation", { name: "Library navigation" })
      .getByRole("button", { name: "New Item", exact: true })
  ).toBeEnabled();
  await legacyFile.press("Enter");
  const downloadPromise = page.waitForEvent("download");
  await page
    .getByRole("region", { name: "Selected file" })
    .getByRole("button", { name: "Download file: legacy.bin" })
    .press("Enter");
  const download = await downloadPromise;
  const downloadedPath = await download.path();
  expect([...(await readFile(downloadedPath))]).toEqual([0, 255, 65, 13, 10]);
});

test("rich Content is rendered semantically without an editing surface", async ({
  page,
}) => {
  await page.goto("/items/f0589c10-34a5-43e2-81e5-f5d332d4aa4e");
  const content = page.getByRole("region", { name: "Content", exact: true });
  await expect(
    content.getByRole("heading", { name: "Rich heading" })
  ).toBeVisible();
  await expect(content.locator("strong")).toHaveText("Bold");
  await expect(content.locator("em")).toHaveText("italic");
  await expect(content.locator("s")).toHaveText("strike");
  await expect(content.locator("code")).toHaveText("inline code");
  await expect(
    content.getByRole("link", { name: "linked text" })
  ).toHaveAttribute("href", "https://example.test/rich");
  await expect(
    content.getByRole("listitem").filter({ hasText: "Bullet example" })
  ).toBeVisible();
  await expect(content.locator("ol")).toHaveAttribute("start", "3");
  await expect(content.getByText("Task example")).toBeVisible();
  await expect(content.locator("blockquote")).toHaveText("Quoted example");
  await expect(
    content.getByRole("columnheader", { name: "Table heading" })
  ).toBeVisible();
  await expect(
    content.getByRole("cell", { name: "Table value" })
  ).toBeVisible();
  await expect(content.locator("[contenteditable]")).toHaveCount(0);
  const accessibility = await new AxeBuilder({ page }).analyze();
  expect(accessibility.violations).toEqual([]);
});

test("shared editor creates and reorders rich text with keyboard commands and retains formatting on reload", async ({
  page,
}) => {
  await page
    .getByRole("navigation", { name: "Library navigation" })
    .getByRole("button", { name: "New Item", exact: true })
    .click();
  const dialog = page.getByRole("dialog", { name: "New Item" });
  const editor = dialog.getByRole("textbox", { name: "Content", exact: true });
  await expect(editor).toBeFocused();
  await page.keyboard.type("/hea");
  const menu = dialog.getByRole("menu", { name: "Insert block" });
  await expect(
    menu.getByRole("menuitem", { name: "Heading 2", exact: true })
  ).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(menu).toHaveCount(0);
  await page.keyboard.type("Rich capture heading");
  await expect(editor.locator("h2")).toHaveText("Rich capture heading");
  await page.keyboard.press("Enter");
  await page.keyboard.type("/");
  await expect(menu).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(editor).toBeFocused();
  await page.keyboard.press("Backspace");
  await page.keyboard.press("ControlOrMeta+b");
  await page.keyboard.type("Formatted paragraph");
  await page.keyboard.press("ControlOrMeta+b");
  await expect(editor.locator("strong")).toHaveText("Formatted paragraph");
  await toolbarMenu(dialog, "Block actions", "Move block up");
  await expect(editor.locator("p").first()).toHaveText("Formatted paragraph");
  await toolbarMenu(dialog, "More actions", "Undo");
  await expect(editor.locator("h2")).toHaveText("Rich capture heading");
  await toolbarMenu(dialog, "More actions", "Redo");
  await toolbarMenu(dialog, "Insert", "Add paragraph");
  await expect(editor).toBeFocused();
  await page.keyboard.type("/quo");
  await menu.getByRole("menuitem", { name: "Quote" }).click();
  await expect(editor).toBeFocused();
  await page.keyboard.type("Pointer selected quote");
  await expect(editor.locator("blockquote")).toHaveText(
    "Pointer selected quote"
  );
  await fillTitleAfterEditor(page, dialog, "Rich editor test");
  const accessibility = await new AxeBuilder({ page }).analyze();
  expect(accessibility.violations).toEqual([]);
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await page
    .getByRole("button", { name: "Open Item: Rich editor test" })
    .click();
  await page.reload();
  const content = page.getByRole("region", { name: "Content", exact: true });
  await expect(content.locator("strong")).toHaveText("Formatted paragraph");
  await expect(content.locator("blockquote")).toHaveText(
    "Pointer selected quote"
  );
  await expect(
    content.getByRole("heading", { name: "Rich capture heading" })
  ).toBeVisible();
});

test("code block suppresses slash commands and preserves pasted whitespace with highlighting", async ({
  page,
}) => {
  const code = "const name = 'example';\n  // keep this indent\n";
  await paste(page, code);
  const dialog = page.getByRole("dialog", { name: "New Item" });
  const block = dialog.locator(".content-editor pre code");
  await dialog.getByLabel("Language").fill("JavaScript");
  await expect(block.locator(".shiki").first()).toBeVisible();
  await block.click();
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.type("/");
  await expect(dialog.getByRole("menu", { name: "Insert block" })).toHaveCount(
    0
  );
  await page.keyboard.press("Backspace");
  const response = page.waitForResponse((entry) =>
    entry.url().endsWith("/api/rpc/items/capture")
  );
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  const result = await response;
  expect(await result.json()).toMatchObject({
    json: {
      content: {
        doc: {
          content: [
            { type: "codeBlock", content: [{ type: "text", text: code }] },
          ],
        },
      },
    },
  });
  await expect(dialog).toHaveCount(0);
});

test("removing an attachment releases its preview and undo restores the original file", async ({
  page,
}) => {
  await page
    .getByRole("navigation", { name: "Library navigation" })
    .getByRole("button", { name: "New Item", exact: true })
    .click();
  const dialog = page.getByRole("dialog", { name: "New Item" });
  const [sample] = samples;
  if (!sample) {
    throw new Error("Missing sample image");
  }
  await dialog.getByLabel("Choose a file").setInputFiles({
    name: sample.filename,
    mimeType: sample.type,
    buffer: Buffer.from(sample.bytes),
  });
  const preview = dialog.getByRole("img", { name: "Preview: pixel.png" });
  await expect(preview).toBeVisible();
  const url = await preview.getAttribute("src");
  if (url === null) {
    throw new Error("Missing preview URL");
  }
  await dialog
    .getByRole("textbox", { name: "Content", exact: true })
    .getByRole("button", { name: "Remove block" })
    .click();
  await expect(preview).toHaveCount(0);
  expect(
    await page.evaluate(async (src) => {
      try {
        await fetch(src);
        return false;
      } catch {
        return true;
      }
    }, url)
  ).toBe(true);
  await toolbarMenu(dialog, "More actions", "Undo");
  await expect(preview).toBeVisible();
  await dialog.getByLabel("Alt text").fill("One pixel");
  const response = page.waitForResponse((entry) =>
    entry.url().endsWith("/api/rpc/items/capture")
  );
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  const result = await response;
  expect(result.ok()).toBe(true);
  const [saved] = responseSchema.parse(await result.json()).json.content.doc
    .content;
  const original = await page.request.get(
    `/api/assets/${saved?.attrs.assetId}`
  );
  expect([...(await original.body())]).toEqual(sample.bytes);
});

test("toolbar supports lists, quotations, tables and inline links in one document", async ({
  page,
}) => {
  await page
    .getByRole("navigation", { name: "Library navigation" })
    .getByRole("button", { name: "New Item", exact: true })
    .click();
  const dialog = page.getByRole("dialog", { name: "New Item" });
  const editor = dialog.getByRole("textbox", { name: "Content", exact: true });
  const toolbar = dialog.getByRole("group", {
    name: "Content toolbar",
    exact: true,
  });
  await expect(editor).toBeFocused();
  await page.keyboard.type("Reference");
  await page.keyboard.press("ControlOrMeta+A");
  expect(await page.evaluate(() => window.getSelection()?.toString())).toBe(
    "Reference"
  );
  await expect(page.getByLabel("Inline link URL")).toHaveCount(0);
  await toolbar
    .getByRole("button", { name: "Inline link", exact: true })
    .click();
  await page.getByLabel("Inline link URL").fill("https://example.test/inline");
  await page.getByRole("button", { name: "Apply", exact: true }).click();
  await expect(editor.locator("a")).toHaveText("Reference");
  await expect(page.getByLabel("Inline link URL")).toHaveCount(0);
  await expect(
    toolbar.getByRole("button", { name: "Inline link", exact: true })
  ).toHaveAttribute("aria-pressed", "true");
  const add = async (name: string, value: string) => {
    await toolbarMenu(toolbar, "Insert", "Add paragraph");
    await (["Quote", "Table"].includes(name)
      ? toolbarMenu(toolbar, "Insert", name)
      : toolbar.getByRole("button", { name, exact: true }).click());
    await expect(editor).toBeFocused();
    await page.keyboard.type(value);
    await expect(editor.getByText(value, { exact: true })).toBeVisible();
  };
  await toolbarMenu(toolbar, "Insert", "Add paragraph");
  await expect(editor).toBeFocused();
  await toolbar.getByRole("button", { name: "Italic", exact: true }).click();
  await expect(editor).toBeFocused();
  await expect(
    toolbar.getByRole("button", { name: "Italic", exact: true })
  ).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.type("Italic text");
  await toolbar.getByRole("button", { name: "Italic", exact: true }).click();
  await expect(editor).toBeFocused();
  await page.keyboard.type(" ");
  await toolbar.getByRole("button", { name: "Strike", exact: true }).click();
  await expect(editor).toBeFocused();
  await page.keyboard.type("Strike text");
  await toolbar.getByRole("button", { name: "Strike", exact: true }).click();
  await expect(editor).toBeFocused();
  await page.keyboard.type(" ");
  await toolbar
    .getByRole("button", { name: "Inline code", exact: true })
    .click();
  await expect(editor).toBeFocused();
  await page.keyboard.type("code text");
  await toolbar
    .getByRole("button", { name: "Inline code", exact: true })
    .click();
  await add("Bullet list", "Bullet");
  await add("Ordered list", "Numbered");
  await add("Task list", "Task");
  await add("Quote", "Quotation");
  await add("Table", "Header");
  await page.keyboard.press("Tab");
  await expect(editor).toBeFocused();
  await page.keyboard.type("Second header");
  await expect(editor.locator("table")).toBeVisible();
  await toolbar.getByRole("button", { name: "Add row after" }).click();
  await toolbar.getByRole("button", { name: "Add column after" }).click();
  await expect(editor.locator("table tr")).toHaveCount(4);
  await expect(editor.locator("table tr").first().locator("th,td")).toHaveCount(
    4
  );
  await fillTitleAfterEditor(page, dialog, "Toolbar Content test");
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await page
    .getByRole("button", { name: "Open Item: Toolbar Content test" })
    .click();
  const content = page.getByRole("region", { name: "Content", exact: true });
  await expect(
    content.getByRole("link", { name: "Reference" })
  ).toHaveAttribute("href", "https://example.test/inline");
  await expect(
    content.locator("ul").getByText("Bullet", { exact: true })
  ).toBeVisible();
  await expect(
    content.locator("ol").getByText("Numbered", { exact: true })
  ).toBeVisible();
  await expect(content.getByText("Task", { exact: true })).toBeVisible();
  await expect(content.locator("blockquote")).toHaveText("Quotation");
  await expect(content.locator("table tr")).toHaveCount(4);
  await expect(content.locator("em")).toHaveText("Italic text");
  await expect(content.locator("s")).toHaveText("Strike text");
  await expect(content.locator("code")).toHaveText("code text");
  await expect(
    content.getByRole("columnheader", { name: "Header", exact: true })
  ).toBeVisible();
  await expect(
    content.getByRole("columnheader", { name: "Second header" })
  ).toBeVisible();
  // An inline link is not recorded as a Source.
  await expect(
    inspector(page).getByRole("region", { name: "Source", exact: true })
  ).toHaveCount(0);
});

test("Markdown typing shortcuts work while pasted plain text and an in-document drop retain their positions", async ({
  page,
}) => {
  await page
    .getByRole("navigation", { name: "Library navigation" })
    .getByRole("button", { name: "New Item", exact: true })
    .click();
  const dialog = page.getByRole("dialog", { name: "New Item" });
  const editor = dialog.getByRole("textbox", { name: "Content", exact: true });
  await expect(editor).toBeFocused();
  await page.keyboard.type("## Typed heading");
  await expect(editor.locator("h2")).toHaveText("Typed heading");
  await page.keyboard.press("Enter");
  const prompt = "  ## Unchanged prompt\n**not formatting**\r\n";
  await paste(page, prompt);
  await expect(editor.locator("p")).toHaveText(prompt);
  await toolbarMenu(dialog, "Insert", "Add paragraph");
  await expect(editor).toBeFocused();
  await page.keyboard.type("After attachment");
  const last = editor.getByText("After attachment", { exact: true });
  const box = await last.boundingBox();
  const sample = samples.find(({ kind }) => kind === "file");
  if (!box || !sample) {
    throw new Error("Missing drop target or sample");
  }
  const transfer = await page.evaluateHandle(({ filename, bytes, type }) => {
    const data = new DataTransfer();
    data.items.add(new File([Uint8Array.from(bytes)], filename, { type }));
    return data;
  }, sample);
  await last.dispatchEvent("drop", {
    dataTransfer: transfer,
    clientX: box.x + 1,
    // The upper half of a line means before it.
    clientY: box.y + box.height / 4,
  });
  await expect(
    editor.getByText(sample.filename, { exact: true })
  ).toBeVisible();
  await expect(
    editor.getByText("Preview unavailable. Original file will be retained.")
  ).toBeAttached();
  const response = page.waitForResponse((entry) =>
    entry.url().endsWith("/api/rpc/items/capture")
  );
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  const result = await response;
  expect(result.ok()).toBe(true);
  expect(await result.json()).toMatchObject({
    json: {
      content: {
        doc: {
          content: [
            {
              type: "heading",
              content: [{ type: "text", text: "Typed heading" }],
            },
            { type: "paragraph", content: [{ type: "text", text: prompt }] },
            { type: "file", attrs: { filename: sample.filename } },
            {
              type: "paragraph",
              content: [{ type: "text", text: "After attachment" }],
            },
          ],
        },
      },
    },
  });
});

test("rich typography, colors, alignment and divider survive save and reload", async ({
  page,
}) => {
  await page
    .getByRole("navigation", { name: "Library navigation" })
    .getByRole("button", { name: "New Item", exact: true })
    .click();
  const dialog = page.getByRole("dialog", { name: "New Item" });
  const editor = dialog.getByRole("textbox", { name: "Content", exact: true });
  const toolbar = dialog.getByRole("group", { name: "Content toolbar" });
  await expect(editor).toBeFocused();
  await page.keyboard.type("Styled heading");
  await page.keyboard.press("ControlOrMeta+A");
  await toolbar.getByLabel("Block style").selectOption("h1");
  await toolbar
    .getByRole("button", { name: "Align center", exact: true })
    .click();
  await toolbar.getByLabel("Font family").selectOption("serif");
  await toolbar.getByLabel("Font size").selectOption("24px");
  await toolbar.getByRole("button", { name: "Underline", exact: true }).click();
  await settleEditorFocus(page);
  await toolbar
    .getByRole("button", { name: "Text color", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Text color: Blue", exact: true })
    .click();
  await settleEditorFocus(page);
  await toolbar.getByRole("button", { name: "Highlight", exact: true }).click();
  await page
    .getByRole("button", { name: "Highlight: Yellow", exact: true })
    .click();
  await expect(editor.locator("h1")).toHaveCSS("text-align", "center");
  await expect(editor.locator("h1 span[style]")).toHaveCSS("font-size", "24px");
  await expect(editor.locator("u")).toHaveText("Styled heading");
  await expect(editor.locator("mark")).toHaveCSS(
    "background-color",
    "rgb(254, 240, 138)"
  );
  // The stored value stays portable; the dark theme shows a lighter ink and
  // dark text on the pastel highlight.
  await expect(editor.locator('h1 span[data-color="#1d4ed8"]')).toHaveCSS(
    "color",
    "rgb(96, 165, 250)"
  );
  await expect(editor.locator("mark")).toHaveCSS("color", "rgb(21, 21, 21)");
  await toolbar
    .getByRole("button", { name: "Zoom: 100%", exact: true })
    .click();
  await page.getByRole("menuitem", { name: "Zoom in", exact: true }).click();
  const zoom = toolbar.getByRole("button", { name: "Zoom: 125%", exact: true });
  await expect(zoom).toHaveText("125%");
  await zoom.click();
  await page.getByRole("menuitemradio", { name: "100%", exact: true }).click();
  await toolbarMenu(toolbar, "Insert", "Add paragraph");
  await toolbarMenu(toolbar, "Insert", "Divider");
  await expect(editor.locator("hr")).toHaveCount(1);
  await fillTitleAfterEditor(page, dialog, "Rich typography demo");
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await page
    .getByRole("button", { name: "Open Item: Rich typography demo" })
    .click();
  await page.reload();
  const content = page.getByRole("region", { name: "Content", exact: true });
  await expect(
    content.getByRole("heading", { name: "Styled heading", level: 1 })
  ).toHaveCSS("text-align", "center");
  await expect(content.locator("h1 span[style]")).toHaveCSS(
    "font-family",
    "serif"
  );
  await expect(content.locator("h1 span[style]")).toHaveCSS(
    "color",
    "rgb(96, 165, 250)"
  );
  await expect(content.locator("h1 span[style]")).toHaveCSS(
    "font-size",
    "24px"
  );
  await expect(content.locator("u")).toHaveText("Styled heading");
  await expect(content.locator("mark")).toHaveCSS(
    "background-color",
    "rgb(254, 240, 138)"
  );
  await expect(content.locator("mark")).toHaveCSS("color", "rgb(21, 21, 21)");
  await expect(content.locator("hr")).toHaveCount(1);
});

test("owner unarchives an Item from Archive and finds it in Inbox again", async ({
  page,
}) => {
  const title = `Unarchive note ${crypto.randomUUID()}`;
  await paste(page, title);
  await page
    .getByRole("dialog", { name: "New Item" })
    .getByRole("button", { name: "Save", exact: true })
    .click();
  // The Item page breadcrumb also links to Inbox; use the rail.
  const inbox = page
    .getByRole("navigation", { name: "Library navigation" })
    .getByRole("link", { name: "Inbox", exact: true });
  await inbox.click();
  await openFromInbox(page, title);
  const status = page.getByRole("list", { name: "Item status" });
  await archiveItem(page);
  await expect(status.getByText("Archived", { exact: true })).toBeVisible();
  await inbox.click();
  await expect(
    page.getByRole("link", { name: title, exact: true })
  ).toHaveCount(0);
  await openFromAccountMenu(page, "Archive");
  await page.getByRole("link", { name: title, exact: true }).click();

  const unarchive = page.getByRole("button", {
    name: "Unarchive",
    exact: true,
  });
  await expect(unarchive).toBeEnabled();
  await page.route(
    "**/api/rpc/items/unarchive",
    async (route) => {
      await route.abort();
    },
    { times: 1 }
  );
  await unarchive.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert")).toHaveText(
    "Unable to unarchive Item. Try again."
  );
  await expect(status.getByText("Archived", { exact: true })).toBeVisible();
  await unarchive.click();
  await expect(status.getByText("Active", { exact: true })).toBeVisible();
  await expect(status.getByText("Archived", { exact: true })).toHaveCount(0);
  await openFromAccountMenu(page, "Archive");
  await expect(
    page.getByRole("link", { name: title, exact: true })
  ).toHaveCount(0);
  await inbox.click();
  await openFromInbox(page, title);
  await page.reload();
  await expect(status.getByText("Active", { exact: true })).toBeVisible();
  await expect(
    page
      .getByRole("region", { name: "Content", exact: true })
      .getByText(title, { exact: true })
  ).toBeVisible();
});

test("owner archives an Inbox Item and reopens it from Archive", async ({
  page,
}) => {
  const title = `Archived note ${crypto.randomUUID()}`;
  await paste(page, title);
  await page
    .getByRole("dialog", { name: "New Item" })
    .getByRole("button", { name: "Save", exact: true })
    .click();
  await page.getByRole("link", { name: "Inbox", exact: true }).click();
  await openFromInbox(page, title);
  // Archive is in the More menu; the confirmation returns focus to it.
  const more = page.getByRole("button", { name: "More Item actions" });
  const openArchive = async () => {
    await page.keyboard.press("Enter");
    const item = page.getByRole("menuitem", { name: "Archive…" });
    await expect(item).toBeVisible();
    await item.press("Enter");
  };
  await more.focus();
  await openArchive();
  const dialog = page.getByRole("alertdialog", { name: "Archive Item" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
  const accessibility = await new AxeBuilder({ page }).analyze();
  expect(accessibility.violations).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(more).toBeFocused();
  await openArchive();
  await page.route(
    "**/api/rpc/items/archive",
    async (route) => {
      await route.abort();
    },
    { times: 1 }
  );
  await dialog.getByRole("button", { name: "Archive", exact: true }).click();
  await expect(dialog.getByRole("alert")).toHaveText(
    "Unable to archive Item. Try again."
  );
  await dialog.getByRole("button", { name: "Archive", exact: true }).click();
  await expect(
    page
      .getByRole("list", { name: "Item status" })
      .getByText("Archived", { exact: true })
  ).toBeVisible();
  await page.getByRole("link", { name: "Inbox", exact: true }).click();
  await expect(
    page.getByRole("link", { name: title, exact: true })
  ).toHaveCount(0);
  await openFromAccountMenu(page, "Archive");
  await page.getByRole("link", { name: title, exact: true }).click();
  await page.reload();
  await expect(page.getByText("Archived", { exact: true })).toBeVisible();
  await expect(
    page
      .getByRole("region", { name: "Content", exact: true })
      .getByText(title, { exact: true })
  ).toBeVisible();
});

for (const previous of ["Active", "Archived"] as const) {
  test(`owner confirms Restore to ${previous} and finds the original Item`, async ({
    page,
  }) => {
    const title = `Restore ${previous} ${crypto.randomUUID()}`;
    const inbox = page.getByRole("link", { name: "Inbox", exact: true });
    const trash = page.getByRole("link", { name: "Trash", exact: true });
    const keepMembership = previous === "Archived";
    const design = page.getByRole("link", { name: "Design", exact: true });
    await design.click();
    await expect(
      page.getByRole("heading", { name: "Design", exact: true })
    ).toBeVisible();
    const collectionName = `Restore Collection ${crypto.randomUUID()}`;
    if (!keepMembership) {
      await page
        .getByRole("button", { name: "New Collection" })
        .first()
        .click();
      await page.getByLabel("Name", { exact: true }).fill(collectionName);
      await page
        .getByRole("button", { name: "Create Collection", exact: true })
        .click();
      await expect(
        page.getByRole("heading", { name: collectionName, exact: true })
      ).toBeVisible();
    }
    await paste(page, title);
    await page
      .getByRole("dialog", { name: "New Item" })
      .getByRole("button", { name: "Save", exact: true })
      .click();
    const link = page.getByRole("link", { name: title, exact: true });
    await link.click();
    await openItemPageFromModal(page, title);
    const originalURL = page.url();
    if (previous === "Archived") {
      await archiveItem(page);
      await expect(
        page
          .getByRole("list", { name: "Item status" })
          .getByText("Archived", { exact: true })
      ).toBeVisible();
    }
    await moveToTrash(page);
    await expect(page).toHaveURL(keepMembership ? "/trash" : "/all-items");
    if (!keepMembership) {
      await trash.click();
    }
    await link.click();
    const trashURL = page.url();
    if (!keepMembership) {
      // Cache the Trashed Item while its Collection still exists, then
      // remove its last Membership by deleting that Collection.
      await expect(
        page
          .getByRole("complementary", { name: "Trashed Item details" })
          .getByRole("list", { name: "Collections in Design" })
          .getByText(collectionName, { exact: true })
      ).toBeVisible();
      await page.getByRole("link", { name: "Library", exact: true }).click();
      await design.click();
      await expect(
        page.getByRole("heading", { name: "Design", exact: true })
      ).toBeVisible();
      await revealCollections(page);
      await page
        .getByRole("link", { name: collectionName, exact: true })
        .click();
      // Route focus moves to the heading after render; opening the menu
      // before then would let that focus change close it.
      await expect(
        page.getByRole("heading", { name: collectionName, exact: true })
      ).toBeFocused();
      await page.getByRole("button", { name: "Collection actions" }).click();
      await page
        .getByRole("menuitem", { name: "Delete Collection", exact: true })
        .click();
      await page
        .getByRole("alertdialog", { name: "Delete Collection?" })
        .getByRole("button", { name: "Delete Collection", exact: true })
        .click();
      await expect(
        page.getByRole("heading", { name: "Design", exact: true })
      ).toBeVisible();
      await trash.click();
      await link.click();
      await expect(
        page.getByText("Inbox · No Memberships.", { exact: true })
      ).toBeVisible();
      const returns = page.getByRole("list", { name: "Collections in Design" });
      await expect(returns).toContainText(collectionName);
      await expect(returns).toContainText("Deleted");
    }
    const restore = page.getByRole("button", { name: "Restore", exact: true });
    await expect(restore).toBeEnabled();
    await restore.focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("alertdialog", { name: "Restore Item?" });
    await expect(dialog).toContainText(previous);
    await expect(dialog).toContainText(title);
    await expect(dialog).toContainText(keepMembership ? "Design" : "Inbox");
    if (!keepMembership) {
      await expect(
        dialog.getByRole("list", { name: "Deleted Collections" })
      ).toContainText(`Design / ${collectionName}`);
    }
    await expect(
      dialog.getByRole("button", { name: "Restore", exact: true })
    ).toBeFocused();
    const accessibility = await new AxeBuilder({ page }).analyze();
    expect(accessibility.violations).toEqual([]);
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(restore).toBeFocused();
    await page.keyboard.press("Enter");
    await page.route(
      "**/api/rpc/items/restore",
      async (route) => {
        await route.abort();
      },
      { times: 1 }
    );
    const confirm = dialog.getByRole("button", {
      name: "Restore",
      exact: true,
    });
    await confirm.click();
    await expect(dialog.getByRole("alert")).toHaveText(
      "Unable to restore Item. Try again."
    );
    await confirm.click();
    await expect(page).toHaveURL(samePath(originalURL));
    await expect(page.getByRole("region", { name: "Content" })).toContainText(
      title
    );
    await trash.click();
    await expect(
      page.getByRole("heading", { name: "Trash", exact: true })
    ).toBeFocused();
    await expect(link).toHaveCount(0);
    await (previous === "Archived"
      ? openFromAccountMenu(page, "Archive")
      : inbox.click());
    await expect(
      page.getByRole("heading", {
        name: previous === "Archived" ? "Archive" : "Inbox",
        exact: true,
      })
    ).toBeFocused();
    // Inbox selects the Item and links to its page; Archive opens the page.
    if (previous === "Archived") {
      await expect(link).toBeVisible();
      await link.click();
    } else {
      await openFromInbox(page, title);
    }
    await expect(page).toHaveURL(samePath(originalURL));
    await page.reload();
    await expect(page.getByRole("region", { name: "Content" })).toContainText(
      title
    );
    await page.goto(trashURL);
    await expect(
      page.getByRole("heading", { name: title, exact: true })
    ).toHaveCount(0);
  });
}

test("owner moves an Archived Item to Trash without a confirmation and can open it only there", async ({
  page,
}) => {
  const title = `Trash note ${crypto.randomUUID()}`;
  await paste(page, title);
  await page
    .getByRole("dialog", { name: "New Item" })
    .getByRole("button", { name: "Save", exact: true })
    .click();
  await page.getByRole("link", { name: "Inbox", exact: true }).click();
  await openFromInbox(page, title);
  const detailURL = page.url();
  await archiveItem(page);
  await expect(
    page
      .getByRole("list", { name: "Item status" })
      .getByText("Archived", { exact: true })
  ).toBeVisible();
  // Without a confirmation, a failed move leaves the Item page as it was.
  await page.route(
    "**/api/rpc/items/trash",
    async (route) => {
      await route.abort();
    },
    { times: 1 }
  );
  await moveToTrash(page);
  await expect(
    page.getByText("Unable to move Item to Trash. Try again.")
  ).toBeVisible();
  await expect(page).toHaveURL(detailURL);
  await moveToTrash(page);
  await expect(
    page.getByRole("heading", { name: "Trash", exact: true })
  ).toBeVisible();
  const link = page.getByRole("link", { name: title, exact: true });
  await expect(link).toBeVisible();
  await expect(link).toHaveAccessibleDescription(/Previously Archived/u);
  const filters = page.getByRole("navigation", { name: "Previous Lifecycle" });
  const wasActive = filters.getByRole("link", { name: /^Was Active/u });
  const wasArchived = filters.getByRole("link", { name: /^Was Archived/u });
  await wasActive.click();
  await expect(wasActive).toHaveAttribute("aria-current", "page");
  await expect(link).toHaveCount(0);
  await wasArchived.click();
  await expect(wasArchived).toHaveAttribute("aria-current", "page");
  await expect(link).toBeVisible();
  const movedAt = page
    .getByRole("listitem")
    .filter({ has: link })
    .locator("time:visible");
  const date = await movedAt.evaluate((time) => {
    const { x, y, width, height } = time.getBoundingClientRect();
    const point = { x: x + width / 2, y: y + height / 2 };
    return {
      point,
      expected: new Intl.DateTimeFormat("en-GB", {
        day: "numeric",
        month: "short",
        timeZone: "UTC",
      }).format(new Date(time.getAttribute("datetime") ?? "")),
      title: document
        .elementFromPoint(point.x, point.y)
        ?.closest("[title]")
        ?.getAttribute("title"),
    };
  });
  expect(date.title).toBe(date.expected);
  await page.mouse.click(date.point.x, date.point.y);
  await expect(
    page.getByRole("heading", { name: title, exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Content" }).getByText(title)
  ).toBeVisible();
  await page.reload();
  await expect(
    page
      .getByRole("complementary", { name: "Trashed Item details" })
      .getByText("Archived", { exact: true })
  ).toBeVisible();
  await openFromAccountMenu(page, "Archive");
  await expect(
    page.getByRole("link", { name: title, exact: true })
  ).toHaveCount(0);
  // The Item's old link leads to its place in Trash.
  await page.goto(detailURL);
  await expect(page).toHaveURL(/\/trash\/[\w-]+$/u);
  await expect(
    page.getByRole("complementary", { name: "Trashed Item details" })
  ).toBeVisible();
});

test("owner moves an Active Item out of Inbox and sees its previous Lifecycle in Trash", async ({
  page,
}) => {
  const title = `Active Trash note ${crypto.randomUUID()}`;
  await paste(page, title);
  await page
    .getByRole("dialog", { name: "New Item" })
    .getByRole("button", { name: "Save", exact: true })
    .click();
  const inbox = page.getByRole("link", { name: "Inbox", exact: true });
  await inbox.click();
  await openFromInbox(page, title);
  await moveToTrash(page);
  await expect(page).toHaveURL("/all-items");
  await expect(
    page.getByRole("listitem").filter({ hasText: `${title} · moved to Trash` })
  ).toBeVisible();
  await expect(page.getByText("Moved to Trash", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Trash", exact: true }).click();
  const trashedItem = page.getByRole("link", { name: title, exact: true });
  await expect(trashedItem).toContainText("Active");
  await inbox.click();
  await expect(
    page.getByRole("link", { name: title, exact: true })
  ).toHaveCount(0);
  await page
    .getByRole("navigation", { name: "Library navigation" })
    .getByRole("link", { name: "Trash", exact: true })
    .click();
  await expect(trashedItem).toBeVisible();
});

test("owner must separately confirm permanent deletion and can cancel without losing the Trashed Item", async ({
  page,
}) => {
  const title = `Permanent deletion ${crypto.randomUUID()}`;
  await paste(page, title);
  await page
    .getByRole("dialog", { name: "New Item" })
    .getByRole("button", { name: "Save", exact: true })
    .click();
  await page.getByRole("link", { name: "Inbox", exact: true }).click();
  await openFromInbox(page, title);
  await expect(
    page.getByRole("button", { name: "Delete permanently" })
  ).toHaveCount(0);
  await moveToTrash(page);
  await expect(page).toHaveURL("/all-items");
  await page.getByRole("link", { name: "Trash", exact: true }).click();
  const entry = page.getByRole("link", { name: title, exact: true });
  await entry.click();
  const trashedURL = page.url();
  const trigger = page.getByRole("button", { name: "More Trash actions" });
  const openDelete = async () => {
    await expect(trigger).toBeEnabled();
    await trigger.press("Enter");
    await page
      .getByRole("menuitem", { name: "Delete permanently…" })
      .press("Enter");
  };
  await openDelete();
  const dialog = page.getByRole("alertdialog", { name: "Delete permanently?" });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText(title);
  await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
  const accessibility = await new AxeBuilder({ page }).analyze();
  expect(accessibility.violations).toEqual([]);
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await page.reload();
  await expect(
    page.getByRole("region", { name: "Content" }).getByText(title)
  ).toBeVisible();
  await openDelete();
  await page.route(
    "**/api/rpc/items/deletePermanently",
    async (route) => {
      await route.abort();
    },
    { times: 1 }
  );
  await dialog.getByRole("button", { name: "Delete permanently" }).click();
  await expect(dialog.getByRole("alert")).toHaveText(
    "Unable to delete Item permanently. Try again."
  );
  await dialog.getByRole("button", { name: "Delete permanently" }).click();
  await expect(
    page.getByRole("heading", { name: "Trash", exact: true })
  ).toBeVisible();
  await expect(entry).toHaveCount(0);
  await page.reload();
  await expect(entry).toHaveCount(0);
  await page.goto(trashedURL);
  await expect(
    page.getByRole("heading", { name: title, exact: true })
  ).toHaveCount(0);
});

test("owner can retry pending file cleanup from Trash after reload", async ({
  page,
}) => {
  const title = `Pending permanent deletion ${crypto.randomUUID()}`;
  const [sample] = samples;
  if (!sample) {
    throw new Error("Missing sample image");
  }
  await paste(page, title);
  const capture = page.getByRole("dialog", { name: "New Item" });
  await capture.getByLabel("Choose a file").setInputFiles({
    name: sample.filename,
    mimeType: sample.type,
    buffer: Buffer.from(sample.bytes),
  });
  await expect(
    capture.getByRole("img", { name: `Preview: ${sample.filename}` })
  ).toBeVisible();
  await capture.getByLabel("Title", { exact: true }).fill(title);
  await capture.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByRole("link", { name: "Inbox", exact: true }).click();
  await openFromInbox(page, title);
  const image = page
    .getByRole("region", { name: "Content" })
    .getByRole("img", { name: sample.filename });
  const src = await image.getAttribute("src");
  if (src === null) {
    throw new Error("Missing original image URL");
  }
  const assetId = z
    .uuid()
    .parse(new URL(src, page.url()).pathname.split("/").at(-1));
  const failure = new URL("/__test_fail_delete", process.env.S3_ENDPOINT);
  failure.searchParams.set("assetId", assetId);
  await moveToTrash(page);
  await expect(page).toHaveURL("/all-items");
  await page.getByRole("link", { name: "Trash", exact: true }).click();
  const entry = page.getByRole("link", { name: title, exact: true });
  await entry.click();
  await page.getByRole("button", { name: "More Trash actions" }).click();
  await page.getByRole("menuitem", { name: "Delete permanently…" }).click();
  await fetch(failure, { method: "PUT" });
  try {
    await page
      .getByRole("alertdialog", { name: "Delete permanently?" })
      .getByRole("button", { name: "Delete permanently" })
      .click();
    await expect(
      page.getByRole("heading", { name: "Trash", exact: true })
    ).toBeVisible();
    await expect(entry).toHaveCount(0);
    const warning = page.getByRole("alert").filter({
      hasText: "Some files are awaiting removal from storage.",
    });
    await expect(warning).toBeVisible();
    await page.reload();
    await expect(warning).toBeVisible();
    const inaccessible = await page.request.get(src);
    expect(inaccessible.status()).toBe(404);
  } finally {
    await fetch(failure, { method: "DELETE" });
  }
  await page.getByRole("button", { name: "Retry file cleanup" }).click();
  await expect(
    page.getByRole("button", { name: "Retry file cleanup" })
  ).toHaveCount(0);
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Retry file cleanup" })
  ).toHaveCount(0);
});

test("New Item says where something is missing and saves with Command or Control and Enter", async ({
  page,
}) => {
  await page
    .getByRole("navigation", { name: "Library navigation" })
    .getByRole("button", { name: "New Item", exact: true })
    .click();
  const dialog = page.getByRole("dialog", { name: "New Item" });
  const content = dialog.getByLabel("Content", { exact: true });
  await expect(content).toBeFocused();
  await settleEditorFocus(page);
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(content).toBeFocused();
  const text = `Saved by keyboard ${crypto.randomUUID()}`;
  await page.keyboard.insertText(text);
  await page.keyboard.press("ControlOrMeta+Enter");
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText("Item saved", { exact: true })).toBeVisible();
});

test("a save that fails offline can be repeated from the keyboard", async ({
  page,
  context,
}) => {
  await page
    .getByRole("navigation", { name: "Library navigation" })
    .getByRole("button", { name: "New Item", exact: true })
    .click();
  const dialog = page.getByRole("dialog", { name: "New Item" });
  await expect(dialog.getByLabel("Content", { exact: true })).toBeFocused();
  await page.keyboard.insertText(`Offline ${crypto.randomUUID()}`);
  await context.setOffline(true);
  await page.keyboard.press("ControlOrMeta+Enter");
  await expect(
    dialog.getByRole("button", { name: "Retry save" })
  ).toBeFocused();
  await context.setOffline(false);
  await page.keyboard.press("Enter");
  await expect(dialog).toHaveCount(0);
});
