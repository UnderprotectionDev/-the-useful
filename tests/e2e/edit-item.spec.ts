import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

import { AxeBuilder } from "@axe-core/playwright";
import { expect } from "@playwright/test";
import type { BrowserContext, Locator, Page } from "@playwright/test";

import { test } from "./fixtures/browser";
import { settleEditorFocus } from "./fixtures/editor-focus";
import {
  archiveItem,
  editItem,
  inspector,
  openInspectorTab,
} from "./fixtures/item-page";
import { ownerClient } from "./fixtures/owner-client";
import { revealRow } from "./fixtures/workbench-list";

const ordinal = (n: number) => {
  if (n % 100 >= 11 && n % 100 <= 13) {
    return "th";
  }
  return ["th", "st", "nd", "rd"][n % 10] ?? "th";
};

// A local day `daysAgo` before today, as the Verify dialog's calendar labels
// it and as the Item page prints it.
const pastDay = (daysAgo: number) => {
  const day = new Date();
  day.setDate(day.getDate() - daysAgo);
  const month = day.toLocaleString("en-US", { month: "long" });
  return {
    day,
    label: `${month} ${day.getDate()}${ordinal(day.getDate())}, ${day.getFullYear()}`,
    printed: new Intl.DateTimeFormat("en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
    }).format(day),
  };
};

// Choose "Date checked" in the Verify dialog's calendar.
const chooseDateChecked = async (
  page: Page,
  dialog: Locator,
  daysAgo: number
) => {
  const target = pastDay(daysAgo);
  await dialog
    .getByRole("button", { name: "Date checked", exact: true })
    .click();
  if (target.day.getMonth() !== new Date().getMonth()) {
    await page
      .getByRole("button", { name: "Go to the Previous Month" })
      .click();
  }
  await page
    .getByRole("button", { name: new RegExp(target.label, "u") })
    .click();
  return target.printed;
};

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
  await page.goto("/");
});

test("Edit uses the revision returned by an in-flight preview refresh", async ({
  page,
  context,
  baseURL,
}) => {
  const owner = await ownerClient(context, baseURL);
  const title = `Refreshing Item ${crypto.randomUUID()}`;
  const { id } = await owner.items.capture({
    title,
    content: { kind: "text", text: "Original content" },
    collectionIds: [],
  });
  const { revision } = await owner.items.detail({ id });
  await page.goto(`/items/${id}`);
  const mode = page.getByRole("radiogroup", { name: "Item mode" });
  const edit = mode.getByRole("radio", { name: "Edit", exact: true });
  const preview = mode.getByRole("radio", { name: "Preview", exact: true });
  await expect(edit).toBeEnabled();

  const started = Promise.withResolvers<undefined>();
  const release = Promise.withResolvers<undefined>();
  await page.route(
    "**/api/rpc/items/detail",
    async (route) => {
      started.resolve(undefined);
      await release.promise;
      await route.continue();
    },
    { times: 1 }
  );
  try {
    await page.clock.setFixedTime(new Date(Date.now() + 60_000));
    await page.evaluate(() =>
      window.dispatchEvent(new Event("visibilitychange"))
    );
    await started.promise;
    await edit.click();
    await expect(edit).toBeChecked();
    await expect(page.getByLabel("Title", { exact: true })).toHaveCount(0);
    await preview.click();
    await expect(preview).toBeChecked();
    await edit.click();
    await expect(edit).toBeChecked();
    await owner.items.update({ id, revision, title: `${title} refreshed` });
  } finally {
    release.resolve(undefined);
  }

  await expect(page.getByLabel("Title", { exact: true })).toHaveValue(
    `${title} refreshed`
  );
  const editor = page.getByRole("textbox", { name: "Content", exact: true });
  await editor.fill("Saved after the refresh");
  await expect(page.getByRole("status")).toHaveText("Saved");
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(page.getByRole("region", { name: "Content" })).toContainText(
    "Saved after the refresh"
  );
});

test("code is editable before highlighting and decorations follow the typed text", async ({
  page,
  context,
  baseURL,
}) => {
  const owner = await ownerClient(context, baseURL);
  const { id } = await owner.items.capture({
    title: `Code edit ${crypto.randomUUID()}`,
    content: {
      kind: "code",
      language: "typescript",
      text: Array.from(
        { length: 300 },
        (_, i) => `const line${i} = ${i};`
      ).join("\n"),
    },
    collectionIds: [],
  });
  await page.goto(`/items/${id}`);
  const previewLines = page
    .getByRole("region", { name: "Content", exact: true })
    .locator("[data-slot=code-block-line]");
  await expect(previewLines).toHaveCount(13);
  const started = Promise.withResolvers<undefined>();
  const release = Promise.withResolvers<undefined>();
  await page.route(
    /\/code-parser(?:-[^/]+\.js|\.ts)(?:\?.*)?$/u,
    async (route) => {
      started.resolve(undefined);
      await release.promise;
      await route.continue();
    },
    { times: 1 }
  );
  const editor = page.getByRole("textbox", { name: "Content", exact: true });
  const code = editor.locator("pre");
  const highlighted = code.locator(".shiki");
  try {
    await editItem(page);
    await expect(editor).toBeEditable();
    await started.promise;
    await expect(highlighted).toHaveCount(0);
    // The start of the first line.
    await code.click({ position: { x: 1, y: 8 } });
    await expect
      .poll(async () => await page.evaluate(() => getSelection()?.type))
      .toBe("Caret");
    await page.keyboard.insertText("let value = 7; ");
    await expect(code).toContainText("let value = 7;");
  } finally {
    release.resolve(undefined);
  }
  await expect(highlighted.first()).toHaveText("let");
  await expect(highlighted.last()).toHaveText(";");
  await editor.press("ControlOrMeta+z");
  await expect(code).not.toContainText("let value = 7;");
  await expect(highlighted.first()).toHaveText("const");
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await page.getByRole("button", { name: "Show 287 more lines" }).click();
  await expect(previewLines).toHaveCount(300);
  await expect(previewLines.last().locator("span[style]").first()).toHaveText(
    "const"
  );
});

const tableCell = (type: "tableHeader" | "tableCell", text: string) => ({
  type,
  content: [{ type: "paragraph", content: [{ type: "text", text }] }],
});

