import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

import { AxeBuilder } from "@axe-core/playwright";
import { expect } from "@playwright/test";

import { test } from "./fixtures/browser";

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
  await page.getByRole("button", { name: "Close toast" }).click();
  await page.getByRole("button", { name: "Other properties" }).click();
  const updated = page
    .getByText("Updated", { exact: true })
    .locator("..")
    .locator("time");
  await expect(updated).toBeVisible();
  const updatedBefore = await updated.textContent();
  if (updatedBefore === null) {
    throw new Error("Missing Updated timestamp");
  }
  await page.getByRole("button", { name: "Edit Item", exact: true }).focus();
  await page.keyboard.press("Enter");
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
  await page.getByLabel("Notes", { exact: true }).fill("Edited notes");
  await page.getByLabel("Usage", { exact: true }).fill("New usage");
  await page.getByLabel("Scope", { exact: true }).fill("New scope");
  await page.getByLabel("Compatibility", { exact: true }).fill("Bun");
  await page.getByLabel("Tags", { exact: true }).fill("example, updated");
  await page.getByRole("button", { name: "Add Source", exact: true }).click();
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
  await expect(page.getByText("Recipe", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Other properties" }).click();
  await expect(updated).toHaveText(/\d{1,2}:\d{2}:\d{2}\.\d{3} [AP]M UTC/u);
  await expect(updated).not.toHaveText(updatedBefore);
  await Promise.all(
    [
      "Edited project",
      "Edited notes",
      "New usage",
      "New scope",
      "Bun",
      "example, updated",
    ].map(async (value) => {
      await expect(page.getByText(value, { exact: true })).toBeVisible();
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
    const assessment = page.getByRole("region", {
      name: "Stance",
      exact: true,
    });
    await expect(
      assessment.getByRole("heading", { name: "Stance" })
    ).toBeVisible();
    await expect(assessment).toContainText("Unspecified");
  };
  await captureItem(reference, "Reference");
  const referenceUrl = page.url();
  await page.getByRole("button", { name: "Edit Item", exact: true }).focus();
  await page.keyboard.press("Enter");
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
  await expect(
    page.getByRole("region", { name: "Stance", exact: true })
  ).toContainText("Avoid");
  await expect(page.getByText("Reference", { exact: true })).toBeVisible();

  await captureItem(principle, "Principle");
  const principleUrl = page.url();
  await page.getByRole("button", { name: "Edit Item", exact: true }).click();
  await stance.selectOption("rule");
  await page
    .getByLabel("Scope", { exact: true })
    .fill("Keyboard-operated desktop navigation");
  await page.getByRole("button", { name: "Done", exact: true }).click();
  const assessment = page.getByRole("region", { name: "Stance", exact: true });
  await expect(assessment).toContainText("Rule");
  await expect(assessment).toContainText(
    "Keyboard-operated desktop navigation"
  );
  await expect(page.getByText("Principle", { exact: true })).toBeVisible();

  await page.goto(referenceUrl);
  await expect(assessment).toContainText("Avoid");
  await page.goto(principleUrl);
  await expect(assessment).toContainText("Rule");
  await expect(assessment).toContainText(
    "Keyboard-operated desktop navigation"
  );
  const accessibility = await new AxeBuilder({ page }).analyze();
  expect(accessibility.violations).toEqual([]);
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

  const maturity = page.getByRole("region", { name: "Maturity", exact: true });
  await expect(maturity.getByText("Raw", { exact: true })).toBeVisible();
  const markReviewed = maturity.getByRole("button", {
    name: "Mark as reviewed",
  });
  await expect(markReviewed).toBeEnabled();
  await markReviewed.focus();
  await page.keyboard.press("Enter");
  await expect(maturity.getByText("Reviewed", { exact: true })).toBeVisible();
  await page.reload();
  await expect(maturity.getByText("Reviewed", { exact: true })).toBeVisible();
  const accessibility = await new AxeBuilder({ page }).analyze();
  expect(accessibility.violations).toEqual([]);

  const markRaw = maturity.getByRole("button", { name: "Mark as raw" });
  await expect(markRaw).toBeEnabled();
  await markRaw.focus();
  await page.keyboard.press("Space");
  await expect(maturity.getByText("Raw", { exact: true })).toBeVisible();
  await page.reload();
  await expect(maturity.getByText("Raw", { exact: true })).toBeVisible();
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
  const validity = page.getByRole("region", { name: "Validity", exact: true });
  await expect(
    validity.getByText("Unspecified", { exact: true })
  ).toBeVisible();
  const edit = validity.getByRole("button", { name: "Change Validity" });
  await expect(edit).toBeEnabled();
  await edit.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Change Validity" });
  const selector = dialog.getByLabel("Validity", { exact: true });
  await expect(selector.locator("option")).toHaveText([
    "Unspecified",
    "Verified",
    "Needs reverification",
    "Deprecated",
  ]);
  await selector.selectOption("verified");
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog.getByText("Enter the verification scope.")).toBeVisible();
  await selector.selectOption("needs-reverification");
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(
    validity.getByText("Needs reverification", { exact: true })
  ).toBeVisible();
  await edit.click();
  await selector.selectOption("verified");
  await dialog
    .getByLabel("Verification scope", { exact: true })
    .fill("Desktop browsers");
  await dialog.getByLabel("Version", { exact: true }).fill("2.4");
  await dialog
    .getByLabel("Conditions", { exact: true })
    .fill("Keyboard navigation enabled");
  await dialog
    .getByLabel("Verification date", { exact: true })
    .fill("2026-12-09");
  await dialog
    .getByLabel("Verification notes", { exact: true })
    .fill("Checked the example.");
  const dialogAccessibility = await new AxeBuilder({ page }).analyze();
  expect(dialogAccessibility.violations).toEqual([]);
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(validity.getByText("Verified", { exact: true })).toBeVisible();
  await page.reload();
  await Promise.all(
    [
      "Verified",
      "Desktop browsers",
      "2.4",
      "Keyboard navigation enabled",
      "2026-12-09",
      "Checked the example.",
      "User",
    ].map(async (value) => {
      await expect(validity.getByText(value, { exact: true })).toBeVisible();
    })
  );
  await expect(
    page
      .getByRole("region", { name: "Maturity" })
      .getByText("Raw", { exact: true })
  ).toBeVisible();
  const detailAccessibility = await new AxeBuilder({ page }).analyze();
  expect(detailAccessibility.violations).toEqual([]);
  await edit.click();
  await expect(
    dialog.getByRole("button", { name: "Save", exact: true })
  ).toBeDisabled();
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(
    validity.getByRole("region", { name: "Verification history" })
  ).toHaveCount(0);
  await edit.click();
  await selector.selectOption("deprecated");
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(validity.getByText("Deprecated", { exact: true })).toBeVisible();
  await page.reload();
  await expect(validity.getByText("Deprecated", { exact: true })).toBeVisible();
});

test("owner reverifies technical edits and retains current and previous evidence through Archive", async ({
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
  const validity = page.getByRole("region", { name: "Validity", exact: true });
  const maturity = page.getByRole("region", { name: "Maturity", exact: true });
  await maturity.getByRole("button", { name: "Mark as reviewed" }).click();
  await expect(maturity.getByText("Reviewed", { exact: true })).toBeVisible();
  const verify = validity.getByRole("button", { name: "Verify", exact: true });
  await expect(verify).toBeEnabled();
  await verify.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Verify", exact: true });
  await dialog
    .getByLabel("Verification scope", { exact: true })
    .fill("Number return");
  await dialog
    .getByLabel("Verification date", { exact: true })
    .fill("2026-12-09");
  await dialog
    .getByLabel("Verification notes", { exact: true })
    .fill("Checked integer.");
  await dialog.getByRole("button", { name: "Verify", exact: true }).click();
  await expect(validity.getByText("Verified", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Edit Item", exact: true }).click();
  await page.getByLabel("Title", { exact: true }).fill(`${title} corrected`);
  await page.getByLabel("Tags", { exact: true }).fill("number");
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
  await expect(validity.getByText("Verified", { exact: true })).toBeVisible();
  await expect(
    validity.getByText("Number return", { exact: true })
  ).toBeVisible();
  await expect(
    validity.getByRole("region", { name: "Verification history" })
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Edit Item", exact: true }).click();
  await expect(preserve).not.toBeChecked();
  await page.getByLabel("Compatibility", { exact: true }).fill("Python");
  await expect(page.getByRole("status")).toHaveText("Saved");
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await page.reload();
  await expect(
    validity.getByText("Needs reverification", { exact: true })
  ).toBeVisible();
  await expect(
    validity.getByText("No current verification recorded.")
  ).toBeVisible();
  const history = validity.getByRole("region", {
    name: "Verification history",
  });
  await expect(
    history.getByText("Number return", { exact: true })
  ).toBeVisible();
  await expect(
    history.getByText("Checked integer.", { exact: true })
  ).toBeVisible();
  const reverify = validity.getByRole("button", {
    name: "Reverify",
    exact: true,
  });
  await expect(reverify).toBeEnabled();
  await reverify.focus();
  await page.keyboard.press("Enter");
  const reverifyDialog = page.getByRole("dialog", {
    name: "Reverify",
    exact: true,
  });
  const scope = reverifyDialog.getByLabel("Verification scope", {
    exact: true,
  });
  const date = reverifyDialog.getByLabel("Verification date", { exact: true });
  const notes = reverifyDialog.getByLabel("Verification notes", {
    exact: true,
  });
  await expect(scope).toHaveValue("");
  await expect(date).toHaveValue("");
  await expect(notes).toHaveValue("");
  await scope.fill("Python integer return");
  await date.fill("2026-12-10");
  await notes.fill("Checked the revised Python example.");
  await reverifyDialog.getByLabel("Version", { exact: true }).fill("3.14");
  await reverifyDialog
    .getByLabel("Conditions", { exact: true })
    .fill("Python interpreter");
  const dialogAccessibility = await new AxeBuilder({ page }).analyze();
  expect(dialogAccessibility.violations).toEqual([]);
  await reverifyDialog
    .getByRole("button", { name: "Reverify", exact: true })
    .click();
  await expect(reverifyDialog).toHaveCount(0);
  const current = validity.getByRole("region", {
    name: "Current verification",
  });
  const assertAssessment = async () => {
    await expect(validity.getByText("Verified", { exact: true })).toBeVisible();
    await expect(maturity.getByText("Reviewed", { exact: true })).toBeVisible();
    await expect(current).toContainText("Python integer return");
    await expect(current).toContainText("2026-12-10");
    await expect(current).toContainText("Checked the revised Python example.");
    await expect(current).toContainText("3.14");
    await expect(current).toContainText("Python interpreter");
    await expect(current).not.toContainText("Checked integer.");
    await expect(history).toContainText("Number return");
    await expect(history).toContainText("2026-12-09");
    await expect(history).toContainText("Checked integer.");
    await expect(history).not.toContainText("Python integer return");
  };
  await assertAssessment();
  await page.getByRole("button", { name: "Archive", exact: true }).click();
  await page
    .getByRole("alertdialog", { name: "Archive Item" })
    .getByRole("button", { name: "Archive", exact: true })
    .click();
  await expect(page.getByText("Archived", { exact: true })).toBeVisible();
  await page.reload();
  await assertAssessment();
  await page.getByRole("button", { name: "Unarchive", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Archive", exact: true })
  ).toBeEnabled();
  // The Item page breadcrumb also links to Inbox; use the rail.
  await page
    .getByRole("navigation", { name: "Library navigation" })
    .getByRole("link", { name: "Inbox", exact: true })
    .click();
  // Inbox rows select the Item; its pane links to the Item page.
  await page
    .getByRole("listbox", { name: "Inbox Items" })
    .getByRole("option")
    .filter({ hasText: `${title} corrected` })
    .click();
  await page
    .getByRole("article", { name: `${title} corrected` })
    .getByRole("link", { name: "Open", exact: true })
    .click();
  await page.reload();
  await expect(page.getByText("Archived", { exact: true })).toHaveCount(0);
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

  const maturity = page.getByRole("region", { name: "Maturity", exact: true });
  const second = await context.newPage();
  await second.goto(page.url());
  const secondMaturity = second.getByRole("region", {
    name: "Maturity",
    exact: true,
  });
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
  await maturity.getByRole("button", { name: "Mark as reviewed" }).click();
  try {
    await started.promise;
    await expect(
      maturity.getByRole("button", { name: "Saving…" })
    ).toBeDisabled();
    await expect(maturity.getByText("Raw", { exact: true })).toBeVisible();
    await secondMaturity
      .getByRole("button", { name: "Mark as reviewed" })
      .click();
    await expect(
      secondMaturity.getByText("Reviewed", { exact: true })
    ).toBeVisible();
  } finally {
    release.resolve(undefined);
  }
  await expect(maturity.getByRole("alert")).toContainText(
    "Item changed in another session."
  );
  await expect(maturity.getByText("Reviewed", { exact: true })).toBeVisible();
  await maturity.getByRole("button", { name: "Mark as raw" }).click();
  await expect(maturity.getByText("Raw", { exact: true })).toBeVisible();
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
  const validity = page.getByRole("region", { name: "Validity", exact: true });
  await validity.getByRole("button", { name: "Change Validity" }).click();
  const verification = page.getByRole("dialog", { name: "Change Validity" });
  await verification
    .getByLabel("Validity", { exact: true })
    .selectOption("verified");
  await verification
    .getByLabel("Verification scope", { exact: true })
    .fill("Original source bytes");
  await verification
    .getByLabel("Verification date", { exact: true })
    .fill("2026-12-09");
  await verification.getByRole("button", { name: "Save", exact: true }).click();
  await expect(validity.getByText("Verified", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Edit Item", exact: true }).click();
  await page
    .getByRole("checkbox", {
      name: "Preserve verification for writing corrections only",
    })
    .check();
  await page.getByRole("button", { name: "Edit source files" }).click();
  const first = page.getByRole("textbox", { name: "Source file: source.ts" });
  await expect(first).toBeVisible();
  await first.press("ControlOrMeta+a");
  await first.press("ArrowLeft");
  await first.pressSequentially("X");
  await expect(page.getByRole("status")).toHaveText("Saved");
  await page.getByRole("tab", { name: "second.txt" }).click();
  const second = page.getByRole("textbox", { name: "Source file: second.txt" });
  await second.press("ControlOrMeta+a");
  await second.press("ArrowLeft");
  await second.pressSequentially("Y");
  await expect(page.getByRole("status")).toHaveText("Saved");
  await page.getByRole("tab", { name: "source.ts" }).click();
  await first.press("ControlOrMeta+z");
  await expect(first).not.toContainText("Xone");
  await first.press("ControlOrMeta+Shift+z");
  await expect(first).toContainText("Xone");
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(
    validity.getByText("Needs reverification", { exact: true })
  ).toBeVisible();
  await expect(
    validity.getByRole("region", { name: "Verification history" })
  ).toContainText("Original source bytes");
  await expect(
    validity.getByRole("region", { name: "Current verification" })
  ).toHaveCount(0);
  const download = async (filename: string) => {
    const pending = page.waitForEvent("download");
    await page.getByRole("button", { name: `Download ${filename}` }).click();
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
  await page.getByRole("button", { name: "Edit Item", exact: true }).click();
  await page.getByRole("button", { name: "Edit source files" }).click();
  await expect(page.getByRole("tab", { name: "binary.dat" })).toHaveCount(0);
  const editor = page.getByRole("textbox", { name: "Source file: pom.xml" });
  await expect(editor).toBeVisible();
  await editor.press("ControlOrMeta+End");
  await editor.pressSequentially("<!-- description -->");
  await expect(page.getByRole("status")).toHaveText("Saved");
  await page.getByRole("tab", { name: "invalid.xml" }).click();
  await expect(page.getByRole("alert")).toContainText(
    "Unable to load this file as text.",
    { timeout: 15_000 }
  );
  await expect(
    page.getByRole("textbox", { name: "Source file: invalid.xml" })
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Done", exact: true }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download pom.xml" }).click();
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
  await page.getByRole("button", { name: "Edit Item", exact: true }).click();
  await page.getByRole("textbox", { name: "Content", exact: true }).waitFor();
  await second.getByRole("button", { name: "Edit Item", exact: true }).click();
  await second.getByLabel("Title", { exact: true }).fill(`${title} published`);
  await second.getByRole("button", { name: "Done", exact: true }).click();
  await expect(
    second.getByRole("heading", { name: `${title} published` })
  ).toBeVisible();
  await page
    .getByLabel("Title", { exact: true })
    .fill("Unpublished local draft");
  await expect(page.getByRole("status")).toHaveText("Save failed");
  await expect(page.getByRole("alert")).toContainText(
    "Item changed in another session."
  );
  await expect(page.getByLabel("Title", { exact: true })).toHaveValue(
    "Unpublished local draft"
  );
  await expect(
    page.getByRole("button", { name: "Retry and finish" })
  ).toBeDisabled();
  await page.getByRole("button", { name: "Discard edits and reload" }).click();
  await expect(
    page.getByRole("heading", { name: `${title} published` })
  ).toBeVisible();
  await second.close();
});
