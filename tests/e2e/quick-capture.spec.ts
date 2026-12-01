import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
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
  await expect(dialog.getByLabel("Content kind 1")).toHaveValue("code");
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
  const kind = dialog.getByLabel("Content kind 1", { exact: true });
  await kind.selectOption("code");
  await dialog.getByLabel("Language 1").fill("SQL");
  await dialog.getByLabel("Filename 1").fill("query.sql");
  await dialog.getByLabel("Usage 1").fill("List titles");
  await dialog
    .getByLabel("Content", { exact: true })
    .fill("SELECT title FROM item WHERE active");
  await expect(dialog.getByLabel("Language 1")).toHaveValue("SQL");
  await expect(dialog.getByLabel("Filename 1")).toHaveValue("query.sql");
  const response = page.waitForResponse((result) =>
    result.url().endsWith("/api/rpc/items/capture")
  );
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  const result = await response;
  expect(result.ok()).toBe(true);
  expect(await result.json()).toMatchObject({
    json: {
      content: [
        {
          kind: "code",
          text: "SELECT title FROM item WHERE active",
          language: "SQL",
          filename: "query.sql",
          usage: "List titles",
        },
      ],
    },
  });
  await expect(dialog).toHaveCount(0);
});

test("invalid Source URL explains how to correct the draft", async ({
  page,
}) => {
  await paste(page, "Reference notes");
  const dialog = page.getByRole("dialog", { name: "New Item" });
  await dialog.getByText("Source and Notes", { exact: true }).click();
  await dialog.getByRole("button", { name: "Add Source" }).click();
  await dialog.getByLabel("URL 1", { exact: true }).fill("not a URL");
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog.getByRole("alert")).toContainText(
    "Enter an HTTP or HTTPS URL."
  );
  await expect(dialog.getByLabel("URL 1", { exact: true })).toHaveValue(
    "not a URL"
  );
  await dialog
    .getByLabel("URL 1", { exact: true })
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
  await expect(dialog.getByLabel("Relative path 1")).toBeVisible();
  const previews = dialog.getByRole("img", { name: /Preview:/u });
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
  await expect(dialog.getByLabel("Relative path 2")).toBeVisible();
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
  const stored = responseSchema.parse(await result.json()).json.content;
  expect(stored.map(({ kind }) => kind)).toEqual(["image", "image"]);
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
    await expect(
      dialog.getByText(sample.filename, { exact: true })
    ).toBeVisible();
    if (sample.kind === "image") {
      const preview = dialog.getByRole("img", {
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
  await dialog.getByRole("button", { name: "Add code" }).press("Enter");
  await dialog.getByLabel("Content 2", { exact: true }).fill("const x = 1;\n");
  await dialog.getByLabel("Language 2", { exact: true }).fill("TypeScript");
  await dialog.getByLabel("Filename 2", { exact: true }).fill("x.ts");
  await dialog.getByLabel("Usage 2", { exact: true }).fill("Navigation module");
  await dialog.getByRole("button", { name: "Add link" }).press("Enter");
  await dialog.getByLabel("Content 3", { exact: true }).fill(linkSource);
  await dialog.getByLabel("Choose a file").setInputFiles(
    samples.map((sample) => ({
      name: sample.filename,
      mimeType: sample.type,
      buffer: Buffer.from(sample.bytes),
    }))
  );
  await dialog.getByLabel("Relative path 4").fill("images/pixel.png");
  await dialog.getByLabel("Relative path 5").fill("src/original.bin");
  await dialog.getByText("Source and Notes", { exact: true }).press("Enter");
  await dialog.getByRole("button", { name: "Add Source" }).press("Enter");
  await dialog.getByLabel("URL 1", { exact: true }).fill(explicitSource);
  await dialog.getByLabel("Project 1", { exact: true }).fill("Library");
  await dialog.getByLabel("Commit 1", { exact: true }).fill("abc123");
  await dialog.getByLabel("Document 1", { exact: true }).fill("Reference");
  await dialog.getByLabel("Notes", { exact: true }).fill("My context");
  await dialog
    .getByRole("checkbox", { name: "Design", exact: true })
    .press("Space");
  await dialog
    .getByRole("checkbox", { name: "Engineering", exact: true })
    .press("Space");
  await page.route(
    "**/api/rpc/items/capture",
    async (route) => {
      await route.abort("failed");
    },
    { times: 1 }
  );
  const save = dialog.getByRole("button", { name: "Save", exact: true });
  await save.press("Enter");
  await expect(dialog.getByRole("alert")).toContainText("Unable to save Item");
  await expect(dialog.getByLabel("Notes", { exact: true })).toHaveValue(
    "My context"
  );
  await expect(dialog.getByLabel("Relative path 5")).toHaveValue(
    "src/original.bin"
  );
  await expect(dialog.getByLabel("Content 2", { exact: true })).toHaveValue(
    "const x = 1;\n"
  );
  const warning = page.getByRole("alertdialog", { name: "Duplicate source" });
  await save.press("Enter");
  await expect(
    warning.getByText("Original link", { exact: true })
  ).toBeVisible();
  await expect(
    warning.getByText("Original Source", { exact: true })
  ).toBeVisible();
  await page.route(
    "**/api/rpc/items/capture",
    async (route) => {
      await route.abort("failed");
    },
    { times: 1 }
  );
  await warning
    .getByRole("button", { name: "Create separate Item" })
    .press("Enter");
  await expect(warning).toHaveCount(0);
  await expect(dialog.getByRole("alert")).toContainText("Unable to save Item");
  await expect(dialog.getByLabel("Relative path 5")).toHaveValue(
    "src/original.bin"
  );
  await save.press("Enter");
  await expect(
    warning.getByText("Original link", { exact: true })
  ).toBeVisible();
  await expect(
    warning.getByText("Original Source", { exact: true })
  ).toBeVisible();
  const response = page.waitForResponse((result) =>
    result.url().endsWith("/api/rpc/items/capture")
  );
  await warning
    .getByRole("button", { name: "Create separate Item" })
    .press("Enter");
  const result = await response;
  expect(result.ok()).toBe(true);
  const saved = z
    .object({
      json: z.object({
        id: z.uuid(),
        content: z.array(
          z.object({ kind: z.string(), assetId: z.uuid().optional() }).loose()
        ),
        sources: z.array(z.object({ url: z.string() }).loose()),
        notes: z.string(),
        collectionIds: z.array(z.uuid()),
      }),
    })
    .parse(await result.json()).json;
  expect(saved).toMatchObject({
    notes: "My context",
    content: [
      { kind: "text", text: "Original mixed text" },
      {
        kind: "code",
        text: "const x = 1;\n",
        language: "TypeScript",
        filename: "x.ts",
        usage: "Navigation module",
      },
      { kind: "link", url: linkSource },
      {
        kind: "image",
        filename: "pixel.png",
        relativePath: "images/pixel.png",
      },
      {
        kind: "file",
        filename: "original.bin",
        relativePath: "src/original.bin",
      },
    ],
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
      const entry = saved.content[index + 3];
      const downloaded = await page.request.get(
        `/api/assets/${entry?.assetId}`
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
  const image = content.getByRole("img", { name: "pixel.png" });
  await expect(image).toBeVisible();
  const inspect = content.getByRole("button", {
    name: "Inspect image: pixel.png",
  });
  await expect(inspect).toBeVisible();
  await inspect.press("Enter");
  const viewer = page.getByRole("dialog", { name: "Inspect pixel.png" });
  await expect(viewer).toBeVisible();
  await expect(viewer.getByRole("img", { name: "pixel.png" })).toBeVisible();
  await expect(viewer.getByRole("button", { name: "Zoom in" })).toBeVisible();
  await expect(viewer.getByRole("button", { name: "Zoom out" })).toBeVisible();
  const imageAccessibility = await new AxeBuilder({ page }).analyze();
  expect(imageAccessibility.violations).toEqual([]);
  await page.keyboard.press("Escape");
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
  await expect(
    content.getByText("images/pixel.png", { exact: true })
  ).toBeVisible();
  await expect(
    content.getByText("src/original.bin", { exact: true })
  ).toBeVisible();
  await expect(
    content.getByRole("link", { name: linkSource, exact: true })
  ).toHaveAttribute("href", linkSource);
  await expect(content.getByRole("button", { name: /Download/u })).toHaveCount(
    2
  );
  await content
    .getByRole("button", { name: "Copy code 2", exact: true })
    .press("Enter");
  await expect
    .poll(
      async () =>
        await page.evaluate(async () => await navigator.clipboard.readText())
    )
    .toBe("const x = 1;\n");
  await content
    .getByRole("button", { name: "Copy text 1", exact: true })
    .press("Enter");
  await expect
    .poll(
      async () =>
        await page.evaluate(async () => await navigator.clipboard.readText())
    )
    .toBe("Original mixed text");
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
    .getByRole("button", { name: "Copy text 1", exact: true })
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
  ).toBe("Original mixed text");
  const downloadPromise = page.waitForEvent("download");
  await content
    .getByRole("button", { name: "Download original.bin" })
    .press("Enter");
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("original.bin");
  expect([...(await readFile(await download.path()))]).toEqual(
    samples[1]?.bytes
  );
  const relevant = page.getByRole("region", { name: "Relevant properties" });
  await expect(relevant.getByText("abc123", { exact: true })).toBeVisible();
  await expect(
    relevant.getByRole("link", { name: explicitSource, exact: true })
  ).toBeVisible();
  await expect(
    relevant.getByText("Example for a keyboard-operated navigation", {
      exact: true,
    })
  ).toBeVisible();
  await expect(
    relevant.getByText("Desktop web", { exact: true })
  ).toBeVisible();
  await page.getByRole("button", { name: "Other properties" }).press("Enter");
  const properties = page.getByRole("region", { name: "Other properties" });
  await expect(
    properties.getByText("My context", { exact: true })
  ).toBeVisible();
  await expect(properties.getByText("Design", { exact: true })).toBeVisible();
  await expect(
    properties.getByText("Engineering", { exact: true })
  ).toBeVisible();
  await expect(
    properties.getByText("Agent / AI explanation", { exact: true })
  ).toBeVisible();
  await expect(
    properties.getByText("A separate Agent explanation", { exact: true })
  ).toBeVisible();
  await expect(
    properties.getByText("Origin: Codex (Agent)", { exact: true })
  ).toBeVisible();
  await expect(
    properties.getByText("Codex (Agent)", { exact: true })
  ).toBeVisible();
  await expect(
    properties.getByText(/Nov 26, 2026.*12:00 PM UTC/u)
  ).toHaveAttribute("datetime", "2026-11-26T12:00:00.000Z");
  await expect(
    properties.getByText(/Nov 27, 2026.*1:01 PM UTC/u)
  ).toHaveAttribute("datetime", "2026-11-27T13:01:00.000Z");
  // The same route and image URL never disclose private Content without a session.
  const visitor = await request.get(`/items/${saved.id}`);
  expect(visitor.url()).toContain("/login");
  expect(await visitor.text()).not.toContain("A separate Agent explanation");
  const originalImage = saved.content[3]?.assetId;
  const originalFile = saved.content[4]?.assetId;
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
  await content
    .getByRole("button", { name: "Download original.bin" })
    .press("Enter");
  await expect(
    page.getByText("Download failed. Try again.", { exact: true })
  ).toBeVisible();
  await page.goto(`/items/${crypto.randomUUID()}`);
  await expect(
    page.getByRole("heading", { name: "Page not found" })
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
  await expect(
    dialog.getByRole("checkbox", { name: "Design", exact: true })
  ).toBeChecked();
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
  };
  await choose("Cancel");
  await expect(dialog.getByLabel("Content", { exact: true })).toHaveValue(
    `${url}#repeated`
  );
  await choose("Create separate Item");
  await expect(dialog).toHaveCount(0);
  await expect(
    page.getByText("Item saved", { exact: true }).last()
  ).toBeVisible();
});

test("duplicate Source matches open the chosen existing Item by identity from the keyboard", async ({
  page,
}) => {
  const url = `http://localhost/detail-duplicate-${crypto.randomUUID()}`;
  const dialog = page.getByRole("dialog", { name: "New Item" });
  const warning = page.getByRole("alertdialog", { name: "Duplicate source" });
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
  await warning
    .getByRole("button", { name: "Create separate Item" })
    .press("Enter");
  await expect(dialog).toHaveCount(0);
  await page.getByRole("heading", { name: "Library", exact: true }).click();
  await paste(page, `${url}#third`);
  await dialog
    .getByRole("button", { name: "Save", exact: true })
    .press("Enter");
  await expect(
    warning.getByText("Second matching Item", { exact: true })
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
  await expect(
    content.getByText("files/legacy.bin", { exact: true })
  ).toBeVisible();
  await expect(
    content.getByRole("button", { name: "Copy text 1" })
  ).toBeVisible();
  await expect(
    content.getByRole("button", { name: "Copy code 2" })
  ).toBeVisible();
  const downloadPromise = page.waitForEvent("download");
  await content.getByRole("button", { name: "Download legacy.bin" }).click();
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