test("a click in the blank space below the Content starts a new line", async ({
  page,
  context,
  baseURL,
}) => {
  const owner = await ownerClient(context, baseURL);
  const { id } = await owner.items.capture({
    title: `Closing table ${crypto.randomUUID()}`,
    content: {
      document: {
        version: 1,
        doc: {
          type: "doc",
          content: [
            {
              type: "table",
              content: [
                {
                  type: "tableRow",
                  content: [
                    tableCell("tableHeader", "App type"),
                    tableCell("tableHeader", "Dismiss"),
                  ],
                },
                {
                  type: "tableRow",
                  content: [
                    tableCell("tableCell", "Notes"),
                    tableCell("tableCell", "Button"),
                  ],
                },
              ],
            },
          ],
        },
      },
      files: [],
    },
    collectionIds: [],
  });
  const { revision } = await owner.items.detail({ id });
  await page.goto(`/items/${id}`);
  await editItem(page);
  const editor = page.getByRole("textbox", { name: "Content", exact: true });
  await expect(editor).toBeEditable();
  const lines = editor.locator(":scope > p");
  await expect(lines).toHaveCount(0);
  // Below the table, `offset` pixels past the end of the Content.
  const clickBelow = async (offset: number) => {
    await editor.evaluate((node) => {
      node.scrollIntoView({ block: "center" });
    });
    const box = await editor.boundingBox();
    if (box === null) {
      throw new Error("Missing editor");
    }
    await page.mouse.click(box.x + 100, box.y + box.height + offset);
  };

  // Right under the table, where the document has no line yet.
  await clickBelow(10);
  await expect(editor).toBeFocused();
  await page.keyboard.type("Below the table");
  await expect(lines).toHaveText(["Below the table"]);
  // Further down, after text: a new line, reused while it is empty.
  await clickBelow(120);
  await expect(lines).toHaveCount(2);
  await editor.locator("td").first().click();
  await clickBelow(60);
  await page.keyboard.type("Next line");
  await expect(lines).toHaveText(["Below the table", "Next line"]);

  await page.getByRole("button", { name: "Done", exact: true }).click();
  const content = page.getByRole("region", { name: "Content", exact: true });
  await expect(content).toContainText("Next line");
  const saved = await owner.items.detail({ id });
  expect(saved.revision).not.toBe(revision);
  expect(saved.content.doc.content.map(({ type }) => type)).toEqual([
    "table",
    "paragraph",
    "paragraph",
  ]);

  // Opening Edit without a change saves nothing.
  await editItem(page);
  await expect(editor).toBeEditable();
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(content).toBeVisible();
  const reopened = await owner.items.detail({ id });
  expect(reopened.revision).toBe(saved.revision);
});

const codeTokens = async (locator: Locator) =>
  await locator.evaluateAll((spans) =>
    spans.map((span) => [span.textContent, span.getAttribute("style")])
  );

test("typing retains code colours and settles to the same result as a fresh block", async ({
  page,
  context,
  baseURL,
}) => {
  const owner = await ownerClient(context, baseURL);
  const text = Array.from(
    { length: 300 },
    (_, index) => `const line${index} = ${index};`
  ).join("\n");
  const { id } = await owner.items.capture({
    title: `Highlighted edits ${crypto.randomUUID()}`,
    content: [text, `//${text}`].map((value) => ({
      kind: "code",
      language: "typescript",
      text: value,
    })),
    collectionIds: [],
  });
  await page.goto(`/items/${id}`);
  await editItem(page);
  const editor = page.getByRole("textbox", { name: "Content", exact: true });
  const edited = editor.locator("pre").first();
  const reference = editor.locator("pre").last();
  const editedTokens = edited.locator(".shiki");
  const referenceTokens = reference.locator(".shiki");
  await expect(editedTokens.first()).toHaveText("const");
  await expect(referenceTokens.first()).toHaveText("//const line0 = 0;");
  await edited.click({ position: { x: 1, y: 8 } });

  // Check the DOM after each mutation, including updates between the two keys.
  await edited.evaluate((block: HTMLElement) => {
    const observer = new MutationObserver(() => {
      if (!block.querySelector(".shiki")) {
        block.dataset.coloursDisappeared = "true";
      }
    });
    observer.observe(block, {
      characterData: true,
      childList: true,
      subtree: true,
    });
  });
  // The editor places the caret just after the press.
  await expect
    .poll(
      async () =>
        await edited.evaluate((block) =>
          block.contains(document.getSelection()?.anchorNode ?? null)
        )
    )
    .toBe(true);
  await page.keyboard.press("/");
  await page.keyboard.press("/");
  await expect(edited).toHaveText(`//${text}`);
  const expected = await codeTokens(referenceTokens);
  await expect
    .poll(async () => await codeTokens(editedTokens))
    .toEqual(expected);
  await expect(edited).not.toHaveAttribute("data-colours-disappeared", "true");

  await editor.press("ControlOrMeta+z");
  await expect(edited).toHaveText(text);
  await expect(editedTokens.first()).toHaveText("const");
  const language = editor.getByLabel("Language", { exact: true }).first();
  await language.fill("plain text");
  await expect(editedTokens).toHaveCount(0);
  expect(await codeTokens(referenceTokens)).toEqual(expected);
  await language.fill("TypeScript");
  await expect(editedTokens.first()).toHaveText("const");
});

test("owner edits an existing Item with keyboard and sees autosaved metadata and Content", async ({
  page,
}) => {
  const original = `Edit fixture ${crypto.randomUUID()}`;
  await page
    .getByRole("navigation", { name: "Library navigation" })
    .getByRole("button", { name: "New Item", exact: true })
    .click();
  const capture = page.getByRole("dialog", { name: "New Item" });
  const captureEditor = capture.getByRole("textbox", {
    name: "Content",
    exact: true,
  });
  await captureEditor.fill(original);
  await captureEditor.press("ControlOrMeta+a");
  await captureEditor.press("ControlOrMeta+b");
  await capture.getByLabel("Title", { exact: true }).fill(original);
  await capture.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByRole("button", { name: `Open Item: ${original}` }).click();
  const closeToast = page.getByLabel("Close toast");
  await closeToast.click();
  // The accessibility scan below must not catch the toast while it closes.
  await expect(closeToast).toHaveCount(0);
  // History shows the Item's Revision; each autosave publishes a new one.
  await openInspectorTab(page, "History");
  const revision = inspector(page)
    .getByRole("region", { name: "Timeline", exact: true })
    .getByText("Revision", { exact: true })
    .locator("..")
    .locator("dd");
  await expect(revision).toBeVisible();
  const revisionBefore = await revision.textContent();
  if (revisionBefore === null) {
    throw new Error("Missing Revision");
  }
  await page
    .getByRole("radiogroup", { name: "Item mode" })
    .getByRole("radio", { name: "Preview", exact: true })
    .focus();
  await page.keyboard.press("ArrowRight");
  await page.getByLabel("Title", { exact: true }).fill(`${original} updated`);
  await expect(
    page.getByRole("textbox", { name: "Content", exact: true })
  ).toBeVisible();
  const accessibility = await new AxeBuilder({ page }).analyze();
  expect(accessibility.violations).toEqual([]);
  await page
    .getByLabel("Description", { exact: true })
    .fill("Edited description");
  await page.getByLabel("Item type", { exact: true }).selectOption("Recipe");
  await page.getByLabel("Your note", { exact: true }).fill("Edited notes");
  await page.getByLabel("Usage", { exact: true }).fill("New usage");
  await page.getByLabel("Scope", { exact: true }).fill("New scope");
  await page.getByLabel("Compatibility", { exact: true }).fill("Bun");
  const tags = page.getByLabel("Tags", { exact: true });
  await tags.fill("example");
  await tags.press("Enter");
  await tags.fill("updated");
  await tags.press("Enter");
  await page.getByRole("button", { name: "Add Source", exact: true }).click();
  await page
    .getByRole("button", { name: "Project, commit and document" })
    .click();
  await page.getByLabel("Project 1").fill("Edited project");
  const editor = page.getByRole("textbox", { name: "Content", exact: true });
  await editor.press("ControlOrMeta+a");
  await editor.press("ArrowRight");
  await editor.pressSequentially(" revised");
  await expect(page.getByRole("status")).toHaveText("Saved");
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: `${original} updated` })
  ).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Content", exact: true }).locator("strong")
  ).toHaveText(`${original} revised`);
  await expect(
    page
      .getByRole("list", { name: "Item status" })
      .getByText("Recipe", { exact: true })
  ).toBeVisible();
  await expect(revision).not.toHaveText(revisionBefore);
  await openInspectorTab(page, "Details");
  await Promise.all(
    [
      "Edited project",
      "Edited notes",
      "New usage",
      "New scope",
      "Bun",
      "example",
      "updated",
    ].map(async (value) => {
      await expect(
        inspector(page).getByText(value, { exact: true })
      ).toBeVisible();
    })
  );
  await page.reload();
  await expect(
    page.getByRole("heading", { name: `${original} updated` })
  ).toBeVisible();
  await expect(
    page.getByText("Edited description", { exact: true })
  ).toBeVisible();
});

