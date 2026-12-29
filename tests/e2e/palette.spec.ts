import { readFile } from "node:fs/promises";

import { AxeBuilder } from "@axe-core/playwright";
import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import sharp from "sharp";

import type { CaptureInput } from "@/features/items/schemas";

import { test } from "./fixtures/browser";
import { startArchive } from "./fixtures/item-page";
import { ownerClient } from "./fixtures/owner-client";

const openPalette = async (page: Page) => {
  await expect(
    page
      .getByRole("navigation", { name: "Library navigation" })
      .getByRole("button", { name: "New Item", exact: true })
  ).toBeEnabled({ timeout: 15_000 });
  await page.keyboard.press("ControlOrMeta+k");
  const dialog = page.getByRole("dialog", { name: "Command Palette" });
  const input = dialog.getByRole("combobox", {
    name: "Search Items and Collections",
  });
  await expect(input).toBeFocused();
  return { dialog, input };
};

test("owner opens the Palette, searches stored Content and opens Item and Collection results with the keyboard", async ({
  page,
  context,
  baseURL,
}) => {
  test.skip(
    process.env.PRIVATE_ACCESS_TEST_DATABASE !== "1",
    "Requires the isolated owner fixture"
  );
  const client = await ownerClient(context, baseURL);
  const suffix = crypto.randomUUID();
  const collection = await client.collections.create({
    name: `Palette Collection ${suffix}`,
    parentId: null,
  });
  const record = await client.items.capture({
    title: "Palette result",
    content: { kind: "text", text: `stored-content-${suffix}` },
    collectionIds: [collection.id],
  });
  await page.goto("/");
  const trigger = page.getByRole("link", { name: "All Items", exact: true });
  await trigger.focus();
  const { dialog, input } = await openPalette(page);
  await input.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await openPalette(page);
  await input.fill(`stored-content-${suffix}`);
  const item = dialog.getByRole("option", { name: /Palette result/u });
  await expect(item).toHaveAttribute("aria-selected", "true");
  await expect(
    dialog.getByRole("button", { name: /^Copy(?: text| code)?$/u })
  ).toBeEnabled();
  const accessibility = await new AxeBuilder({ page }).analyze();
  expect(accessibility.violations).toEqual([]);
  await input.press("Enter");
  await expect(page).toHaveURL(`/items/${record.id}`);
  await expect(
    page.getByRole("heading", { name: record.title, exact: true })
  ).toBeFocused();
  await openPalette(page);
  await input.fill(collection.name);
  const collectionOption = dialog.getByRole("option", {
    name: new RegExp(`^${collection.name}`, "u"),
  });
  await expect(collectionOption).toBeVisible();
  // The query names the Collection, so it comes before the Item that the
  // shared search returns via its Membership.
  await expect(collectionOption).toHaveAttribute("aria-selected", "true");
  await input.press("ArrowDown");
  await expect(item).toHaveAttribute("aria-selected", "true");
  await input.press("ArrowUp");
  await expect(collectionOption).toHaveAttribute("aria-selected", "true");
  await input.press("Enter");
  await expect(page).toHaveURL(`/collections/${collection.id}`);
  await expect(dialog).toHaveCount(0);
});

test("Palette copies exact Reference text or code in two keyboard actions and identifies mixed blocks", async ({
  page,
  context,
  baseURL,
}) => {
  test.skip(
    process.env.PRIVATE_ACCESS_TEST_DATABASE !== "1",
    "Requires the isolated owner fixture"
  );
  const client = await ownerClient(context, baseURL);
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const suffix = crypto.randomUUID();
  const text = "  A reusable prompt.\nLeave  two spaces.  \n";
  const code = "  const x = 1;\n\n";
  const literal = "  Keep \\{{example}} and {{123}} as written.  ";
  const parameterized = "Write for {{audience:developers}} {{product}}";
  const cases = [
    { title: `Plain ${suffix}`, content: { kind: "text", text } },
    {
      title: `Literal ${suffix}`,
      content: { kind: "text", text: literal },
    },
    {
      title: `Code ${suffix}`,
      content: { kind: "code", text: code, language: "typescript" },
    },
    {
      title: `Mixed ${suffix}`,
      content: [
        { kind: "text", text },
        { kind: "code", text: code },
      ],
    },
    {
      title: `Text with file ${suffix}`,
      content: [
        { kind: "text", text },
        { kind: "file", file: new File(["original"], "content.txt") },
      ],
    },
    {
      title: `Rich ${suffix}`,
      content: {
        document: {
          version: 1,
          doc: {
            type: "doc",
            content: [
              {
                type: "paragraph",
                content: [
                  { type: "text", text: "Bold", marks: [{ type: "bold" }] },
                  { type: "hardBreak" },
                  { type: "text", text: "  plain" },
                ],
              },
            ],
          },
        },
        files: [],
      },
    },
    {
      title: `Parameterized ${suffix}`,
      content: { kind: "text", text: parameterized },
    },
  ] satisfies { title: string; content: CaptureInput["content"] }[];
  await Promise.all(
    cases.map(
      async ({ title, content }) =>
        await client.items.capture({
          title,
          content,
          itemType: "Reference",
          collectionIds: [],
        })
    )
  );
  await page.goto("/");
  const select = async (title: string) => {
    const { dialog, input } = await openPalette(page);
    await input.fill(title);
    await expect(
      dialog.getByRole("option", { name: new RegExp(`^${title}`, "u") })
    ).toHaveAttribute("aria-selected", "true");
    return {
      dialog,
      copy: dialog.getByRole("button", { name: /^Copy(?: text| code)?$/u }),
    };
  };
  const verifyCopy = async (title: string, expected: string) => {
    const { dialog, copy } = await select(title);
    await expect(copy).toBeEnabled();
    const preview = dialog.getByText(expected, { exact: true });
    await expect(preview).toBeVisible();
    const previewText = await preview.textContent();
    expect(previewText?.trim()).toBe(expected.trim());
    await page.keyboard.press("Tab");
    await expect(copy).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(dialog).toHaveCount(0);
    await expect
      .poll(
        async () =>
          await page.evaluate(async () => await navigator.clipboard.readText())
      )
      .toBe(expected);
    await expect(page).toHaveURL("/");
  };
  await verifyCopy(`Plain ${suffix}`, text);
  await verifyCopy(`Literal ${suffix}`, literal);
  await verifyCopy(`Code ${suffix}`, code);
  await verifyCopy(`Text with file ${suffix}`, text);
  await verifyCopy(`Rich ${suffix}`, "Bold\n  plain");
  await verifyCopy(`Parameterized ${suffix}`, parameterized);
  const mixed = await select(`Mixed ${suffix}`);
  const copyText = mixed.dialog.getByRole("button", {
    name: "Copy text",
    exact: true,
  });
  const copyCode = mixed.dialog.getByRole("button", {
    name: "Copy code",
    exact: true,
  });
  await expect(copyText).toBeEnabled();
  await expect(copyCode).toBeEnabled();
  await expect(
    mixed.dialog.getByRole("button", { name: "Copy", exact: true })
  ).toHaveCount(0);
  await page.keyboard.press("Tab");
  await expect(copyText).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(copyCode).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(mixed.dialog).toHaveCount(0);
  await expect
    .poll(
      async () =>
        await page.evaluate(async () => await navigator.clipboard.readText())
    )
    .toBe(code);
  const { dialog, input } = await openPalette(page);
  await input.fill(`Plain ${suffix}`);
  const copy = dialog.getByRole("button", { name: /^Copy(?: text| code)?$/u });
  await expect(copy).toBeEnabled();
  await page.evaluate(() => {
    Object.defineProperty(navigator.clipboard, "writeText", {
      configurable: true,
      value: async () =>
        await Promise.reject(
          new DOMException("Clipboard denied", "NotAllowedError")
        ),
    });
  });
  await page.keyboard.press("Tab");
  await expect(copy).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(dialog.getByRole("alert")).toContainText("Copy failed");
  await expect(dialog).toBeVisible();
  await expect(copy).toBeFocused();
  const original = dialog.getByRole("textbox", { name: "Original text" });
  await expect(original).toHaveValue(text);
  await page.keyboard.press("Tab");
  await expect(
    dialog.getByRole("button", { name: "Open Item", exact: true })
  ).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(original).toBeFocused();
  await page.keyboard.press("ControlOrMeta+a");
  expect(
    await original.evaluate((element: HTMLTextAreaElement) =>
      element.value.slice(element.selectionStart, element.selectionEnd)
    )
  ).toBe(text);
  expect(
    await page.evaluate(async () => await navigator.clipboard.readText())
  ).toBe(code);
});

