import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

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
  await capture
    .getByRole("textbox", { name: "Content", exact: true })
    .fill(original);
  await capture.getByLabel("Title", { exact: true }).fill(original);
  await capture.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByRole("button", { name: `Open Item: ${original}` }).click();
  await page.getByRole("button", { name: "Edit Item", exact: true }).focus();
  await page.keyboard.press("Enter");
  await page.getByLabel("Title", { exact: true }).fill(`${original} updated`);
  await page
    .getByLabel("Description", { exact: true })
    .fill("Edited description");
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
    page.getByText(`${original} revised`, { exact: true })
  ).toBeVisible();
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
