import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

import { AxeBuilder } from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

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
  await page.getByRole("button", { name: "New Item" }).click();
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

test("source file tabs autosave bytes with BOM and line endings and preserve undo across tabs", async ({
  page,
}) => {
  const title = `Source editing ${crypto.randomUUID()}`;
  await page.getByRole("button", { name: "New Item" }).click();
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
  await page.getByRole("button", { name: "Edit Item", exact: true }).click();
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

test("stale autosave shows a conflict and keeps the unpublished local draft", async ({
  page,
  context,
}) => {
  const title = `Concurrent edit ${crypto.randomUUID()}`;
  await page.getByRole("button", { name: "New Item" }).click();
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