test("owner fills a template from Palette search and copies it with the keyboard", async ({
  page,
  context,
  baseURL,
}) => {
  test.skip(
    process.env.PRIVATE_ACCESS_TEST_DATABASE !== "1",
    "Requires the isolated owner fixture"
  );
  const client = await ownerClient(context, baseURL);
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const keyword = `Palette-template-${crypto.randomUUID()}`;
  await client.collections.create({
    name: `About ${keyword}`,
    parentId: null,
  });
  const { id } = await client.items.capture({
    title: "Palette product brief",
    itemType: "Reusable Part",
    collectionIds: [],
    content: {
      kind: "text",
      text: `Write the ${keyword} for {{product}} and {{audience:designers}}.`,
    },
  });
  const before = await client.items.detail({ id });
  const release = Promise.withResolvers<undefined>();
  await page.route("**/api/rpc/items/detail", async (route) => {
    await release.promise;
    await route.continue();
  });
  await page.goto("/");

  const { dialog, input } = await openPalette(page);
  const match = dialog.getByRole("option", { name: /Palette product brief/u });
  const loading = dialog.getByRole("button", {
    name: /^Copy(?: text| code)?$/u,
  });
  try {
    await page.keyboard.insertText(keyword);
    await expect(match).toBeVisible();
    await page.keyboard.press("Home");
    await expect(match).toHaveAttribute("aria-selected", "true");
    await expect(loading).toBeDisabled();
    await input.press("Tab");
    await expect(loading).toBeFocused();
  } finally {
    release.resolve(undefined);
  }
  const fill = dialog.getByRole("button", {
    name: "Fill template",
    exact: true,
  });
  await expect(fill).toBeVisible();
  await expect(loading).toHaveCount(0);
  await expect(fill).toBeFocused();
  await page.keyboard.press("Enter");

  const product = dialog.getByRole("textbox", { name: "product", exact: true });
  const back = dialog.getByRole("button", { name: "Back", exact: true });
  await expect(product).toBeFocused();
  await page.keyboard.insertText("Draft");
  await page.keyboard.press("Shift+Tab");
  await expect(back).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(input).toBeFocused();
  await expect(input).toHaveValue(keyword);
  await expect(match).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("Tab");
  await expect(fill).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(product).toBeFocused();
  await expect(product).toHaveValue("");
  await expect(page).toHaveURL("/");

  const copy = dialog.getByRole("button", { name: "Copy filled text" });
  await expect(copy).toBeDisabled();
  await page.keyboard.insertText("Studio");
  const audience = dialog.getByRole("textbox", {
    name: "audience",
    exact: true,
  });
  await expect(audience).toHaveAttribute("placeholder", "designers");
  const expected = `Write the ${keyword} for Studio and designers.`;
  await expect(
    dialog.getByRole("textbox", { name: "Filled text" })
  ).toHaveValue(expected);
  await page.keyboard.press("Enter");
  await expect(dialog).toHaveCount(0);
  await expect
    .poll(
      async () =>
        await page.evaluate(async () => await navigator.clipboard.readText())
    )
    .toBe(expected);
  await expect(page).toHaveURL("/");
  const after = await client.items.detail({ id });
  expect(after.content).toEqual(before.content);
  expect(after.revision).toBe(before.revision);
});

