import { AxeBuilder } from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

import { ownerClient } from "./fixtures/owner-client";

test.beforeEach(() => {
  test.skip(
    process.env.PRIVATE_ACCESS_TEST_DATABASE !== "1",
    "Requires the isolated owner fixture"
  );
});

test("owner narrows All Items in place, clears an empty search and retries a failed load", async ({
  page,
  context,
  baseURL,
}) => {
  const client = await ownerClient(context, baseURL);
  // Starts with a letter: the URL quotes a query that reads as a number, such
  // as 2e174720.
  const token = `t${crypto.randomUUID().slice(0, 8)}`;
  const title = `Ledger 100%_${token}`;
  await client.items.capture({
    title,
    itemType: "Note",
    content: { kind: "text", text: "Searchable by title only" },
    collectionIds: [],
  });
  const found = await client.items.allItems({ page: 0, query: `0%_${token}` });
  expect(found.items.map((item) => item.title)).toEqual([title]);
  const literal = await client.items.allItems({
    page: 0,
    query: `0_%${token}`,
  });
  expect(literal.items).toEqual([]);

  await page.goto("/all-items");
  const field = page.getByRole("searchbox", {
    name: "Search titles and descriptions",
  });
  await expect(
    page
      .getByRole("navigation", { name: "Library navigation" })
      .getByRole("button", { name: "New Item", exact: true })
  ).toBeEnabled({ timeout: 15_000 });
  const rows = page
    .getByRole("region", { name: "All Items", exact: true })
    .getByRole("listitem");
  await field.fill(token);
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText(title);
  await expect(page).toHaveURL(new RegExp(`query=${token}`, "u"));
  await expect(field).toBeFocused();

  await field.fill(`${token} nothing`);
  await expect(
    page.getByRole("heading", { name: "No Items match" })
  ).toBeVisible();
  const accessibility = await new AxeBuilder({ page }).analyze();
  expect(accessibility.violations).toEqual([]);
  await page.getByRole("button", { name: "Clear search" }).click();
  await expect(field).toHaveValue("");
  await expect(field).toBeFocused();
  await expect(rows.first()).toBeVisible();
  await expect(page).not.toHaveURL(/query=/u);

  await page.route("**/api/rpc/items/allItems", async (route) => {
    await route.abort("failed");
  });
  await field.fill(token.slice(0, 7));
  const alert = page.getByRole("alert").filter({
    hasText: "Couldn’t load Items",
  });
  await expect(alert).toBeVisible({ timeout: 15_000 });
  await page.unroute("**/api/rpc/items/allItems");
  await alert.getByRole("button", { name: "Retry" }).click();
  await expect(alert).toHaveCount(0);
  await expect(rows).toContainText(title);
  await expect(field).toHaveValue(token.slice(0, 7));
});