test("owner distinguishes an Avoid Reference from a scoped Rule Principle", async ({
  page,
}) => {
  const reference = `Stance Reference ${crypto.randomUUID()}`;
  const principle = `Stance Principle ${crypto.randomUUID()}`;
  // The Stance card on the Organize tab; Scope is listed under "Use it".
  const assessment = page.getByRole("region", { name: "Stance", exact: true });
  const useIt = page.getByRole("region", { name: "Use it", exact: true });
  const status = page.getByRole("list", { name: "Item status" });
  const captureItem = async (title: string, type: string) => {
    await page
      .getByRole("navigation", { name: "Library navigation" })
      .getByRole("button", { name: "New Item", exact: true })
      .click();
    const capture = page.getByRole("dialog", { name: "New Item" });
    await capture
      .getByRole("textbox", { name: "Content", exact: true })
      .fill(title);
    await capture.getByLabel("Title", { exact: true }).fill(title);
    const itemType = capture.getByRole("combobox", {
      name: "Item type",
      exact: true,
    });
    await itemType.click();
    await page.getByRole("option", { name: type, exact: true }).click();
    await expect(itemType).toContainText(type);
    await expect(
      capture.getByRole("combobox", { name: "Stance", exact: true })
    ).toContainText("Unspecified");
    await capture.getByRole("button", { name: "Save", exact: true }).click();
    await page.getByRole("button", { name: `Open Item: ${title}` }).click();
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
    await openInspectorTab(page, "Organize");
    await expect(
      assessment.getByRole("heading", { name: "Stance" })
    ).toBeVisible();
    await expect(assessment).toContainText("Unspecified");
  };
  await captureItem(reference, "Reference");
  const referenceUrl = page.url();
  await page
    .getByRole("radiogroup", { name: "Item mode" })
    .getByRole("radio", { name: "Preview", exact: true })
    .focus();
  await page.keyboard.press("ArrowRight");
  const stance = page.getByLabel("Stance", { exact: true });
  await expect(stance).toHaveValue("unspecified");
  await expect(stance.locator("option")).toHaveText([
    "Unspecified",
    "Inspiration",
    "Preference",
    "Rule",
    "Alternative",
    "Avoid",
  ]);
  await stance.focus();
  await expect(stance).toBeFocused();
  await stance.selectOption("avoid");
  await expect(stance).toHaveValue("avoid");
  const done = page.getByRole("button", { name: "Done", exact: true });
  await expect(done).toBeEnabled();
  await done.focus();
  await page.keyboard.press("Enter");
  await expect(assessment).toContainText("Avoid");
  await expect(status.getByText("Reference", { exact: true })).toBeVisible();

  await captureItem(principle, "Principle");
  const principleUrl = page.url();
  await editItem(page);
  await stance.selectOption("rule");
  await page
    .getByLabel("Scope", { exact: true })
    .fill("Keyboard-operated desktop navigation");
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(assessment).toContainText("Rule");
  await expect(status.getByText("Principle", { exact: true })).toBeVisible();
  await openInspectorTab(page, "Details");
  await expect(useIt).toContainText("Keyboard-operated desktop navigation");

  await page.goto(referenceUrl);
  await openInspectorTab(page, "Organize");
  await expect(assessment).toContainText("Avoid");
  await page.goto(principleUrl);
  await expect(useIt).toContainText("Keyboard-operated desktop navigation");
  await openInspectorTab(page, "Organize");
  await expect(assessment).toContainText("Rule");
  const accessibility = await new AxeBuilder({ page }).analyze();
  expect(accessibility.violations).toEqual([]);

  // The Stance card's popover changes the Rule scope without Edit mode.
  await assessment.getByRole("button", { name: "Stance: Rule" }).click();
  const scope = page.getByLabel("Rule scope", { exact: true });
  await expect(scope).toHaveValue("Keyboard-operated desktop navigation");
  await scope.fill("Touch navigation");
  await page.getByRole("button", { name: "Save stance", exact: true }).click();
  await expect(scope).toHaveCount(0);
  await page.reload();
  await expect(useIt).toContainText("Touch navigation");
  await openInspectorTab(page, "Organize");
  await assessment.getByRole("button", { name: "Stance: Rule" }).click();
  await page.getByRole("radio", { name: /^Avoid/u }).click();
  await page.getByRole("button", { name: "Save stance", exact: true }).click();
  await expect(
    assessment.getByRole("button", { name: "Stance: Avoid" })
  ).toBeVisible();
});

test("owner marks an Item Reviewed and Raw again with the keyboard", async ({
  page,
}) => {
  const title = `Maturity example ${crypto.randomUUID()}`;
  await page
    .getByRole("navigation", { name: "Library navigation" })
    .getByRole("button", { name: "New Item", exact: true })
    .click();
  const capture = page.getByRole("dialog", { name: "New Item" });
  await capture
    .getByRole("textbox", { name: "Content", exact: true })
    .fill("Review this example.");
  await capture.getByLabel("Title", { exact: true }).fill(title);
  await capture.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByRole("button", { name: `Open Item: ${title}` }).click();

  await openInspectorTab(page, "Organize");
  const maturity = page.getByRole("region", { name: "Maturity", exact: true });
  const raw = maturity.getByRole("radio", { name: "Raw", exact: true });
  const reviewed = maturity.getByRole("radio", {
    name: "Reviewed",
    exact: true,
  });
  await expect(raw).toBeChecked();
  await expect(raw).toBeEnabled();
  await raw.focus();
  await page.keyboard.press("ArrowRight");
  await expect(reviewed).toBeChecked();
  await expect(reviewed).toBeEnabled();
  await page.reload();
  await openInspectorTab(page, "Organize");
  await expect(reviewed).toBeChecked();
  const accessibility = await new AxeBuilder({ page }).analyze();
  expect(accessibility.violations).toEqual([]);

  await expect(reviewed).toBeEnabled();
  await reviewed.focus();
  await page.keyboard.press("ArrowLeft");
  await expect(raw).toBeChecked();
  await expect(raw).toBeEnabled();
  await page.reload();
  await openInspectorTab(page, "Organize");
  await expect(raw).toBeChecked();
  await expect(
    page.getByRole("region", { name: "Content", exact: true })
  ).toContainText("Review this example.");
});