test("Palette keeps a filled mixed Content block selectable when clipboard access is denied", async ({
  page,
  context,
  baseURL,
}) => {
  test.skip(
    process.env.PRIVATE_ACCESS_TEST_DATABASE !== "1",
    "Requires the isolated owner fixture"
  );
  const client = await ownerClient(context, baseURL);
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const title = `Mixed Palette template ${crypto.randomUUID()}`;
  await client.items.capture({
    title,
    itemType: "Reusable Part",
    collectionIds: [],
    content: [
      { kind: "text", text: "Start with {{mode:brief}}." },
      { kind: "code", text: "const value = 1;" },
      { kind: "text", text: "Finish in {{mode:review}} mode." },
    ],
  });
  await page.goto("/");
  const { dialog } = await openPalette(page);
  await page.keyboard.insertText(title);
  const quickCopy = dialog.getByRole("button", { name: /^Copy/u });
  const first = dialog.getByRole("button", { name: "Fill template · Text 1" });
  const more = dialog.getByRole("button", { name: "More actions" });
  // Filling comes first; the actions that do not fit are in the menu.
  await expect(first).toBeVisible();
  await expect(quickCopy).toHaveCount(0);
  await page.keyboard.press("Tab");
  await expect(first).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(more).toBeFocused();
  await page.keyboard.press("Enter");
  const menu = page.getByRole("menu");
  await expect(menu.getByRole("menuitem")).toHaveText([
    "Fill template · Text 2",
    /^Copy code/u,
  ]);
  await expect(menu.getByRole("menuitem").first()).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(dialog.getByRole("textbox", { name: "mode" })).toBeFocused();
  const output = dialog.getByRole("textbox", { name: "Filled text" });
  const expected = "Finish in review mode.";
  await expect(output).toHaveValue(expected);
  await page.evaluate(() => {
    Object.defineProperty(navigator.clipboard, "writeText", {
      configurable: true,
      value: async () =>
        await Promise.reject(
          new DOMException("Clipboard denied", "NotAllowedError")
        ),
    });
  });
  await page.keyboard.press("Tab");
  await expect(output).toBeFocused();
  await page.keyboard.press("Tab");
  const copy = dialog.getByRole("button", { name: "Copy filled text" });
  await expect(copy).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(dialog.getByRole("alert")).toContainText("Copy failed");
  await expect(copy).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(output).toBeFocused();
  await page.keyboard.press("ControlOrMeta+a");
  expect(
    await output.evaluate((element: HTMLTextAreaElement) =>
      element.value.slice(element.selectionStart, element.selectionEnd)
    )
  ).toBe(expected);
  await page.evaluate(() => {
    Reflect.deleteProperty(navigator.clipboard, "writeText");
  });
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(dialog).toHaveCount(0);
  await expect
    .poll(
      async () =>
        await page.evaluate(async () => await navigator.clipboard.readText())
    )
    .toBe(expected);
  await expect(page).toHaveURL("/");
});

test("Palette result positions and New Item stay stable while hovering Items and loading Content actions", async ({
  page,
  context,
  baseURL,
}) => {
  test.skip(
    process.env.PRIVATE_ACCESS_TEST_DATABASE !== "1",
    "Requires the isolated owner fixture"
  );
  const client = await ownerClient(context, baseURL);
  const suffix = crypto.randomUUID();
  const collection = await client.collections.create({
    name: `Palette hover ${suffix}`,
    parentId: null,
  });
  const record = await client.items.capture({
    title: `Text ${suffix}`,
    content: { kind: "text", text: "Original text" },
    collectionIds: [collection.id],
  });
  await client.items.capture({
    title: `Files ${suffix}`,
    content: Array.from({ length: 5 }, (_, index) => ({
      kind: "file",
      file: new File(["original"], `hover-${index}.txt`),
    })),
    collectionIds: [collection.id],
  });
  const release = Promise.withResolvers<undefined>();
  await page.route("**/api/rpc/items/detail", async (route) => {
    await release.promise;
    await route.continue();
  });
  await page.setViewportSize({ width: 640, height: 520 });
  await page.goto("/");
  const { dialog, input } = await openPalette(page);
  await input.fill(suffix);
  const collectionOption = dialog.getByRole("option", {
    name: new RegExp(`^${collection.name}`, "u"),
  });
  const item = dialog.getByRole("option", {
    name: new RegExp(`^Text ${suffix}`, "u"),
  });
  const create = dialog.getByRole("button", { name: "New Item", exact: true });
  await collectionOption.hover();
  await expect(collectionOption).toHaveAttribute("aria-selected", "true");
  await expect(item).toBeVisible();
  const initial = await Promise.all([
    input.boundingBox(),
    item.boundingBox(),
    create.boundingBox(),
  ]);
  const expectStablePositions = async () => {
    const positions = await Promise.all([
      input.boundingBox(),
      item.boundingBox(),
      create.boundingBox(),
    ]);
    expect(positions).toEqual(initial);
    await expect(item).toHaveAttribute("aria-selected", "true");
  };
  try {
    await item.hover();
    await expect(dialog.getByRole("status")).toHaveText(
      "Loading Content actions…"
    );
    await expect(
      dialog.getByRole("button", { name: "Open Item", exact: true })
    ).toBeEnabled();
    await expectStablePositions();
  } finally {
    release.resolve(undefined);
  }
  await expect(
    dialog.getByRole("button", { name: /^Copy(?: text| code)?$/u })
  ).toBeEnabled();
  await expect(
    dialog.getByText("Original text", { exact: true })
  ).toBeVisible();
  await expectStablePositions();
  const files = dialog.getByRole("option", {
    name: new RegExp(`^Files ${suffix}`, "u"),
  });
  await files.hover();
  const lastDownload = dialog.getByRole("button", {
    name: "Download file: hover-4.txt",
  });
  await expect(lastDownload).toBeEnabled();
  await expect(files).toHaveAttribute("aria-selected", "true");
  expect(await input.boundingBox()).toEqual(initial[0]);
  expect(await item.boundingBox()).toEqual(initial[1]);
  expect(await create.boundingBox()).toEqual(initial[2]);
  // Long action lists scroll independently, without moving the search results.
  await lastDownload.scrollIntoViewIfNeeded();
  expect(await input.boundingBox()).toEqual(initial[0]);
  expect(await item.boundingBox()).toEqual(initial[1]);
  expect(await create.boundingBox()).toEqual(initial[2]);
  await collectionOption.hover();
  await expect(collectionOption).toHaveAttribute("aria-selected", "true");
  expect(await input.boundingBox()).toEqual(initial[0]);
  expect(await create.boundingBox()).toEqual(initial[2]);
  await item.hover();
  await dialog.getByRole("button", { name: "Open Item", exact: true }).click();
  await expect(page).toHaveURL(`/items/${record.id}`);
  await expect(
    page.getByRole("heading", { name: record.title, exact: true })
  ).toBeVisible();
});

