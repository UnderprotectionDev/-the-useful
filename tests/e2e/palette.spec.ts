import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

import { AxeBuilder } from "@axe-core/playwright";
import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import type { RouterClient } from "@orpc/server";
import { expect } from "@playwright/test";
import type { BrowserContext, Page } from "@playwright/test";
import sharp from "sharp";

import type { CaptureInput } from "@/features/items/schemas";
import type { rpcRouter } from "@/server/orpc/router.server";

import { test } from "./fixtures/browser";

const ownerClient = async (
  context: BrowserContext,
  baseURL: string | undefined
) => {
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
  return createORPCClient<RouterClient<typeof rpcRouter>>(
    new RPCLink({ origin: baseURL, url: "/api/rpc", headers: { cookie } })
  );
};

const openPalette = async (page: Page) => {
  await expect(
    page.getByRole("button", { name: "New Item", exact: true })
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
    dialog.getByRole("button", { name: "Copy", exact: true })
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
  // The shared search also returns the Item via its Membership. Use arrows to
  // select the Collection rather than focusing its DOM row directly.
  await expect(collectionOption).toHaveAttribute("aria-selected", "true");
  await input.press("ArrowDown");
  await expect(item).toHaveAttribute("aria-selected", "true");
  await input.press("ArrowUp");
  await expect(collectionOption).toHaveAttribute("aria-selected", "true");
  await input.press("Enter");
  await expect(page).toHaveURL(`/collections/${collection.id}`);
  await expect(dialog).toHaveCount(0);
});

test("Palette copies one exact unambiguous text or code block in two keyboard actions and excludes mixed and parameterized Content", async ({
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
  const cases = [
    { title: `Plain ${suffix}`, content: { kind: "text", text } },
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
      title: `Parameterized ${suffix}`,
      content: {
        kind: "text",
        text: "Write for {{audience:developers}} {{product}}",
      },
    },
  ] satisfies { title: string; content: CaptureInput["content"] }[];
  await Promise.all(
    cases.map(
      async ({ title, content }) =>
        await client.items.capture({ title, content, collectionIds: [] })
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
      input,
      copy: dialog.getByRole("button", { name: "Copy", exact: true }),
    };
  };
  const verifyCopy = async (title: string, expected: string) => {
    const { dialog, copy } = await select(title);
    await expect(copy).toBeEnabled();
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
  const verifyNoCopy = async (title: string) => {
    const { dialog, input, copy } = await select(title);
    await expect(
      dialog.getByText("No quick copy for this Content", { exact: true })
    ).toBeVisible();
    await expect(copy).toHaveCount(0);
    await input.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(page).toHaveURL("/");
  };
  await verifyCopy(`Plain ${suffix}`, text);
  await verifyCopy(`Code ${suffix}`, code);
  await verifyNoCopy(`Mixed ${suffix}`);
  await verifyNoCopy(`Parameterized ${suffix}`);
  const { dialog, input } = await openPalette(page);
  await input.fill(`Plain ${suffix}`);
  const copy = dialog.getByRole("button", { name: "Copy", exact: true });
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
  expect(
    await page.evaluate(async () => await navigator.clipboard.readText())
  ).toBe(code);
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
    name: "Download palette.bin",
    exact: true,
  });
  await expect(downloadButton).toBeEnabled();
  const downloadPromise = page.waitForEvent("download");
  await downloadButton.press("Enter");
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("palette.bin");
  expect([...(await readFile(await download.path()))]).toEqual([...bytes]);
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
    await expect(
      capture.getByRole("checkbox", { name: destination, exact: true })
    ).toBeChecked();
    await page.keyboard.press("Escape");
    await expect(capture).toHaveCount(0);
  };
  await checkNewItem(collection.name);
  await page.goto("/");
  await checkNewItem("Inbox");
});