test("owner records and reviews technical Validity evidence", async ({
  page,
}) => {
  const title = `Validity example ${crypto.randomUUID()}`;
  await page
    .getByRole("navigation", { name: "Library navigation" })
    .getByRole("button", { name: "New Item", exact: true })
    .click();
  const capture = page.getByRole("dialog", { name: "New Item" });
  await capture
    .getByRole("textbox", { name: "Content", exact: true })
    .fill("A validated recipe.");
  await capture.getByLabel("Title", { exact: true }).fill(title);
  await capture.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByRole("button", { name: `Open Item: ${title}` }).click();
  await openInspectorTab(page, "Organize");
  // The Validity card's menu sets Validity; Verified opens Verify Item. The
  // evidence is listed under "Verified against" and earlier evidence on the
  // History tab.
  const validity = page.getByRole("region", { name: "Validity", exact: true });
  const evidence = page.getByRole("region", {
    name: "Verified against",
    exact: true,
  });
  const edit = validity.getByRole("button", { name: /^Validity: /u });
  const choose = async (name: string) => {
    await edit.click();
    await page.getByRole("menuitemradio", { name, exact: true }).click();
  };
  await expect(edit).toHaveAccessibleName("Validity: Unspecified");
  await expect(edit).toBeEnabled();
  await edit.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menuitemradio")).toHaveText([
    "Unspecified",
    "Verify…",
    "Needs reverification",
    "Deprecated",
  ]);
  await page.keyboard.press("Escape");
  await choose("Verify…");
  const dialog = page.getByRole("dialog", { name: "Verify Item" });
  await dialog.getByRole("button", { name: "Verify", exact: true }).click();
  await expect(dialog.getByText("Enter the verification scope.")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await choose("Verify…");
  const scope = dialog.getByLabel("Where did you check it?", { exact: true });
  await scope.fill("Typed scope");
  await page.keyboard.press("Escape");
  const discard = page.getByRole("alertdialog", {
    name: "Discard this draft?",
  });
  await discard.getByRole("button", { name: "Keep editing" }).click();
  await expect(scope).toHaveValue("Typed scope");
  await dialog.getByRole("button", { name: "Close", exact: true }).click();
  await discard.getByRole("button", { name: "Discard", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await choose("Verify…");
  await expect(scope).toHaveValue("");
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await choose("Needs reverification");
  await expect(edit).toHaveAccessibleName("Validity: Needs reverification");
  await expect(evidence).toContainText("No previous verification is recorded.");
  // An Item that needs reverification is reverified, even without a basis.
  await choose("Reverify…");
  const reverify = page.getByRole("dialog", { name: "Reverify Item" });
  await expect(reverify).toContainText("No previous verification is recorded.");
  await expect(
    reverify.getByLabel("Version you checked", { exact: true })
  ).toBeFocused();
  await reverify
    .getByLabel("Where did you check it?", { exact: true })
    .fill("Desktop browsers");
  await reverify.getByLabel("Version you checked", { exact: true }).fill("2.4");
  await reverify
    .getByLabel("Conditions", { exact: true })
    .fill("Keyboard navigation enabled");
  const checked = await chooseDateChecked(page, reverify, 1);
  await reverify
    .getByLabel("What did you observe?", { exact: true })
    .fill("Checked the example.");
  const dialogAccessibility = await new AxeBuilder({ page }).analyze();
  expect(dialogAccessibility.violations).toEqual([]);
  await reverify.getByRole("button", { name: "Reverify", exact: true }).click();
  await expect(reverify).toHaveCount(0);
  await expect(edit).toHaveAccessibleName("Validity: Verified");
  await page.reload();
  await openInspectorTab(page, "Organize");
  await expect(edit).toHaveAccessibleName("Validity: Verified");
  await Promise.all(
    [
      "Desktop browsers",
      "2.4",
      "Keyboard navigation enabled",
      `${checked} · by you`,
      "Checked the example.",
    ].map(async (value) => {
      await expect(evidence.getByText(value, { exact: true })).toBeVisible();
    })
  );
  await expect(
    page
      .getByRole("region", { name: "Maturity" })
      .getByRole("radio", { name: "Raw", exact: true })
  ).toBeChecked();
  const detailAccessibility = await new AxeBuilder({ page }).analyze();
  expect(detailAccessibility.violations).toEqual([]);
  await openInspectorTab(page, "History");
  await expect(
    page.getByRole("region", { name: "Verification history", exact: true })
  ).toContainText("No earlier verification.");
  await openInspectorTab(page, "Organize");
  await choose("Deprecated");
  await expect(edit).toHaveAccessibleName("Validity: Deprecated");
  await page.reload();
  await openInspectorTab(page, "Organize");
  await expect(edit).toHaveAccessibleName("Validity: Deprecated");
  await expect(
    page.getByRole("region", { name: "Last verified against", exact: true })
  ).toContainText("Kept as history. You deprecated this Item.");
});

test("a writing correction can keep the verification and a technical edit retires it", async ({
  page,
}) => {
  const title = `Verified edits ${crypto.randomUUID()}`;
  await page
    .getByRole("navigation", { name: "Library navigation" })
    .getByRole("button", { name: "New Item", exact: true })
    .click();
  const capture = page.getByRole("dialog", { name: "New Item" });
  await capture
    .getByRole("textbox", { name: "Content", exact: true })
    .fill("Return a integar.");
  await capture.getByLabel("Title", { exact: true }).fill(title);
  await capture.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByRole("button", { name: `Open Item: ${title}` }).click();
  await openInspectorTab(page, "Organize");
  const validity = page
    .getByRole("region", { name: "Validity", exact: true })
    .getByRole("button", { name: /^Validity: /u });
  const maturity = page.getByRole("region", { name: "Maturity", exact: true });
  const reviewed = maturity.getByRole("radio", {
    name: "Reviewed",
    exact: true,
  });
  const evidence = page.getByRole("region", {
    name: "Verified against",
    exact: true,
  });
  const history = page.getByRole("region", {
    name: "Verification history",
    exact: true,
  });
  await reviewed.click();
  await expect(reviewed).toBeChecked();
  const verify = evidence.getByRole("button", { name: "Verify", exact: true });
  await expect(verify).toBeEnabled();
  await verify.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Verify Item", exact: true });
  await dialog
    .getByLabel("Where did you check it?", { exact: true })
    .fill("Number return");
  await chooseDateChecked(page, dialog, 1);
  await dialog
    .getByLabel("What did you observe?", { exact: true })
    .fill("Checked integer.");
  await dialog.getByRole("button", { name: "Verify", exact: true }).click();
  await expect(validity).toHaveAccessibleName("Validity: Verified");
  await editItem(page);
  await page.getByLabel("Title", { exact: true }).fill(`${title} corrected`);
  const tags = page.getByLabel("Tags", { exact: true });
  await tags.fill("number");
  await tags.press("Enter");
  const preserve = page.getByRole("checkbox", {
    name: "Preserve verification for writing corrections only",
  });
  await preserve.focus();
  await page.keyboard.press("Space");
  await expect(preserve).toBeChecked();
  await page
    .getByRole("textbox", { name: "Content", exact: true })
    .fill("Return an integer.");
  await expect(page.getByRole("status")).toHaveText("Saved");
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(validity).toHaveAccessibleName("Validity: Verified");
  await expect(
    evidence.getByText("Number return", { exact: true })
  ).toBeVisible();
  await openInspectorTab(page, "History");
  await expect(history).toContainText("No earlier verification.");
  await editItem(page);
  await expect(preserve).not.toBeChecked();
  await page.getByLabel("Compatibility", { exact: true }).fill("Python");
  await expect(page.getByRole("status")).toHaveText("Saved");
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await page.reload();
  await openInspectorTab(page, "Organize");
  await expect(validity).toHaveAccessibleName("Validity: Needs reverification");
  // Only the retired basis is left: the section names it the last one.
  const lastEvidence = page.getByRole("region", {
    name: "Last verified against",
    exact: true,
  });
  await expect(lastEvidence).toContainText("Moved to history on");
  await expect(
    page.getByRole("region", { name: "Needs reverification", exact: true })
  ).toBeVisible();
  await openInspectorTab(page, "History");
  await expect(
    history.getByText("Number return", { exact: true })
  ).toBeVisible();
  await expect(
    history.getByText("Checked integer.", { exact: true })
  ).toBeVisible();
});

test("a reverified Item keeps its current and previous evidence through Archive", async ({
  page,
  context,
  baseURL,
}) => {
  const owner = await ownerClient(context, baseURL);
  const title = `Reverified ${crypto.randomUUID()}`;
  const { id } = await owner.items.capture({
    title,
    content: { kind: "text", text: "Return an integer." },
    collectionIds: [],
  });
  const read = await owner.items.update({
    id,
    revision: 0,
    maturity: "reviewed",
  });
  const { day, printed: firstChecked } = pastDay(1);
  const verified = await owner.items.setValidity({
    id,
    revision: read.revision,
    validity: "verified",
    evidence: {
      scope: "Number return",
      date: day.toLocaleDateString("sv-SE"),
      version: "",
      conditions: "",
      notes: "Checked integer.",
    },
  });
  await owner.items.update({
    id,
    revision: verified.revision,
    compatibility: "Python",
  });
  await page.goto(`/items/${id}`);
  const validity = page
    .getByRole("region", { name: "Validity", exact: true })
    .getByRole("button", { name: /^Validity: /u });
  const reviewed = page
    .getByRole("region", { name: "Maturity", exact: true })
    .getByRole("radio", { name: "Reviewed", exact: true });
  const current = page.getByRole("region", {
    name: "Current verification",
    exact: true,
  });
  const history = page.getByRole("region", {
    name: "Verification history",
    exact: true,
  });
  const lastEvidence = page.getByRole("region", {
    name: "Last verified against",
    exact: true,
  });
  await openInspectorTab(page, "Organize");
  const reverify = lastEvidence.getByRole("button", {
    name: "Reverify",
    exact: true,
  });
  await expect(reverify).toBeEnabled();
  await reverify.focus();
  await page.keyboard.press("Enter");
  const reverifyDialog = page.getByRole("dialog", {
    name: "Reverify Item",
    exact: true,
  });
  const scope = reverifyDialog.getByLabel("Where did you check it?", {
    exact: true,
  });
  const notes = reverifyDialog.getByLabel("What did you observe?", {
    exact: true,
  });
  await expect(scope).toHaveValue("");
  await expect(notes).toHaveValue("");
  await expect(reverifyDialog).toContainText("Last time: Number return");
  // The content changed, so the earlier basis cannot be kept.
  await expect(
    reverifyDialog.getByRole("checkbox", { name: /^Keep the /u })
  ).toBeDisabled();
  await scope.fill("Python integer return");
  const today = pastDay(0).printed;
  await notes.fill("Checked the revised Python example.");
  await reverifyDialog
    .getByLabel("Version you checked", { exact: true })
    .fill("3.14");
  await reverifyDialog
    .getByLabel("Conditions", { exact: true })
    .fill("Python interpreter");
  const dialogAccessibility = await new AxeBuilder({ page }).analyze();
  expect(dialogAccessibility.violations).toEqual([]);
  await reverifyDialog
    .getByRole("button", { name: "Reverify", exact: true })
    .click();
  await expect(reverifyDialog).toHaveCount(0);
  const assertAssessment = async () => {
    await openInspectorTab(page, "Organize");
    await expect(validity).toHaveAccessibleName("Validity: Verified");
    await expect(reviewed).toBeChecked();
    await openInspectorTab(page, "History");
    await expect(current).toContainText("Python integer return");
    await expect(current).toContainText(today);
    await expect(current).toContainText("Checked the revised Python example.");
    await expect(current).toContainText("3.14");
    await expect(current).toContainText("Python interpreter");
    await expect(current).not.toContainText("Checked integer.");
    await expect(history).toContainText("Number return");
    await expect(history).toContainText(firstChecked);
    await expect(history).toContainText("Checked integer.");
    await expect(history).not.toContainText("Python integer return");
  };
  await assertAssessment();
  const status = page.getByRole("list", { name: "Item status" });
  await archiveItem(page);
  await expect(status.getByText("Archived", { exact: true })).toBeVisible();
  await page.reload();
  await assertAssessment();
  await page.getByRole("button", { name: "Unarchive", exact: true }).click();
  await expect(status.getByText("Active", { exact: true })).toBeVisible();
  // The Item page breadcrumb also links to Inbox; use the rail.
  await page
    .getByRole("navigation", { name: "Library navigation" })
    .getByRole("link", { name: "Inbox", exact: true })
    .click();
  // Inbox rows select the Item; its pane links to the Item page.
  const inboxRow = page
    .getByRole("listbox", { name: "Inbox Items" })
    .getByRole("option")
    .filter({ hasText: title });
  await revealRow(inboxRow);
  await inboxRow.click();
  await page
    .getByRole("article", { name: title })
    .getByRole("link", { name: "Open", exact: true })
    .click();
  await page.reload();
  await expect(status.getByText("Archived", { exact: true })).toHaveCount(0);
  await assertAssessment();
  const accessibility = await new AxeBuilder({ page }).analyze();
  expect(accessibility.violations).toEqual([]);
});

test("a concurrent Maturity change is refreshed before another review action", async ({
  page,
  context,
}) => {
  const title = `Concurrent review ${crypto.randomUUID()}`;
  await page
    .getByRole("navigation", { name: "Library navigation" })
    .getByRole("button", { name: "New Item", exact: true })
    .click();
  const capture = page.getByRole("dialog", { name: "New Item" });
  await capture
    .getByRole("textbox", { name: "Content", exact: true })
    .fill(title);
  await capture.getByLabel("Title", { exact: true }).fill(title);
  await capture.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByRole("button", { name: `Open Item: ${title}` }).click();

  await openInspectorTab(page, "Organize");
  const maturity = page.getByRole("region", { name: "Maturity", exact: true });
  const option = (name: "Raw" | "Reviewed") =>
    maturity.getByRole("radio", { name, exact: true });
  const second = await context.newPage();
  await second.goto(page.url());
  await openInspectorTab(second, "Organize");
  const secondReviewed = second
    .getByRole("region", { name: "Maturity", exact: true })
    .getByRole("radio", { name: "Reviewed", exact: true });
  const started = Promise.withResolvers<undefined>();
  const release = Promise.withResolvers<undefined>();
  await page.route(
    "**/api/rpc/items/update",
    async (route) => {
      started.resolve(undefined);
      await release.promise;
      await route.continue();
    },
    { times: 1 }
  );
  await option("Reviewed").click();
  try {
    await started.promise;
    // The switch holds the saved value and is disabled while saving.
    await expect(option("Reviewed")).toBeDisabled();
    await expect(option("Raw")).toBeChecked();
    await secondReviewed.click();
    await expect(secondReviewed).toBeChecked();
  } finally {
    release.resolve(undefined);
  }
  await expect(maturity.getByRole("alert")).toContainText(
    "Item changed in another session."
  );
  await expect(option("Reviewed")).toBeChecked();
  await option("Raw").click();
  await expect(option("Raw")).toBeChecked();
  await expect(maturity.getByRole("alert")).toHaveCount(0);
  await second.close();
});

test("source file tabs autosave bytes with BOM and line endings and preserve undo across tabs", async ({
  page,
}) => {
  const title = `Source editing ${crypto.randomUUID()}`;
  await page
    .getByRole("navigation", { name: "Library navigation" })
    .getByRole("button", { name: "New Item", exact: true })
    .click();
  const capture = page.getByRole("dialog", { name: "New Item" });
  const utf16 = Buffer.concat([
    Buffer.from([255, 254]),
    Buffer.from("one\r\ntwo\r\n", "utf16le"),
  ]);
  const mixed = Buffer.from("alpha\r\nbeta\ngamma\r\n", "utf-8");
  await capture.getByLabel("Choose a file").setInputFiles([
    { name: "source.ts", mimeType: "text/plain", buffer: utf16 },
    { name: "second.txt", mimeType: "text/plain", buffer: mixed },
  ]);
  await capture.getByLabel("Title", { exact: true }).fill(title);
  await capture.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByRole("button", { name: `Open Item: ${title}` }).click();
  await openInspectorTab(page, "Organize");
  const validity = page
    .getByRole("region", { name: "Validity", exact: true })
    .getByRole("button", { name: /^Validity: /u });
  await validity.click();
  await page
    .getByRole("menuitemradio", { name: "Verify…", exact: true })
    .click();
  const verification = page.getByRole("dialog", { name: "Verify Item" });
  await verification
    .getByLabel("Where did you check it?", { exact: true })
    .fill("Original source bytes");
  await verification
    .getByRole("button", { name: "Verify", exact: true })
    .click();
  await expect(validity).toHaveAccessibleName("Validity: Verified");
  await editItem(page);
  await page
    .getByRole("checkbox", {
      name: "Preserve verification for writing corrections only",
    })
    .check();
  // Each stored text file opens in the file editor from the Inspector.
  const files = page.getByRole("complementary", { name: "Edit properties" });
  await files.getByRole("button", { name: "Edit source.ts" }).click();
  const first = page.getByRole("textbox", { name: "Source file: source.ts" });
  await expect(first).toBeVisible();
  await first.press("ControlOrMeta+a");
  await first.press("ArrowLeft");
  await first.pressSequentially("X");
  await expect(page.getByRole("status")).toHaveText("Saved");
  await files.getByRole("button", { name: "Edit second.txt" }).click();
  const second = page.getByRole("textbox", { name: "Source file: second.txt" });
  await second.press("ControlOrMeta+a");
  await second.press("ArrowLeft");
  await second.pressSequentially("Y");
  await expect(page.getByRole("status")).toHaveText("Saved");
  await files.getByRole("button", { name: "Edit source.ts" }).click();
  await first.press("ControlOrMeta+z");
  await expect(first).not.toContainText("Xone");
  await first.press("ControlOrMeta+Shift+z");
  await expect(first).toContainText("Xone");
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await openInspectorTab(page, "Organize");
  await expect(validity).toHaveAccessibleName("Validity: Needs reverification");
  await openInspectorTab(page, "History");
  await expect(
    page.getByRole("region", { name: "Verification history", exact: true })
  ).toContainText("Original source bytes");
  await expect(
    page.getByRole("region", { name: "Current verification", exact: true })
  ).toContainText("No current verification recorded.");
  await openInspectorTab(page, "Details");
  const download = async (filename: string) => {
    const pending = page.waitForEvent("download");
    await inspector(page)
      .getByRole("button", { name: `Download ${filename}` })
      .click();
    const result = await pending;
    return await readFile(await result.path());
  };
  expect(await download("source.ts")).toEqual(
    Buffer.concat([
      Buffer.from([255, 254]),
      Buffer.from("Xone\r\ntwo\r\n", "utf16le"),
    ])
  );
  expect(await download("second.txt")).toEqual(
    Buffer.from("Yalpha\r\nbeta\ngamma\r\n", "utf-8")
  );
});

test("recognized XML source files are editable as text without changing encoding or line endings", async ({
  page,
}) => {
  const title = `XML source ${crypto.randomUUID()}`;
  const xml = Buffer.from(
    '<?xml version="1.0" encoding="UTF-8"?>\r\n<project/>\r\n',
    "utf-8"
  );
  await page
    .getByRole("navigation", { name: "Library navigation" })
    .getByRole("button", { name: "New Item", exact: true })
    .click();
  const capture = page.getByRole("dialog", { name: "New Item" });
  await capture.getByLabel("Choose a file").setInputFiles([
    { name: "pom.xml", mimeType: "application/xml", buffer: xml },
    {
      name: "invalid.xml",
      mimeType: "application/xml",
      buffer: Buffer.concat([xml, Buffer.from([0])]),
    },
    {
      name: "binary.dat",
      mimeType: "application/octet-stream",
      buffer: Buffer.from([0, 255, 65]),
    },
  ]);
  await capture.getByLabel("Title", { exact: true }).fill(title);
  await capture.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByRole("button", { name: `Open Item: ${title}` }).click();
  await editItem(page);
  const files = page.getByRole("complementary", { name: "Edit properties" });
  await expect(
    files.getByRole("button", { name: "Download binary.dat" })
  ).toBeVisible();
  await expect(
    files.getByRole("button", { name: "Edit binary.dat" })
  ).toHaveCount(0);
  await files.getByRole("button", { name: "Edit pom.xml" }).click();
  await expect(page.getByRole("tab", { name: "binary.dat" })).toHaveCount(0);
  const editor = page.getByRole("textbox", { name: "Source file: pom.xml" });
  await expect(editor).toBeVisible();
  await editor.press("ControlOrMeta+End");
  await editor.pressSequentially("<!-- description -->");
  await expect(page.getByRole("status")).toHaveText("Saved");
  await files.getByRole("button", { name: "Edit invalid.xml" }).click();
  await expect(page.getByRole("alert")).toContainText(
    "Unable to load this file as text.",
    { timeout: 15_000 }
  );
  await expect(
    page.getByRole("textbox", { name: "Source file: invalid.xml" })
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Done", exact: true }).click();
  const download = page.waitForEvent("download");
  await inspector(page)
    .getByRole("button", { name: "Download pom.xml" })
    .click();
  const result = await download;
  expect(await readFile(await result.path())).toEqual(
    Buffer.concat([xml, Buffer.from("<!-- description -->")])
  );
});

test("stale autosave shows a conflict and keeps the unpublished local draft", async ({
  page,
  context,
}) => {
  const title = `Concurrent edit ${crypto.randomUUID()}`;
  await page
    .getByRole("navigation", { name: "Library navigation" })
    .getByRole("button", { name: "New Item", exact: true })
    .click();
  const capture = page.getByRole("dialog", { name: "New Item" });
  await capture
    .getByRole("textbox", { name: "Content", exact: true })
    .fill("Concurrent Content");
  await capture.getByLabel("Title", { exact: true }).fill(title);
  await capture.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByRole("button", { name: `Open Item: ${title}` }).click();
  const second = await context.newPage();
  await second.goto(page.url());
  await editItem(page);
  await page.getByRole("textbox", { name: "Content", exact: true }).waitFor();
  await editItem(second);
  await second.getByLabel("Title", { exact: true }).fill(`${title} published`);
  await second.getByRole("button", { name: "Done", exact: true }).click();
  await expect(
    second.getByRole("heading", { name: `${title} published` })
  ).toBeVisible();
  await page
    .getByLabel("Title", { exact: true })
    .fill("Unpublished local draft");
  await expect(page.getByRole("status")).toHaveText(
    "Not saved · newer version exists"
  );
  await expect(page.getByRole("alert")).toContainText(
    "Title changed in another session"
  );
  await expect(page.getByLabel("Title", { exact: true })).toHaveValue(
    "Unpublished local draft"
  );
  await expect(
    page.getByRole("button", { name: "Done", exact: true })
  ).toBeDisabled();
  await page.getByRole("button", { name: "Use latest" }).click();
  await expect(page.getByLabel("Title", { exact: true })).toHaveValue(
    `${title} published`
  );
  await second.close();
});

test("a writing correction marked after autosave brings its verification back", async ({
  page,
  context,
  baseURL,
}) => {
  const owner = await ownerClient(context, baseURL);
  const { id } = await owner.items.capture({
    title: `Late correction ${crypto.randomUUID()}`,
    content: { kind: "text", text: "Return a integar." },
    collectionIds: [],
  });
  const { revision } = await owner.items.detail({ id });
  await owner.items.setValidity({
    id,
    revision,
    validity: "verified",
    evidence: {
      scope: "Number return",
      version: "",
      conditions: "",
      date: "2026-12-09",
      notes: "",
    },
  });
  await page.goto(`/items/${id}`);
  await editItem(page);
  const content = page.getByRole("textbox", { name: "Content", exact: true });
  const preserve = page.getByRole("checkbox", {
    name: "Preserve verification for writing corrections only",
  });
  const validity = async () => {
    const detail = await owner.items.detail({ id });
    return detail.validity;
  };
  await content.fill("Return an integer.");
  await expect.poll(validity).toBe("needs-reverification");
  await expect(preserve).toBeVisible();

  await preserve.click();
  await expect.poll(validity).toBe("verified");
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  await content.fill("Return an integer value.");
  await expect
    .poll(async () => {
      const detail = await owner.items.detail({ id });
      return JSON.stringify(detail.content);
    })
    .toContain("integer value");
  expect(await owner.items.detail({ id })).toMatchObject({
    validity: "verified",
    verification: { scope: "Number return" },
    verificationHistory: [],
  });

  // A technical change ends it; the exception is no longer offered.
  await page.getByLabel("Compatibility", { exact: true }).fill("Python");
  await expect.poll(validity).toBe("needs-reverification");
  await expect(preserve).toHaveCount(0);
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await openInspectorTab(page, "Organize");
  await expect(
    page.getByRole("button", { name: "Validity: Needs reverification" })
  ).toBeVisible();
});

test("a Source edit keeps the Source that an autosaved link just created", async ({
  page,
  context,
  baseURL,
}) => {
  const owner = await ownerClient(context, baseURL);
  const { id } = await owner.items.capture({
    title: `Linked Source ${crypto.randomUUID()}`,
    content: { kind: "text", text: "Body" },
    collectionIds: [],
  });
  const url = `http://127.0.0.1:1/${id}`;
  const sources = async () => {
    const detail = await owner.items.detail({ id });
    return detail.sources.map((source) => source.url ?? source.project);
  };
  await page.goto(`/items/${id}`);
  await editItem(page);
  const editor = page.getByRole("textbox", { name: "Content", exact: true });
  await editor.press("ControlOrMeta+End");
  await editor.press("Enter");
  await page.keyboard.type("/link");
  await page.getByRole("menuitem", { name: "Link block", exact: true }).click();
  await settleEditorFocus(page);
  await page.getByLabel("Link URL", { exact: true }).fill(url);
  await expect.poll(sources).toEqual([url]);

  await page.getByRole("button", { name: "Add Source", exact: true }).click();
  await page
    .getByRole("button", { name: "Project, commit and document" })
    .last()
    .click();
  await page.getByLabel("Project 2").fill("Handbook");
  await expect
    .poll(async () => new Set(await sources()))
    .toEqual(new Set([url, "Handbook"]));
});

test("autosave refreshes the edited Item and its pin without reading lists again", async ({
  page,
  context,
  baseURL,
}) => {
  const owner = await ownerClient(context, baseURL);
  const title = `Autosaved ${crypto.randomUUID()}`;
  const { id } = await owner.items.capture({
    title,
    content: { kind: "text", text: "Body" },
    collectionIds: [],
  });
  await owner.items.setPinned({ id, pinned: true });
  await page.goto(`/items/${id}`);
  const pin = page
    .getByRole("navigation", { name: "Pinned" })
    .locator(`a[href="/items/${id}"]`);
  await expect(pin).toHaveAttribute("title", new RegExp(title, "u"));
  await editItem(page);
  await expect(
    page.getByRole("textbox", { name: "Content", exact: true })
  ).toBeVisible();
  const calls: string[] = [];
  page.on("request", (request) => {
    const [, procedure] = request.url().split("/api/rpc/");
    if (procedure !== undefined) {
      calls.push(procedure);
    }
  });
  await page.getByLabel("Title", { exact: true }).fill(`${title} renamed`);
  await expect(pin).toHaveAttribute(
    "title",
    new RegExp(`${title} renamed`, "u")
  );
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  expect(new Set(calls)).toEqual(
    new Set([
      "items/update",
      "items/detail",
      "items/listOpen",
      "items/listPinned",
    ])
  );
});

test("a Tag that could not be saved stays in the Inspector form", async ({
  page,
  context,
  baseURL,
}) => {
  const owner = await ownerClient(context, baseURL);
  const { id } = await owner.items.capture({
    title: `Tagged ${crypto.randomUUID()}`,
    content: { kind: "text", text: "Body" },
    collectionIds: [],
  });
  await page.goto(`/items/${id}`);
  await openInspectorTab(page, "Organize");
  await page.getByRole("button", { name: "Add tag" }).click();
  const tag = page.getByLabel("New Tag");
  await page.route(
    "**/api/rpc/items/update",
    async (route) => {
      await route.abort("failed");
    },
    { times: 1 }
  );
  await tag.fill("x".repeat(101));
  await tag.press("Enter");
  await expect(
    page.getByText("Each Tag must be at most 100 characters.")
  ).toBeVisible();
  await expect(tag).toHaveAttribute("aria-invalid", "true");
  await tag.fill("kept-tag");
  await tag.press("Enter");
  await expect(page.getByText("Unable to save. Try again.")).toBeVisible();
  await expect(tag).toHaveValue("kept-tag");
  await tag.press("Enter");
  await expect(tag).toHaveCount(0);
  await expect(
    page.getByRole("listitem").filter({ hasText: "kept-tag" })
  ).toBeVisible();
});

const openFreshEdit = async (
  page: Page,
  context: BrowserContext,
  baseURL: string | undefined
) => {
  const owner = await ownerClient(context, baseURL);
  const { id } = await owner.items.capture({
    title: `Edit ${crypto.randomUUID()}`,
    content: { kind: "text", text: "Body" },
    collectionIds: [],
  });
  await page.goto(`/items/${id}`);
  await editItem(page);
  await expect(
    page.getByRole("button", { name: "Done", exact: true })
  ).toBeEnabled();
  return id;
};

test("Edit reports the Tag validation message", async ({
  page,
  context,
  baseURL,
}) => {
  await openFreshEdit(page, context, baseURL);
  const tags = page.getByLabel("Tags", { exact: true });
  await tags.fill("x".repeat(101));
  await tags.press("Enter");
  await expect(
    page.getByText("Each Tag must be at most 100 characters.")
  ).toBeVisible();
});

test("Done reveals and focuses an invalid Source URL", async ({
  page,
  context,
  baseURL,
}) => {
  await openFreshEdit(page, context, baseURL);
  await page.getByRole("button", { name: "Add Source" }).click();
  const url = page.getByLabel("URL 1", { exact: true });
  await url.fill("invalid");
  const organize = page
    .getByRole("complementary", { name: "Edit properties" })
    .getByRole("tab", { name: "Organize" });
  await organize.click();
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(url).toBeFocused();
  await expect(page.getByText(/Not a valid URL/u)).toBeVisible();

  await url.fill("https://example.test/source");
  // The Organize tab lists Tags too while it gives way to the field.
  const tags = page.getByRole("textbox", { name: "Tags", exact: true });
  await tags.fill("x".repeat(101));
  await tags.press("Enter");
  await organize.click();
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(tags).toBeFocused();
});

test("Edit adds comma-separated Tags from plain text paste", async ({
  page,
  context,
  baseURL,
}) => {
  const id = await openFreshEdit(page, context, baseURL);
  const tags = page.getByLabel("Tags", { exact: true });
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.evaluate(async () => {
    await navigator.clipboard.writeText("cc, dd");
  });
  await tags.press("ControlOrMeta+v");
  await expect(tags).toHaveValue("cc, dd");
  await tags.press("Enter");
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Edit Item" })).toHaveCount(0);
  const owner = await ownerClient(context, baseURL);
  const detail = await owner.items.detail({ id });
  expect(detail.tags).toEqual(["cc", "dd"]);
});

test("Add a note opens Edit with Your note focused", async ({
  page,
  context,
  baseURL,
}) => {
  const id = await openFreshEdit(page, context, baseURL);
  await expect(page.getByLabel("Title", { exact: true })).toBeFocused();
  await page.goto(`/items/${id}`);
  // New Item is enabled once hydration ends.
  const newItem = page
    .getByRole("navigation", { name: "Library navigation" })
    .getByRole("button", { name: "New Item", exact: true });
  await expect(newItem).toBeEnabled();
  await openInspectorTab(page, "Details");
  await page.getByRole("button", { name: "Add a note", exact: true }).click();
  await expect(page.getByLabel("Your note", { exact: true })).toBeFocused();

  await page.setViewportSize({ width: 1000, height: 850 });
  await page.goto(`/items/${id}`);
  await expect(newItem).toBeEnabled();
  await page.getByRole("button", { name: "Inspector", exact: true }).click();
  await page.getByRole("button", { name: "Add a note", exact: true }).click();
  await expect(page.getByLabel("Your note", { exact: true })).toBeFocused();
});

test("leaving Edit right after typing saves, and an invalid title asks first", async ({
  page,
  context,
  baseURL,
}) => {
  const owner = await ownerClient(context, baseURL);
  const { id } = await owner.items.capture({
    title: `Leave ${crypto.randomUUID()}`,
    content: { kind: "text", text: "Leave" },
    collectionIds: [],
  });
  const title = page.getByLabel("Title", { exact: true });
  const inbox = page
    .getByRole("navigation", { name: "Library navigation" })
    .getByRole("link", { name: "Inbox" });
  await page.goto(`/items/${id}`);
  await editItem(page);
  const renamed = `Left at once ${crypto.randomUUID()}`;
  await title.fill(renamed);
  await inbox.click();
  await expect(page).toHaveURL(/\/inbox/u);
  const saved = await owner.items.detail({ id });
  expect(saved.title).toBe(renamed);

  await page.goto(`/items/${id}`);
  await editItem(page);
  await title.fill("");
  await expect(page.getByText("Enter a title.")).toBeVisible();
  // Losing the focus must not hide the error or claim the Item is saved.
  await page.getByLabel("Description", { exact: true }).click();
  await expect(page.getByLabel("Description", { exact: true })).toBeFocused();
  await expect(page.getByText("Enter a title.")).toBeVisible();
  await expect(page.getByRole("status")).toHaveText("Unsaved changes");
  await inbox.click();
  await expect(page.getByRole("button", { name: "Stay here" })).toBeVisible();
  await expect(page).toHaveURL(new RegExp(id, "u"));

  // Fixing the title saves by itself, and the question goes away.
  await title.fill("Fixed title");
  await expect(page.getByRole("button", { name: "Stay here" })).toHaveCount(0);
  await title.press("Enter");
  await expect(page.getByLabel("Description", { exact: true })).toBeFocused();
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Fixed title" })
  ).toBeVisible();
});

test("leaving Edit during a slow save loses nothing and answers one navigation", async ({
  page,
  context,
  baseURL,
}) => {
  test.setTimeout(60_000);
  const owner = await ownerClient(context, baseURL);
  const original = `Slow ${crypto.randomUUID()}`;
  const { id } = await owner.items.capture({
    title: original,
    content: { kind: "text", text: "Slow" },
    collectionIds: [],
  });
  const title = page.getByLabel("Title", { exact: true });
  const navigation = page.getByRole("navigation", {
    name: "Library navigation",
  });
  const inbox = navigation.getByRole("link", { name: "Inbox" });
  const stay = page.getByRole("button", { name: "Stay here" });
  const update = "**/api/rpc/items/update";
  // Holds the next save until the returned function lets it through.
  const holdSave = async () => {
    const { promise, resolve } = Promise.withResolvers<null>();
    await page.route(
      update,
      async (route) => {
        await promise;
        await route.continue();
      },
      { times: 1 }
    );
    const started = page.waitForRequest(update);
    return {
      started,
      release: () => {
        resolve(null);
      },
    };
  };
  const openEdit = async () => {
    await page.goto("/all-items");
    await page.getByRole("link", { name: original, exact: true }).waitFor();
    await page.goto(`/items/${id}`);
    await editItem(page);
  };

  // Changed back while the first change is still being saved.
  await openEdit();
  let save = await holdSave();
  await title.fill("Changed and reverted");
  await save.started;
  await title.fill(original);
  await inbox.click();
  // The save outlasts the wait, so the page asks; then it needs no answer.
  await expect(stay).toBeVisible({ timeout: 10_000 });
  save.release();
  await expect(stay).toHaveCount(0);
  await expect(page.getByRole("status")).toHaveText("Saved");
  const reverted = await owner.items.detail({ id });
  expect(reverted.title).toBe(original);

  // Done, then another page, while a save runs: both requests are kept.
  save = await holdSave();
  await title.fill(`${original} first`);
  await save.started;
  await title.fill(`${original} second`);
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await inbox.click();
  save.release();
  await expect(page).toHaveURL(/\/inbox/u);
  const second = await owner.items.detail({ id });
  expect(second.title).toBe(`${original} second`);

  // Back, then a link, while a save fails to finish: one question, and
  // staying returns the address of the page on screen.
  await navigation.getByRole("link", { name: "All Items" }).click();
  await page
    .getByRole("link", { name: `${original} second`, exact: true })
    .click();
  await page.getByRole("link", { name: "Open as page" }).click();
  await editItem(page);
  await title.fill("");
  await page.goBack();
  await inbox.click();
  await expect(stay).toBeVisible();
  await stay.click();
  await expect(stay).toHaveCount(0);
  await expect(title).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/items/${id}`, "u"));
});