test("Palette opens the selected Item even while its Content actions are loading", async ({
  page,
  context,
  baseURL,
}) => {
  test.skip(
    process.env.PRIVATE_ACCESS_TEST_DATABASE !== "1",
    "Requires the isolated owner fixture"
  );
  const client = await ownerClient(context, baseURL);
  const record = await client.items.capture({
    title: `Open before actions ${crypto.randomUUID()}`,
    content: { kind: "text", text: "Content from persisted Item" },
    collectionIds: [],
  });
  const release = Promise.withResolvers<undefined>();
  await page.route("**/api/rpc/items/detail", async (route) => {
    await release.promise;
    await route.continue();
  });
  await page.goto("/");
  const { dialog, input } = await openPalette(page);
  await input.fill(record.title);
  try {
    await expect(dialog.getByRole("status")).toHaveText(
      "Loading Content actions…"
    );
    await dialog
      .getByRole("button", { name: "Open Item", exact: true })
      .click();
    await expect(dialog).toHaveCount(0);
  } finally {
    release.resolve(undefined);
  }
  await expect(page).toHaveURL(`/items/${record.id}`);
  await expect(
    page.getByRole("heading", { name: record.title, exact: true })
  ).toBeVisible();
  await expect(
    page.getByText("Content from persisted Item", { exact: true })
  ).toBeVisible();
});

test("Tab then Enter during loading stays on Copy and copies once the Content arrives", async ({
  page,
  context,
  baseURL,
}) => {
  test.skip(
    process.env.PRIVATE_ACCESS_TEST_DATABASE !== "1",
    "Requires the isolated owner fixture"
  );
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const client = await ownerClient(context, baseURL);
  const record = await client.items.capture({
    title: `Copy before actions ${crypto.randomUUID()}`,
    content: { kind: "text", text: "Copied after loading" },
    collectionIds: [],
  });
  const release = Promise.withResolvers<undefined>();
  await page.route("**/api/rpc/items/detail", async (route) => {
    await release.promise;
    await route.continue();
  });
  await page.goto("/");
  const { dialog, input } = await openPalette(page);
  await input.fill(record.title);
  const copy = dialog.getByRole("button", { name: /^Copy(?: text| code)?$/u });
  try {
    await expect(copy).toBeDisabled();
    await input.press("Tab");
    await expect(copy).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("dialog", { name: "New Item" })).toHaveCount(0);
  } finally {
    release.resolve(undefined);
  }
  await expect(copy).toBeEnabled();
  await expect(copy).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(dialog).toHaveCount(0);
  expect(
    await page.evaluate(async () => await navigator.clipboard.readText())
  ).toBe("Copied after loading");
});

test("Palette opens images, downloads original files and launches New Item in the current Collection or Inbox", async ({
  page,
  context,
  baseURL,
}) => {
  test.skip(
    process.env.PRIVATE_ACCESS_TEST_DATABASE !== "1",
    "Requires the isolated owner fixture"
  );
  const client = await ownerClient(context, baseURL);
  const suffix = crypto.randomUUID();
  const collection = await client.collections.create({
    name: `Palette capture ${suffix}`,
    parentId: null,
  });
  const image = await sharp({
    create: { width: 16, height: 16, channels: 3, background: "#ff3377" },
  })
    .png()
    .toBuffer();
  const bytes = Uint8Array.of(0, 255, 65, 13, 10);
  const record = await client.items.capture({
    title: `Palette media ${suffix}`,
    content: [
      {
        kind: "image",
        file: new File([image], "palette.png", { type: "image/png" }),
      },
      { kind: "file", file: new File([bytes], "palette.bin") },
    ],
    collectionIds: [collection.id],
  });
  await page.goto(`/collections/${collection.id}`);
  const { dialog, input } = await openPalette(page);
  await input.fill(record.title);
  const openImage = dialog.getByRole("button", {
    name: "Open image: palette.png",
    exact: true,
  });
  await expect(openImage).toBeEnabled();
  await input.press("Tab");
  await expect(openImage).toBeFocused();
  await page.keyboard.press("Enter");
  const viewer = page.getByRole("dialog", { name: "Inspect palette.png" });
  await expect(viewer).toBeVisible();
  await expect(
    viewer.getByRole("img", { name: "palette.png" })
  ).toHaveJSProperty("naturalWidth", 16);
  await page.keyboard.press("Escape");
  await expect(viewer).toHaveCount(0);
  await openPalette(page);
  await input.fill(record.title);
  const downloadButton = dialog.getByRole("button", {
    name: "Download file: palette.bin",
    exact: true,
  });
  await expect(downloadButton).toBeEnabled();
  const file = record.content.doc.content.find((node) => node.type === "file");
  if (file?.type !== "file") {
    throw new Error("Missing persisted file");
  }
  const release = Promise.withResolvers<undefined>();
  let requests = 0;
  await page.route(`**/api/assets/${file.attrs.assetId}`, async (route) => {
    requests += 1;
    await release.promise;
    await route.continue();
  });
  const downloadPromise = page.waitForEvent("download");
  await page.keyboard.press("Tab");
  await expect(openImage).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(
    dialog.getByRole("button", {
      name: "Download image: palette.png",
      exact: true,
    })
  ).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(downloadButton).toBeFocused();
  try {
    await page.keyboard.press("Enter");
    await expect(downloadButton).toBeDisabled();
    await expect(downloadButton).toBeFocused();
    await page.keyboard.press("Enter");
  } finally {
    release.resolve(undefined);
  }
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("palette.bin");
  expect([...(await readFile(await download.path()))]).toEqual([...bytes]);
  await expect(downloadButton).toBeEnabled();
  await expect(downloadButton).toBeFocused();
  expect(requests).toBe(1);
  await input.press("Escape");
  await expect(dialog).toHaveCount(0);
  const checkNewItem = async (destination: string) => {
    await openPalette(page);
    const create = dialog.getByRole("button", {
      name: "New Item",
      exact: true,
    });
    await expect(create).toHaveAccessibleDescription(`Saves to ${destination}`);
    await input.press("Tab");
    await expect(create).toBeFocused();
    await page.keyboard.press("Enter");
    const capture = page.getByRole("dialog", { name: "New Item" });
    await expect(capture).toBeVisible();
    // The footer names where the draft lands: the Collection, or Inbox.
    await expect(capture.getByText(/^Saves to /u)).toHaveText(
      `Saves to ${destination}`
    );
    await page.keyboard.press("Escape");
    await expect(capture).toHaveCount(0);
  };
  await checkNewItem(collection.name);
  await page.goto("/");
  await checkNewItem("Inbox");
});