test("owner keeps the shell and retries when the connection drops between pages", async ({
  page,
  context,
  baseURL,
}) => {
  await ownerClient(context, baseURL);
  await page.goto("/inbox");
  const rail = page.getByRole("navigation", { name: "Library navigation" });
  await expect(
    rail.getByRole("button", { name: "New Item", exact: true })
  ).toBeEnabled({ timeout: 15_000 });
  await page.waitForLoadState("networkidle");
  await context.setOffline(true);
  await rail.getByRole("link", { name: "All Items" }).click();
  const alert = page.getByRole("alert").filter({ hasText: /^Couldn’t load/u });
  await expect(alert).toBeVisible({ timeout: 15_000 });
  await expect(rail).toBeVisible();
  await context.setOffline(false);
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByRole("heading", { name: "All Items" })).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("owner keeps an open list when returning to the window offline", async ({
  page,
  context,
  baseURL,
}) => {
  const client = await ownerClient(context, baseURL);
  const title = `Offline list ${crypto.randomUUID()}`;
  await client.items.capture({
    title,
    content: { kind: "text", text: "Still here" },
    collectionIds: [],
  });
  await page.clock.install();
  await page.goto("/all-items");
  const row = page
    .getByRole("region", { name: "All Items", exact: true })
    .getByRole("listitem")
    .filter({ hasText: title });
  await expect(row).toBeVisible();
  await expect(
    page
      .getByRole("navigation", { name: "Library navigation" })
      .getByRole("button", { name: "New Item", exact: true })
  ).toBeEnabled({ timeout: 15_000 });
  // Past the point where returning to the window refreshes the list.
  await page.clock.runFor(40_000);
  await context.setOffline(true);
  await page.evaluate(() => {
    window.dispatchEvent(new Event("visibilitychange"));
  });
  await page.clock.runFor(20_000);
  await expect(row).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
  await context.setOffline(false);
});

test("owner downloads a file without a preview and retries a failed download", async ({
  page,
  context,
  baseURL,
}) => {
  const client = await ownerClient(context, baseURL);
  const item = await client.items.capture({
    title: `Checkout flow ${crypto.randomUUID()}`,
    content: {
      kind: "file",
      file: new File([new Uint8Array([0, 1, 2, 255])], "checkout-flow.fig", {
        type: "application/octet-stream",
      }),
    },
    collectionIds: [],
  });
  await page.goto(`/items/${item.id}`);
  const figure = page
    .getByRole("region", { name: "Content", exact: true })
    .getByRole("figure");
  await expect(figure).toContainText("Preview unavailable");
  await expect(figure).toContainText("Figma files can’t be previewed here.");
  await expect(figure).toContainText("Figma file · 4 B");
  await expect(
    page.getByRole("button", { name: "Copy for agent" }).first()
  ).toBeEnabled();
  await page.route("**/api/assets/*", async (route) => {
    await route.fulfill({ status: 503 });
  });
  const failure = figure.getByRole("alert");
  // Presses again: the development server may still be hydrating.
  await expect(async () => {
    if (!(await failure.isVisible())) {
      await figure
        .getByRole("button", {
          name: "Download checkout-flow.fig",
          exact: true,
        })
        .press("Enter", { timeout: 1000 });
    }
    await expect(failure).toHaveText("Couldn’t download", { timeout: 2000 });
  }).toPass({ timeout: 15_000 });
  const retry = figure.getByRole("button", {
    name: "Retry download of checkout-flow.fig",
  });
  await expect(retry).toBeFocused();
  const accessibility = await new AxeBuilder({ page }).analyze();
  expect(accessibility.violations).toEqual([]);
  await page.unroute("**/api/assets/*");
  const pending = page.waitForEvent("download");
  await retry.press("Enter");
  const download = await pending;
  expect(download.suggestedFilename()).toBe("checkout-flow.fig");
  await expect(figure.getByRole("alert")).toHaveCount(0);
  await expect(figure.getByRole("status")).toHaveText("Download started");
  // The file can be downloaded again once the confirmation has passed.
  await expect(
    figure.getByRole("button", { name: "Download checkout-flow.fig" })
  ).toBeFocused({ timeout: 10_000 });
});

test("owner sees what a pasted link offers before saving and keeps the draft when the save fails", async ({
  page,
  context,
  baseURL,
}) => {
  await ownerClient(context, baseURL);
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const token = crypto.randomUUID().slice(0, 8);
  const first = `https://library.test/${token}`;
  const second = `https://unread.test/${token}`;
  const pixel = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
    "base64"
  );
  await page.route("https://library.test/*.png", async (route) => {
    expect(route.request().headers().referer).toBeUndefined();
    await route.fulfill({ contentType: "image/png", body: pixel });
  });
  await page.route("**/api/rpc/items/previewLink**", async (route) => {
    const request = decodeURIComponent(
      `${route.request().url()} ${route.request().postData() ?? ""}`
    );
    await route.fulfill({
      json: {
        json: request.includes("library.test")
          ? {
              title: `Navigation Menu – Library ${token}`,
              site: `Library ${token}`,
              image: "https://library.test/share.png",
              favicon: "https://library.test/icon.png",
            }
          : {},
      },
    });
  });
  await page.goto("/inbox");
  await page.evaluate(async (value) => {
    await navigator.clipboard.writeText(value);
  }, first);
  const dialog = page.getByRole("dialog", { name: "New Item" });
  // Pastes again: the development server may still be hydrating.
  await expect(async () => {
    if (!(await dialog.isVisible())) {
      await page.keyboard.press("ControlOrMeta+v");
    }
    await expect(dialog).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 15_000 });
  const title = dialog.getByRole("textbox", { name: "Title", exact: true });
  await expect(dialog.getByText("Fetched", { exact: true })).toBeVisible();
  await expect(title).toHaveValue(`Navigation Menu – Library ${token}`);
  await expect(dialog.getByText("Title · from page")).toBeVisible();
  const preview = dialog.getByRole("figure", { name: "Page preview" });
  await expect(preview).toContainText("library.test");
  await expect(preview).toContainText("Page title, icon and image");
  const accessibility = await new AxeBuilder({ page }).analyze();
  expect(accessibility.violations).toEqual([]);

  const url = dialog.getByLabel("Link URL");
  await url.fill("library navigation menu");
  await expect(preview).toHaveCount(0);
  await url.fill(second);
  await expect(title).toHaveValue(second);
  await expect(preview).toHaveCount(0);

  await title.fill(`My own name ${token}`);
  await url.fill(first);
  await expect(preview).toBeVisible();
  await expect(title).toHaveValue(`My own name ${token}`);
  await dialog
    .getByRole("button", { name: `Edit Source library.test/${token}` })
    .click();
  await expect(dialog.getByLabel("Source URL")).toHaveValue(first);

  await context.setOffline(true);
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog.getByRole("alert")).toContainText("Couldn’t save Item");
  await expect(title).toHaveValue(`My own name ${token}`);
  await expect(title).toBeEditable();
  await context.setOffline(false);
  await dialog.getByRole("button", { name: "Retry save" }).click();
  await expect(dialog).toHaveCount(0);
});

