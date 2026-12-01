import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { AxeBuilder } from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { z } from "zod";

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
  await expect(page.getByRole("button", { name: "New Item" })).toBeEnabled();
});

const paste = async (page: Page, value: string) => {
  await page.evaluate(async (text) => {
    await navigator.clipboard.writeText(text);
  }, value);
  await page.keyboard.press("ControlOrMeta+V");
};

test("owner captures pasted text in two actions and defaults to Inbox", async ({
  page,
}) => {
  await paste(page, "Keyboard capture note");
  const dialog = page.getByRole("dialog", { name: "New Item" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel("Title", { exact: true })).toHaveValue(
    "Keyboard capture note"
  );
  await expect(dialog.getByText("Inbox", { exact: true })).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: "Save", exact: true })
  ).toBeFocused();
  const accessibility = await new AxeBuilder({ page }).analyze();
  expect(accessibility.violations).toEqual([]);
  await page.keyboard.press("Enter");
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText("Item saved", { exact: true })).toBeVisible();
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
  await expect(dialog.getByLabel("Content", { exact: true })).toHaveValue(link);
  await expect(
    dialog.getByRole("checkbox", { name: "Design", exact: true })
  ).toBeChecked();
  await expect(
    dialog.getByRole("checkbox", { name: "Inbox", exact: true })
  ).not.toBeChecked();
  await page.keyboard.press("Enter");
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText("Item saved", { exact: true })).toBeVisible();

  await page.getByRole("link", { name: "Navigation", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Navigation", exact: true })
  ).toBeVisible();
  const code = "const reusable = 42;\n";
  await paste(page, code);
  await expect(dialog.getByText("Code", { exact: true })).toBeVisible();
  await expect(
    dialog.getByRole("checkbox", { name: "Design / Navigation", exact: true })
  ).toBeChecked();
  await expect(dialog.getByLabel("Content", { exact: true })).toHaveValue(code);
  await expect(
    dialog.getByRole("button", { name: "Save", exact: true })
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(dialog).toHaveCount(0);
  await paste(page, code);
  await expect(dialog.getByLabel("Content", { exact: true })).toHaveValue(code);
  await dialog.getByLabel("Title", { exact: true }).fill("Revised code title");
  await dialog.getByRole("checkbox", { name: "Inbox", exact: true }).click();
  await page.route(
    "**/api/rpc/items/capture",
    async (route) => {
      await route.abort("failed");
    },
    { times: 1 }
  );
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog.getByRole("alert")).toContainText("Unable to save Item");
  await expect(dialog.getByLabel("Title", { exact: true })).toHaveValue(
    "Revised code title"
  );
  await expect(dialog.getByLabel("Content", { exact: true })).toHaveValue(code);
  await expect(
    dialog.getByRole("checkbox", { name: "Inbox", exact: true })
  ).toBeChecked();
  await dialog.getByLabel("Title", { exact: true }).press("ControlOrMeta+A");
  await paste(page, "Edited through clipboard");
  await expect(dialog.getByLabel("Title", { exact: true })).toHaveValue(
    "Edited through clipboard"
  );
  await expect(dialog).toHaveCount(1);
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(
    page.getByText("Item saved", { exact: true }).last()
  ).toBeVisible();

  const guidance = page.getByRole("region", { name: "Collection guidance" });
  await guidance.getByRole("button", { name: "Edit", exact: true }).click();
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
    content: z.array(
      z.object({ assetId: z.uuid(), kind: z.string(), filename: z.string() })
    ),
  }),
});
const samples = [
  {
    filename: "pixel.png",
    type: "image/png",
    kind: "image",
    bytes: [
      ...Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jqioAAAAASUVORK5CYII=",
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
    await expect(
      dialog.getByText(sample.filename, { exact: true })
    ).toBeVisible();
    const response = page.waitForResponse((result) =>
      result.url().endsWith("/api/rpc/items/capture")
    );
    await dialog.getByRole("button", { name: "Save", exact: true }).click();
    const result = await response;
    expect(result.ok()).toBe(true);
    const saved = responseSchema.parse(await result.json());
    const [file] = saved.json.content;
    if (!file) {
      throw new Error("Expected stored attachment.");
    }
    expect(file).toMatchObject({
      filename: sample.filename,
      kind: sample.kind,
    });
    const downloaded = await page.request.get(`/api/assets/${file.assetId}`);
    expect(downloaded.ok()).toBe(true);
    const bytes = await downloaded.body();
    expect([...bytes]).toEqual(sample.bytes);
    await expect(dialog).toHaveCount(0);
    const denied = await request.get(`/api/assets/${file.assetId}`);
    expect(denied.status()).toBe(401);
  });
}

test("normalized duplicate Source warns, cancels and explicitly creates a separate Item", async ({
  page,
}) => {
  const url = `http://localhost/duplicate-${crypto.randomUUID()}`;
  const original = `${url}#original`;
  const dialog = page.getByRole("dialog", { name: "New Item" });
  await page.getByRole("link", { name: "Design", exact: true }).click();
  await paste(page, original);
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
  const choose = async (choice: string) => {
    await paste(page, `${url}#repeated`);
    await dialog.getByRole("button", { name: "Save", exact: true }).click();
    const warning = page.getByRole("alertdialog", { name: "Duplicate source" });
    await expect(warning).toBeVisible();
    await expect(warning.getByText("Item ID", { exact: true })).toHaveCount(1);
    await expect(
      warning.getByText("Original reference", { exact: true })
    ).toBeVisible();
    await expect(warning.getByText("Active", { exact: true })).toBeVisible();
    await expect(warning.getByText("Design", { exact: true })).toBeVisible();
    await expect(warning.getByText(original, { exact: true })).toBeVisible();
    await expect(
      warning.getByText(saved.json.id, { exact: true })
    ).toBeVisible();
    await expect(
      warning.getByRole("button", { name: "Cancel", exact: true })
    ).toBeFocused();
    if (choice === "Cancel") {
      const accessibility = await new AxeBuilder({ page }).analyze();
      expect(accessibility.violations).toEqual([]);
    }
    await warning.getByRole("button", { name: choice, exact: true }).click();
    await expect(warning).toHaveCount(0);
    await expect(dialog).toHaveCount(0);
  };
  await choose("Cancel");
  await choose("Create separate Item");
  await expect(
    page.getByText("Item saved", { exact: true }).last()
  ).toBeVisible();
});