test("Palette reaches later same-named Collection matches through View all results and restores focus when reopening the current Collection", async ({
  page,
  context,
  baseURL,
}) => {
  test.skip(
    process.env.PRIVATE_ACCESS_TEST_DATABASE !== "1",
    "Requires the isolated owner fixture"
  );
  const client = await ownerClient(context, baseURL);
  const suffix = crypto.randomUUID();
  const name = `Repeated ${suffix}`;
  await Promise.all(
    Array.from({ length: 25 }, async (_, i) => {
      const parent = await client.collections.create({
        name: `Parent ${i} ${suffix}`,
        parentId: null,
      });
      await client.collections.create({ name, parentId: parent.id });
    })
  );
  const first = await client.search.query({ query: name });
  const second = await client.search.query({ query: name, page: 1 });
  expect(first.collections).toHaveLength(24);
  expect(second.collections).toHaveLength(1);
  const [target] = first.collections;
  const [later] = second.collections;
  if (target === undefined || later === undefined) {
    throw new Error("Missing Collection match");
  }
  await page.goto(`/collections/${target.collectionId}`);
  const trigger = page.getByRole("link", { name: "All Items", exact: true });
  await trigger.focus();
  const { dialog, input } = await openPalette(page);
  await input.fill(name);
  const result = dialog.getByRole("option", {
    name: new RegExp(target.path, "u"),
  });
  await expect(result).toHaveAttribute("aria-selected", "true");
  await input.press("Enter");
  await expect(dialog).toHaveCount(0);
  await expect(page).toHaveURL(`/collections/${target.collectionId}`);
  await expect(trigger).toBeFocused();

  await openPalette(page);
  await input.fill(name);
  await expect(result).toHaveAttribute("aria-selected", "true");
  await expect(dialog.getByRole("option", { name: /page$/u })).toHaveCount(0);
  await input.press("End");
  await expect(
    dialog.getByRole("option", { name: "View all results" })
  ).toHaveAttribute("aria-selected", "true");
  await input.press("Enter");
  await expect(
    page.getByRole("heading", { name: "Search", exact: true })
  ).toBeFocused();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByText("Page 2", { exact: true })).toBeVisible();
  await page
    .getByRole("list", { name: "Search results" })
    .getByRole("link", { name })
    .click();
  await expect(page).toHaveURL(`/collections/${later.collectionId}`);
});

test("Search controls open a fresh Palette with their own scope", async ({
  page,
  context,
  baseURL,
}) => {
  test.skip(
    process.env.PRIVATE_ACCESS_TEST_DATABASE !== "1",
    "Requires the isolated owner fixture"
  );
  const client = await ownerClient(context, baseURL);
  const suffix = crypto.randomUUID();
  const space = await client.collections.create({
    name: `Quick scope ${suffix}`,
    parentId: null,
  });
  const child = await client.collections.create({
    name: "Nested",
    parentId: space.id,
  });
  const capture = async (title: string, collectionIds: string[]) =>
    await client.items.capture({
      title: `${title} ${suffix}`,
      content: { kind: "text", text: suffix },
      collectionIds,
    });
  await capture("Nested Item", [child.id]);
  await capture("Unfiled Item", []);
  const collectionUrl = `/collections/${space.id}`;
  await page.goto(collectionUrl);
  const rail = page
    .getByRole("navigation", { name: "Library navigation" })
    .getByRole("button", { name: "Search", exact: true });
  const scoped = page.getByRole("button", {
    name: `Search in ${space.name}`,
    exact: true,
  });
  const dialog = page.getByRole("dialog", { name: "Command Palette" });
  const input = dialog.getByRole("combobox", {
    name: "Search Items and Collections",
  });
  const scope = dialog.getByRole("button", { name: /^Search in:/u });
  const nested = dialog.getByRole("option", { name: /^Nested Item/u });
  const unfiled = dialog.getByRole("option", { name: /^Unfiled Item/u });

  await rail.click();
  await expect(input).toBeFocused();
  await expect(scope).toContainText("Library");
  await expect(page).toHaveURL(collectionUrl);
  await input.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(rail).toBeFocused();

  await scoped.click();
  await expect(input).toBeFocused();
  await expect(input).toHaveValue("");
  await expect(scope).toContainText(space.name);
  await expect(nested).toHaveAttribute("aria-selected", "true");
  await expect(unfiled).toHaveCount(0);
  await expect(page).toHaveURL(collectionUrl);
  const viewAll = dialog.getByRole("option", { name: "View all results" });
  await expect(viewAll).toHaveCount(0);
  await input.fill(suffix);
  await expect(viewAll).toBeVisible();
  await expect(nested).toBeVisible();
  await expect(unfiled).toHaveCount(0);
  await scope.click();
  await page.getByRole("treeitem", { name: "Library", exact: true }).click();
  await expect(unfiled).toBeVisible();
  await expect(nested).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(scope).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(scoped).toBeFocused();

  await openPalette(page);
  await expect(scope).toContainText("Library");
  await expect(input).toHaveValue("");
  await input.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(scoped).toBeFocused();
});