test("owner sees the page preview in a draft opened from New Item", async ({
  page,
  context,
  baseURL,
}) => {
  await ownerClient(context, baseURL);
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  // Longer than an Item title can be.
  const longTitle = `Navigation Menu ${"links ".repeat(80)}`;
  const url = `https://library.test/${crypto.randomUUID().slice(0, 8)}`;
  await page.route("**/api/rpc/items/previewLink**", async (route) => {
    await route.fulfill({ json: { json: { title: longTitle } } });
  });
  await page.goto("/all-items");
  const rail = page.getByRole("navigation", { name: "Library navigation" });
  await rail.getByRole("button", { name: "New Item", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "New Item" });
  await expect(
    dialog.getByRole("textbox", { name: "Content", exact: true })
  ).toBeFocused();
  await page.evaluate(async (value) => {
    await navigator.clipboard.writeText(value);
  }, url);
  await page.keyboard.press("ControlOrMeta+v");
  await expect(
    dialog.getByRole("figure", { name: "Page preview" })
  ).toBeVisible();
  await expect(dialog.getByLabel("Title", { exact: true })).toHaveValue(
    longTitle.slice(0, 300).trim()
  );
  await expect(
    dialog.getByRole("group", { name: "Content toolbar" })
  ).toBeVisible();
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog).toHaveCount(0);
});

test("owner recognizes a trashed Item by its opening and finds its files in History", async ({
  page,
  context,
  baseURL,
}) => {
  const client = await ownerClient(context, baseURL);
  const token = crypto.randomUUID().slice(0, 8);
  const assetId = crypto.randomUUID();
  const file = new File(["open orders"], `orders-${token}.txt`, {
    type: "text/plain",
  });
  const { id } = await client.items.capture({
    title: `Partial index ${token}`,
    collectionIds: [],
    content: {
      document: {
        version: 1,
        doc: {
          type: "doc",
          content: [
            {
              type: "taskList",
              content: [
                {
                  type: "taskItem",
                  attrs: { checked: true },
                  content: [
                    {
                      type: "paragraph",
                      content: [{ type: "text", text: `Done ${token}` }],
                    },
                  ],
                },
                {
                  type: "taskItem",
                  attrs: { checked: false },
                  content: [
                    {
                      type: "paragraph",
                      content: [{ type: "text", text: `Next ${token}` }],
                    },
                  ],
                },
              ],
            },
            {
              type: "file",
              attrs: {
                assetId,
                filename: file.name,
                mediaType: file.type,
                size: file.size,
              },
            },
          ],
        },
      },
      files: [{ assetId, file }],
    },
  });
  await client.items.trash({ id });
  const { items: trashed } = await client.items.trashed({});
  expect(trashed.find((entry) => entry.id === id)?.preview?.opening).toEqual([
    { type: "step", text: `Done ${token}`, done: true },
    { type: "step", text: `Next ${token}`, done: false },
  ]);
  await page.goto(`/trash/${id}`);
  const details = page.getByRole("complementary", {
    name: "Trashed Item details",
  });
  await expect(details).toContainText("1 file");
  await expect(details).not.toContainText(file.name);
  await expect(async () => {
    await details.getByRole("tab", { name: "History" }).click();
    await expect(details.getByRole("region", { name: "Files" })).toContainText(
      file.name,
      { timeout: 1000 }
    );
  }).toPass();
});