test("View all results carries the Palette query, scope and filters to Search", async ({
  page,
  context,
  baseURL,
}) => {
  test.skip(
    process.env.PRIVATE_ACCESS_TEST_DATABASE !== "1",
    "Requires the isolated owner fixture"
  );
  const client = await ownerClient(context, baseURL);
  const query = crypto.randomUUID();
  const space = await client.collections.create({
    name: `View all ${query}`,
    parentId: null,
  });
  const capture = async (title: string, itemType: "Note" | "Reference") =>
    await client.items.capture({
      title,
      itemType,
      content: { kind: "text", text: query },
      collectionIds: [space.id],
    });
  await capture("Carried Note", "Note");
  await capture("Carried Reference", "Reference");
  await page.goto(`/collections/${space.id}`);
  const scoped = page.getByRole("button", { name: `Search in ${space.name}` });
  await expect(scoped).toBeEnabled({ timeout: 15_000 });
  await scoped.click();
  const dialog = page.getByRole("dialog", { name: "Command Palette" });
  const input = dialog.getByRole("combobox", {
    name: "Search Items and Collections",
  });
  await input.fill(query);
  await dialog.getByRole("button", { name: "Filters", exact: true }).click();
  await page
    .getByRole("dialog", { name: "Filters", exact: true })
    .getByRole("button", { name: "Item type", exact: true })
    .click();
  await page
    .getByRole("dialog", { name: "Item type", exact: true })
    .getByRole("checkbox", { name: "Reference", exact: true })
    .click();
  await expect(
    dialog.getByRole("option", { name: /^Carried Note/u })
  ).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  const viewAll = dialog.getByRole("option", { name: "View all results" });
  await viewAll.click();
  await expect(dialog).toHaveCount(0);
  const results = page.getByRole("region", { name: "Search", exact: true });
  const field = results.getByRole("combobox", { name: "Search Library" });
  await expect(results.getByRole("heading", { name: "Search" })).toBeFocused();
  await expect(field).toHaveValue(query);
  await expect(
    results.getByRole("button", { name: /^Search in:/u })
  ).toContainText(space.name);
  await expect(
    results.getByRole("link", { name: "Carried Reference", exact: true })
  ).toBeVisible();
  await expect(
    results.getByRole("link", { name: "Carried Note", exact: true })
  ).toHaveCount(0);

  // On Search itself, a new Palette search replaces the page's own.
  await openPalette(page);
  await input.fill("Carried");
  await viewAll.click();
  await expect(dialog).toHaveCount(0);
  await expect(field).toHaveValue("Carried");
  await expect(
    results.getByRole("button", { name: /^Search in:/u })
  ).toContainText("Library");
  await page.getByRole("link", { name: "Close Search page" }).click();
  await expect(page).toHaveURL(`/collections/${space.id}`);
});

test("Palette says which Item supersedes a result without widening the row", async ({
  page,
  context,
  baseURL,
}) => {
  test.skip(
    process.env.PRIVATE_ACCESS_TEST_DATABASE !== "1",
    "Requires the isolated owner fixture"
  );
  const client = await ownerClient(context, baseURL);
  const capture = async (title: string) =>
    await client.items.capture({
      title,
      content: { kind: "text", text: "Retry decision" },
      collectionIds: [],
    });
  const superseded = await capture(`Three retries ${crypto.randomUUID()}`);
  const successor = await capture(`Five ${"unbroken".repeat(30)}`);
  const other = await capture("Six retries");
  const supersede = async (sourceItemId: string) => {
    await client.items.addRelationship({
      sourceItemId,
      targetItemId: superseded.id,
      type: "supersedes",
    });
  };
  await supersede(successor.id);
  await page.goto("/");
  const { dialog, input } = await openPalette(page);
  await input.fill(superseded.title);
  const option = dialog.getByRole("option", { name: superseded.title });
  await expect(option).toHaveAccessibleName(
    new RegExp(`Superseded by ${successor.title}$`, "u")
  );

  await supersede(other.id);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await openPalette(page);
  await input.fill(superseded.title);
  await expect(option).toHaveAccessibleName(
    new RegExp(`Superseded by ${successor.title} and 1 more$`, "u")
  );
  // The long title is cut short, never the number of other successors.
  const more = option.getByText("and 1 more");
  await expect(more).toBeInViewport({ ratio: 1 });
  const row = await option.boundingBox();
  const count = await more.boundingBox();
  if (row === null || count === null) {
    throw new Error("Missing Palette result position");
  }
  expect(count.x + count.width).toBeLessThanOrEqual(row.x + row.width);
  const accessibility = await new AxeBuilder({ page }).analyze();
  expect(accessibility.violations).toEqual([]);

  // A recently added Item says it too, before anything is typed.
  const space = await client.collections.create({
    name: `Recent ${crypto.randomUUID()}`,
    parentId: null,
  });
  const recent = await client.items.capture({
    title: `Two retries ${crypto.randomUUID()}`,
    content: { kind: "text", text: "Retry decision" },
    collectionIds: [space.id],
  });
  await client.items.addRelationship({
    sourceItemId: other.id,
    targetItemId: recent.id,
    type: "supersedes",
  });
  await page.reload();
  await openPalette(page);
  await expect(
    dialog.getByRole("option", { name: recent.title })
  ).toHaveAccessibleName(new RegExp(`Superseded by ${other.title}$`, "u"));
});

test("Palette shows only the results list on a narrow screen", async ({
  page,
  context,
  baseURL,
}) => {
  test.skip(
    process.env.PRIVATE_ACCESS_TEST_DATABASE !== "1",
    "Requires the isolated owner fixture"
  );
  const client = await ownerClient(context, baseURL);
  const record = await client.items.capture({
    title: `Narrow ${crypto.randomUUID()}`,
    content: { kind: "text", text: "Hidden preview" },
    collectionIds: [],
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const { dialog, input } = await openPalette(page);
  await input.fill(record.title);
  const option = dialog.getByRole("option", {
    name: new RegExp(record.title, "u"),
  });
  await expect(option).toHaveAttribute("aria-selected", "true");
  await expect(
    dialog.getByRole("region", { name: "Content preview" })
  ).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: "Open Item" })).toHaveCount(
    0
  );
  const accessibility = await new AxeBuilder({ page }).analyze();
  expect(accessibility.violations).toEqual([]);

  await input.fill(crypto.randomUUID());
  await expect(dialog.getByText("No results", { exact: true })).toBeVisible();
  await input.fill("\u0344".repeat(300));
  await expect(dialog.getByRole("alert")).toContainText(
    "Search query is too long"
  );

  const searchRpc = "**/api/rpc/search/query";
  const held = Promise.withResolvers<undefined>();
  await page.route(searchRpc, async (route) => {
    await held.promise;
    await route.abort("failed");
  });
  await input.fill(record.title.slice(0, -1));
  await expect(dialog.getByRole("status")).toHaveText("Searching…");
  held.resolve(undefined);
  await expect(dialog.getByRole("alert")).toContainText("Unable to search");
  await page.unroute(searchRpc);
  await dialog.getByRole("button", { name: "Retry" }).click();
  await option.click();
  await expect(page).toHaveURL(`/items/${record.id}`);
  await expect(dialog).toHaveCount(0);
});

test("Palette keeps early text and offers Retry when it fails to load", async ({
  page,
  context,
  baseURL,
}) => {
  test.skip(
    process.env.PRIVATE_ACCESS_TEST_DATABASE !== "1",
    "Requires the isolated owner fixture"
  );
  await ownerClient(context, baseURL);
  const code = /\/palette-search(?!-controls)[^/]*\.(?:js|tsx)/u;
  const held = Promise.withResolvers<null>();
  await page.route(code, async (route) => {
    await held.promise;
    await route.abort("failed");
  });
  await page.goto("/");
  await expect(
    page
      .getByRole("navigation", { name: "Library navigation" })
      .getByRole("button", { name: "New Item", exact: true })
  ).toBeEnabled({ timeout: 15_000 });
  await page.keyboard.press("ControlOrMeta+k");
  const palette = page.getByRole("dialog", { name: "Command Palette" });
  await palette.getByLabel("Search Items and Collections").fill("early text");
  held.resolve(null);
  await expect(palette.getByRole("alert")).toHaveText(
    "Unable to load this view. Try again."
  );
  await page.unroute(code);
  await palette.getByRole("button", { name: "Retry" }).click();
  await expect(
    palette.getByRole("combobox", { name: "Search Items and Collections" })
  ).toHaveValue("early text");
});

test("Palette keeps normalized overlength query validation recoverable", async ({
  page,
  context,
  baseURL,
}) => {
  test.skip(
    process.env.PRIVATE_ACCESS_TEST_DATABASE !== "1",
    "Requires the isolated owner fixture"
  );
  await ownerClient(context, baseURL);
  await page.goto("/");
  const { dialog, input } = await openPalette(page);
  await input.fill("\u0344".repeat(300));
  await expect(dialog.getByRole("alert")).toContainText(
    "Search query is too long"
  );
  await expect(input).toBeFocused();
  await input.fill("");
  await expect(input).toHaveValue("");
  await expect(dialog.getByRole("alert")).toHaveCount(0);
  await expect(
    dialog.getByRole("button", { name: "New Item", exact: true })
  ).toBeVisible();
  await input.press("Escape");
  await expect(dialog).toHaveCount(0);
});

test("Palette handles held Mod+K and leaves another dialog's shortcut alone", async ({
  page,
  context,
  baseURL,
}) => {
  test.skip(
    process.env.PRIVATE_ACCESS_TEST_DATABASE !== "1",
    "Requires the isolated owner fixture"
  );
  await ownerClient(context, baseURL);
  await page.goto("/");
  await expect(
    page
      .getByRole("navigation", { name: "Library navigation" })
      .getByRole("button", { name: "New Item", exact: true })
  ).toBeEnabled({ timeout: 15_000 });
  const modifier = process.platform === "darwin" ? "Meta" : "Control";
  await page.keyboard.down(modifier);
  await page.keyboard.down("k");
  const dialog = page.getByRole("dialog", { name: "Command Palette" });
  const input = dialog.getByRole("combobox", {
    name: "Search Items and Collections",
  });
  await expect(input).toBeFocused();
  await page.keyboard.down("k");
  await expect(input).toBeFocused();
  await page.keyboard.up("k");
  await page.keyboard.up(modifier);
  await page.keyboard.press("ControlOrMeta+k");
  await expect(dialog).toHaveCount(0);
  await page
    .getByRole("navigation", { name: "Library navigation" })
    .getByRole("button", { name: "New Item", exact: true })
    .click();
  const capture = page.getByRole("dialog", { name: "New Item" });
  await expect(capture).toBeVisible();
  const title = capture.getByRole("textbox", { name: "Title", exact: true });
  await expect(title).toBeEnabled({ timeout: 15_000 });
  await title.focus();
  await expect(title).toBeFocused();
  await title.evaluate((element) => {
    element.addEventListener("keydown", (event) => {
      if (event instanceof KeyboardEvent && event.key === "k") {
        setTimeout(() => {
          element.dataset.keyDefaultPrevented = String(event.defaultPrevented);
        }, 0);
      }
    });
  });
  await page.keyboard.press("ControlOrMeta+k");
  await expect(title).toHaveAttribute("data-key-default-prevented", "false");
  await expect(capture).toBeVisible();
  await expect(dialog).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(capture).toHaveCount(0);
  await openPalette(page);
});

test("Palette hides invalidated cached results during a paused refresh", async ({
  page,
  context,
  baseURL,
}) => {
  test.skip(
    process.env.PRIVATE_ACCESS_TEST_DATABASE !== "1",
    "Requires the isolated owner fixture"
  );
  const client = await ownerClient(context, baseURL);
  const record = await client.items.capture({
    title: `Pause refresh ${crypto.randomUUID()}`,
    content: { kind: "text", text: "Archived text" },
    collectionIds: [],
  });
  await page.clock.install();
  await page.goto(`/items/${record.id}`);
  const { dialog, input } = await openPalette(page);
  await input.fill(record.title);
  const result = dialog.getByRole("option", {
    name: new RegExp(`^${record.title}`, "u"),
  });
  await expect(result).toHaveAttribute("aria-selected", "true");
  await expect(
    dialog.getByRole("button", { name: /^Copy(?: text| code)?$/u })
  ).toBeEnabled();
  await input.press("Escape");
  await expect(dialog).toHaveCount(0);
  const confirmation = await startArchive(page);
  await confirmation
    .getByRole("button", { name: "Archive", exact: true })
    .click();
  await expect(confirmation).toHaveCount(0);
  await context.setOffline(true);
  try {
    await openPalette(page);
    await input.fill(record.title);
    await expect(dialog.getByText("Searching…", { exact: true })).toBeVisible();
    // While offline and after the debounce has elapsed, the stale cached
    // result must never become a selectable row or copy target.
    await page.clock.runFor(250);
    await expect(result).toHaveCount(0);
    await expect(dialog.getByText("Searching…", { exact: true })).toBeVisible();
  } finally {
    await context.setOffline(false);
  }
  await expect(dialog.getByText("No results", { exact: true })).toBeVisible();
});

test("Palette applies Collection scope, Item type and History to shared search", async ({
  page,
  context,
  baseURL,
}) => {
  test.skip(
    process.env.PRIVATE_ACCESS_TEST_DATABASE !== "1",
    "Requires the isolated owner fixture"
  );
  const client = await ownerClient(context, baseURL);
  const query = crypto.randomUUID();
  const space = await client.collections.create({
    name: `Palette scope ${query}`,
    parentId: null,
  });
  const capture = async (
    title: string,
    itemType: "Note" | "Reference",
    collectionIds: string[]
  ) =>
    await client.items.capture({
      title,
      itemType,
      content: { kind: "text", text: query },
      collectionIds,
    });
  await capture("In-scope Note", "Note", [space.id]);
  await capture("Outside Note", "Note", []);
  const archived = await capture("In-scope archived Reference", "Reference", [
    space.id,
  ]);
  await client.items.archive({ id: archived.id });

  await page.goto("/");
  const { dialog, input } = await openPalette(page);
  await input.fill(query);
  const inside = dialog.getByRole("option", { name: /^In-scope Note/u });
  const outside = dialog.getByRole("option", { name: /^Outside Note/u });
  const historyResult = dialog.getByRole("option", {
    name: /^In-scope archived Reference/u,
  });
  await expect(outside).toBeVisible();
  await dialog.getByRole("button", { name: /^Search in:/u }).click();
  const scope = page.getByRole("treeitem", { name: space.name, exact: true });
  await scope.focus();
  await page.keyboard.press("Enter");
  await expect(inside).toBeVisible();
  await expect(outside).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeVisible();

  const history = page.getByRole("dialog", {
    name: "Include in search",
    includeHidden: true,
  });
  await dialog.getByRole("button", { name: /^History:/u }).click();
  await history.getByRole("checkbox", { name: "Archived Items" }).click();
  await expect(historyResult).toBeVisible();
  await page.keyboard.press("Escape");

  await dialog.getByRole("button", { name: "Filters", exact: true }).click();
  const filters = page.getByRole("dialog", { name: "Filters", exact: true });
  await filters.getByRole("button", { name: "Item type", exact: true }).click();
  const itemType = page.getByRole("dialog", { name: "Item type", exact: true });
  await expect(history).toHaveCount(0);
  await itemType
    .getByRole("checkbox", { name: "Reference", exact: true })
    .click();
  await expect(inside).toHaveCount(0);
  await expect(historyResult).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(itemType).toBeHidden();
  await expect(filters).toBeVisible();
  await expect(
    filters.getByRole("button", { name: "Item type · 1" })
  ).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(filters).toBeHidden();
  await expect(
    dialog.getByRole("button", { name: "Filters · 1" })
  ).toBeFocused();
  await expect(
    dialog.getByRole("button", { name: "Open Item", exact: true })
  ).toBeEnabled();
  await expect(dialog.getByRole("button", { name: /^Copy/u })).toHaveCount(0);
});

test("text typed while the Palette is still loading is kept", async ({
  page,
  context,
  baseURL,
}) => {
  test.skip(
    process.env.PRIVATE_ACCESS_TEST_DATABASE !== "1",
    "Requires the isolated owner fixture"
  );
  const client = await ownerClient(context, baseURL);
  const suffix = crypto.randomUUID();
  await client.items.capture({
    title: `Early typing ${suffix}`,
    content: { kind: "text", text: "Typed early" },
    collectionIds: [],
  });
  const loaded = Promise.withResolvers<undefined>();
  await page.route(/\/palette-search[^/]*\.js$/u, async (route) => {
    await loaded.promise;
    await route.continue();
  });
  await page.goto("/");
  await expect(
    page
      .getByRole("navigation", { name: "Library navigation" })
      .getByRole("button", { name: "New Item", exact: true })
  ).toBeEnabled({ timeout: 15_000 });
  await page.keyboard.press("ControlOrMeta+k");
  const dialog = page.getByRole("dialog", { name: "Command Palette" });
  await expect(
    dialog.getByRole("textbox", { name: "Search Items and Collections" })
  ).toBeFocused();
  await page.keyboard.type(`Early typing ${suffix}`);
  loaded.resolve(undefined);
  await expect(
    dialog.getByRole("option", {
      name: new RegExp(`Early typing ${suffix}`, "u"),
    })
  ).toBeVisible();
  const input = dialog.getByRole("combobox", {
    name: "Search Items and Collections",
  });
  await expect(input).toHaveValue(`Early typing ${suffix}`);
  await expect(input).toBeFocused();
});

test("Palette and Search offer the owner's own word for a typo", async ({
  page,
  context,
  baseURL,
}) => {
  test.skip(
    process.env.PRIVATE_ACCESS_TEST_DATABASE !== "1",
    "Requires the isolated owner fixture"
  );
  const client = await ownerClient(context, baseURL);
  const title = "Kaleidoscope gradients";
  await client.items.capture({
    title,
    content: { kind: "text", text: "Colour" },
    collectionIds: [],
  });
  await page.goto("/");
  const { dialog, input } = await openPalette(page);
  await input.fill("kaleidoscpoe");
  const suggestion = dialog.getByRole("option", {
    name: /Did you mean kaleidoscope/u,
  });
  await expect(suggestion).toHaveAttribute("aria-selected", "true");
  await input.press("Enter");
  await expect(input).toHaveValue("kaleidoscope");
  await expect(
    dialog.getByRole("option", { name: new RegExp(title, "u") }).first()
  ).toBeVisible();

  // Enter pressed before the results are in does the same once they arrive.
  const searchRpc = "**/api/rpc/search/query";
  const held = Promise.withResolvers<undefined>();
  await page.route(searchRpc, async (route) => {
    await held.promise;
    await route.continue();
  });
  await input.fill("kaleidoscpoe gradients");
  // While text is composed, Enter only confirms it.
  await input.dispatchEvent("keydown", { key: "Enter", isComposing: true });
  await expect(dialog.getByRole("status")).toHaveText("Searching…");
  await input.press("Enter");
  await expect(dialog.getByRole("status")).toContainText("opens next");
  held.resolve(undefined);
  await expect(input).toHaveValue("kaleidoscope gradients");
  await page.unroute(searchRpc);
  // A word the Library doesn't know is left out of the offer.
  await input.fill("kaleidoscope zzqxvj");
  await expect(
    dialog.getByRole("option", { name: "Did you mean kaleidoscope?" })
  ).toBeVisible();
  const nothing = crypto.randomUUID();
  await input.fill(nothing);
  await input.press("Enter");
  await expect(page).toHaveURL(new RegExp(`/search\\?query=${nothing}`, "u"));

  await page.goto("/search?query=kaleidoscpoe");
  await page.getByRole("button", { name: /Did you mean/u }).click();
  await expect(page).toHaveURL(/query=kaleidoscope/u);
  await expect(page.getByText(title).first()).toBeVisible();
});
