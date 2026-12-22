import { readFile } from "node:fs/promises";

import { AxeBuilder } from "@axe-core/playwright";
import { expect } from "@playwright/test";
import type { Download, Locator, Page } from "@playwright/test";
import { Uint8ArrayReader, Uint8ArrayWriter, ZipReader } from "@zip.js/zip.js";
import { z } from "zod";

import { test } from "./fixtures/browser";
import { ownerClient } from "./fixtures/owner-client";

const manifestShape = z.looseObject({
  format: z.literal("the-useful-parts-collection-package"),
  version: z.literal(1),
  rootCollectionId: z.uuid(),
  includeArchived: z.boolean(),
  collections: z.array(
    z.looseObject({
      id: z.uuid(),
      parentId: z.uuid().nullable(),
      readmePath: z.string(),
    })
  ),
  memberships: z.array(z.object({ collectionId: z.uuid(), itemId: z.uuid() })),
  items: z.array(
    z.looseObject({
      id: z.uuid(),
      lifecycle: z.string(),
      markdownPath: z.string(),
      packagePaths: z.array(z.string()),
    })
  ),
  missingAssets: z
    .array(z.object({ id: z.uuid(), path: z.string(), filename: z.string() }))
    .optional(),
  assets: z.array(z.looseObject({ id: z.uuid(), path: z.string() })),
});

const readPackage = async (download: Download) => {
  expect(await download.failure()).toBeNull();
  const bytes = await readFile(await download.path());
  const zip = new ZipReader(new Uint8ArrayReader(bytes));
  try {
    const entries = await zip.getEntries();
    const files = new Map<string, Uint8Array>();
    for (const entry of entries) {
      if (!entry.directory) {
        // oxlint-disable-next-line eslint/no-await-in-loop -- Read entries in order.
        files.set(entry.filename, await entry.getData(new Uint8ArrayWriter()));
      }
    }
    return files;
  } finally {
    await zip.close();
  }
};

const text = (files: Map<string, Uint8Array>, path: string) => {
  const bytes = files.get(path);
  if (!bytes) {
    throw new Error(`Missing ZIP file ${path}`);
  }
  return new TextDecoder().decode(bytes);
};

const openPackage = async (page: Page) => {
  await page
    .getByRole("button", { name: "Collection actions", exact: true })
    .press("Enter");
  await page.getByRole("menuitem", { name: "Download package" }).press("Enter");
  return page.getByRole("dialog", { name: "Download package" });
};

const downloadPackage = async (page: Page, dialog: Locator) => {
  const pending = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Download package" }).press("Enter");
  return await pending;
};

test("Collection package requires an owner session", async ({ request }) => {
  const response = await request.get(
    `/api/collections/${crypto.randomUUID()}/package`
  );
  expect(response.status()).toBe(401);
  expect(response.headers()["cache-control"]).toBe("private, no-store");
});

test("owner downloads a Navigation subtree as Markdown and original files", async ({
  page,
  context,
  baseURL,
}) => {
  test.skip(
    process.env.PRIVATE_ACCESS_TEST_DATABASE !== "1",
    "Requires the isolated owner fixture"
  );
  const owner = await ownerClient(context, baseURL);
  const prefix = crypto.randomUUID().slice(0, 8);
  const collections = await owner.collections.list();
  const space = collections.find(({ parentId }) => parentId === null);
  if (!space) {
    throw new Error("Missing initial Space");
  }
  const navigation = await owner.collections.create({
    parentId: space.id,
    name: `Navigation ${prefix}`,
  });
  await owner.collections.updateGuidance({
    id: navigation.id,
    revision: 0,
    purpose: "Wayfinding patterns.",
    description: "",
    notes: "",
  });
  const breadcrumbs = await owner.collections.create({
    parentId: navigation.id,
    name: "Breadcrumbs",
  });
  const tabs = await owner.collections.create({
    parentId: navigation.id,
    name: "Tabs",
  });
  const outside = await owner.collections.create({
    parentId: space.id,
    name: `Outside ${prefix}`,
  });

  const imageBytes = Buffer.from(
    "R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7",
    "base64"
  );
  const assetId = crypto.randomUUID();
  const shared = await owner.items.capture({
    title: "Accessible breadcrumb",
    itemType: "Reference",
    collectionIds: [breadcrumbs.id, tabs.id, outside.id],
    content: {
      document: {
        version: 1,
        doc: {
          type: "doc",
          content: [
            {
              type: "image",
              attrs: {
                assetId,
                filename: "preview.gif",
                mediaType: "image/gif",
                size: imageBytes.byteLength,
              },
            },
          ],
        },
      },
      files: [
        {
          assetId,
          file: new File([imageBytes], "preview.gif", { type: "image/gif" }),
        },
      ],
    },
  });
  const captured = await owner.items.detail({ id: shared.id });
  const [storedImage] = captured.content.doc.content;
  if (storedImage?.type !== "image") {
    throw new Error("Missing captured image");
  }
  const direct = await owner.items.capture({
    title: "Same title",
    collectionIds: [navigation.id],
    content: { kind: "text", text: "First copy of the title." },
  });
  const duplicate = await owner.items.capture({
    title: "Same title",
    collectionIds: [navigation.id],
    content: { kind: "text", text: "Second copy of the title." },
  });
  const archived = await owner.items.capture({
    title: `Archived tab ${prefix}`,
    collectionIds: [tabs.id],
    content: { kind: "text", text: "Archived history." },
  });
  await owner.items.archive({ id: archived.id });
  const trashed = await owner.items.capture({
    title: `Trashed crumb ${prefix}`,
    collectionIds: [breadcrumbs.id],
    content: { kind: "text", text: "Trashed content." },
  });
  await owner.items.trash({ id: trashed.id });
  const outsideOnly = await owner.items.capture({
    title: `Outside only ${prefix}`,
    collectionIds: [outside.id],
    content: { kind: "text", text: "Outside the selected tree." },
  });

  await page.goto(`/collections/${navigation.id}`);
  await expect(
    page
      .getByRole("navigation", { name: "Library navigation" })
      .getByRole("button", { name: "New Item", exact: true })
  ).toBeEnabled({
    timeout: 15_000,
  });
  const dialog = await openPackage(page);
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText(`${space.name} / Navigation ${prefix}`);
  const tree = dialog.getByRole("tree", { name: "Package folders" });
  const preview = dialog.getByRole("region", { name: "Item preview" });
  const tabsRow = tree.getByRole("treeitem", { name: "Tabs", exact: true });
  // Opens on the first copy of the shared Item, with its folder expanded.
  await expect(
    tree.getByRole("treeitem", { name: "Accessible breadcrumb", exact: true })
  ).toHaveAttribute("aria-selected", "true");
  await expect(tabsRow).toHaveAttribute("aria-expanded", "false");
  await expect(tree).not.toContainText(`Outside ${prefix}`);
  await expect(preview).toContainText("Breadcrumbs");
  await expect(dialog).toContainText(
    "Both copies share one Item ID in the package index."
  );
  await preview.getByRole("button", { name: "Also in Tabs" }).press("Enter");
  await expect(tabsRow).toHaveAttribute("aria-expanded", "true");
  await expect(
    preview.getByRole("button", { name: "Also in Breadcrumbs" })
  ).toBeVisible();
  await expect(dialog).toContainText("Trash is always excluded");
  await expect(dialog).toContainText("1 archived Item left out");
  await expect(dialog).toContainText(`3 Items in Navigation ${prefix}`);
  const includeArchived = dialog.getByRole("switch", {
    name: "Include archived",
  });
  await expect(includeArchived).not.toBeChecked();
  const accessibility = await new AxeBuilder({ page })
    .include('[role="dialog"]')
    .analyze();
  expect(accessibility.violations).toEqual([]);

  const storageFailure = new URL("/__test_fail_get", process.env.S3_ENDPOINT);
  storageFailure.searchParams.set("assetId", storedImage.attrs.assetId);
  const toggle = await fetch(storageFailure, { method: "PUT" });
  expect(toggle.ok).toBe(true);
  try {
    await dialog
      .getByRole("button", { name: "Download package" })
      .press("Enter");
    await expect(dialog.getByRole("alert")).toContainText(
      "Unable to download the Collection package."
    );
  } finally {
    await fetch(storageFailure, { method: "DELETE" });
  }
  const pendingRetry = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Retry" }).press("Enter");
  const first = await pendingRetry;
  expect(first.suggestedFilename()).toBe(`Navigation ${prefix}.zip`);
  await expect(dialog.getByRole("status")).toContainText("Download started.");

  const root = `Navigation ${prefix}`;
  const files = await readPackage(first);
  const manifest = manifestShape.parse(
    JSON.parse(text(files, `${root}/manifest.json`))
  );
  expect(manifest).toMatchObject({
    rootCollectionId: navigation.id,
    includeArchived: false,
  });
  // The root keeps its stored parent, as in the Library export.
  expect(manifest.collections).toContainEqual(
    expect.objectContaining({
      id: navigation.id,
      parentId: space.id,
      readmePath: "README.md",
    })
  );
  expect(new Set(manifest.collections.map(({ id }) => id))).toEqual(
    new Set([navigation.id, breadcrumbs.id, tabs.id])
  );
  expect(new Set(manifest.items.map(({ id }) => id))).toEqual(
    new Set([shared.id, direct.id, duplicate.id])
  );
  expect(manifest.memberships).not.toContainEqual(
    expect.objectContaining({ collectionId: outside.id })
  );
  const raw = text(files, `${root}/manifest.json`);
  for (const absent of [outside.id, outsideOnly.id, trashed.id, archived.id]) {
    expect(raw).not.toContain(absent);
  }
  expect(raw).not.toContain("storageId");
  expect(raw).not.toContain(storedImage.attrs.assetId);

  const sharedEntry = manifest.items.find(({ id }) => id === shared.id);
  expect(sharedEntry?.markdownPath).toBe(
    "Breadcrumbs/Accessible breadcrumb.md"
  );
  expect(sharedEntry?.packagePaths).toEqual([
    "Breadcrumbs/Accessible breadcrumb.md",
    "Tabs/Accessible breadcrumb.md",
  ]);
  for (const path of sharedEntry?.packagePaths ?? []) {
    const copy = text(files, `${root}/${path}`);
    expect(copy).toContain(`Item ID: ${shared.id}`);
    expect(copy).toContain(`../${manifest.assets[0]?.path}`);
  }
  const index = text(files, `${root}/INDEX.md`);
  expect(index).toContain(shared.id);
  expect(index).toContain("Breadcrumbs/Accessible%20breadcrumb.md");
  expect(index).toContain("Tabs/Accessible%20breadcrumb.md");
  expect(text(files, `${root}/README.md`)).toContain("Wayfinding patterns.");
  expect(text(files, `${root}/Same title.md`)).toContain("First copy");
  expect(text(files, `${root}/Same title (2).md`)).toContain("Second copy");
  const [asset] = manifest.assets;
  if (!asset) {
    throw new Error("Missing packaged original");
  }
  expect(files.get(`${root}/${asset.path}`)).toEqual(
    new Uint8Array(imageBytes)
  );
  const paths = [...files.keys()];
  expect(paths.every((path) => path.startsWith(`${root}/`))).toBe(true);
  expect(paths.some((path) => path.includes(`Outside ${prefix}`))).toBe(false);

  await includeArchived.press("Space");
  await expect(includeArchived).toBeChecked();
  await expect(dialog).toContainText(`4 Items in Navigation ${prefix}`);
  const withArchive = await readPackage(await downloadPackage(page, dialog));
  const archivedManifest = manifestShape.parse(
    JSON.parse(text(withArchive, `${root}/manifest.json`))
  );
  expect(archivedManifest.includeArchived).toBe(true);
  expect(archivedManifest.items).toContainEqual(
    expect.objectContaining({
      id: archived.id,
      lifecycle: "archived",
      packagePaths: [`Tabs/Archived tab ${prefix}.md`],
    })
  );
  expect(text(withArchive, `${root}/manifest.json`)).not.toContain(trashed.id);
  expect(text(withArchive, `${root}/Tabs/Archived tab ${prefix}.md`)).toContain(
    "Lifecycle: archived"
  );

  const storageObject = new URL(
    `/${process.env.S3_BUCKET}/${storedImage.attrs.assetId}`,
    process.env.S3_ENDPOINT
  );
  const deletedObject = await fetch(storageObject, { method: "DELETE" });
  expect(deletedObject.ok).toBe(true);
  try {
    const partial = await readPackage(await downloadPackage(page, dialog));
    const partialManifest = manifestShape.parse(
      JSON.parse(text(partial, `${root}/manifest.json`))
    );
    const [missing] = partialManifest.assets;
    expect(partialManifest.missingAssets).toEqual([
      { id: missing?.id, path: missing?.path, filename: "preview.gif" },
    ]);
    expect(partial.has(`${root}/${missing?.path}`)).toBe(false);
    expect(text(partial, `${root}/README.md`)).toContain("## Missing files");
    expect(text(partial, `${root}/README.md`)).toContain("preview.gif");
    expect(text(partial, `${root}/Same title.md`)).toContain("First copy");
  } finally {
    const restored = await fetch(storageObject, {
      method: "PUT",
      body: imageBytes,
    });
    expect(restored.ok).toBe(true);
  }

  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(
    page.getByRole("button", { name: "Collection actions", exact: true })
  ).toBeFocused();
});

test("owner downloads a whole Space as its own package folder", async ({
  page,
  context,
  baseURL,
}) => {
  test.skip(
    process.env.PRIVATE_ACCESS_TEST_DATABASE !== "1",
    "Requires the isolated owner fixture"
  );
  const owner = await ownerClient(context, baseURL);
  const prefix = crypto.randomUUID().slice(0, 8);
  const space = await owner.collections.create({
    parentId: null,
    name: `Patterns ${prefix}`,
  });
  const forms = await owner.collections.create({
    parentId: space.id,
    name: "Forms",
  });
  const validation = await owner.collections.create({
    parentId: forms.id,
    name: "Validation",
  });
  const otherSpace = await owner.collections.create({
    parentId: null,
    name: `Elsewhere ${prefix}`,
  });
  const overview = await owner.items.capture({
    title: "Pattern overview",
    collectionIds: [space.id],
    content: { kind: "text", text: "Space-level note." },
  });
  const inline = await owner.items.capture({
    title: "Inline errors",
    collectionIds: [validation.id, otherSpace.id],
    content: { kind: "text", text: "Show errors next to fields." },
  });

  await page.goto(`/collections/${space.id}`);
  await expect(
    page
      .getByRole("navigation", { name: "Library navigation" })
      .getByRole("button", { name: "New Item", exact: true })
  ).toBeEnabled({
    timeout: 15_000,
  });
  const dialog = await openPackage(page);
  await expect(dialog).toContainText(`2 Items in Patterns ${prefix}`);
  const download = await downloadPackage(page, dialog);
  expect(download.suggestedFilename()).toBe(`Patterns ${prefix}.zip`);

  const root = `Patterns ${prefix}`;
  const files = await readPackage(download);
  expect(new Set(files.keys())).toEqual(
    new Set([
      `${root}/manifest.json`,
      `${root}/INDEX.md`,
      `${root}/README.md`,
      `${root}/Pattern overview.md`,
      `${root}/Forms/README.md`,
      `${root}/Forms/Validation/README.md`,
      `${root}/Forms/Validation/Inline errors.md`,
    ])
  );
  const manifest = manifestShape.parse(
    JSON.parse(text(files, `${root}/manifest.json`))
  );
  expect(manifest.rootCollectionId).toBe(space.id);
  expect(manifest.collections).toContainEqual(
    expect.objectContaining({ id: space.id, parentId: null })
  );
  expect(manifest.items).toContainEqual(
    expect.objectContaining({
      id: inline.id,
      markdownPath: "Forms/Validation/Inline errors.md",
      packagePaths: ["Forms/Validation/Inline errors.md"],
    })
  );
  expect(manifest.items).toContainEqual(
    expect.objectContaining({
      id: overview.id,
      markdownPath: "Pattern overview.md",
    })
  );
  expect(text(files, `${root}/manifest.json`)).not.toContain(otherSpace.id);
  expect(text(files, `${root}/README.md`)).toContain("Forms/README.md");
  expect(text(files, `${root}/Forms/Validation/README.md`)).toContain(
    "[Forms](../README.md)"
  );
});

test("package preview draws captured markup without running it", async ({
  page,
  context,
  baseURL,
}) => {
  test.skip(
    process.env.PRIVATE_ACCESS_TEST_DATABASE !== "1",
    "Requires the isolated owner fixture"
  );
  const owner = await ownerClient(context, baseURL);
  const prefix = crypto.randomUUID().slice(0, 8);
  const space = await owner.collections.create({
    parentId: null,
    name: `Markup ${prefix}`,
  });
  const capture = async (title: string, code: string) =>
    await owner.items.capture({
      title,
      itemType: "Reusable Part",
      collectionIds: [space.id],
      content: {
        document: {
          version: 1,
          doc: {
            type: "doc",
            content: [
              {
                type: "codeBlock",
                attrs: { language: "tsx", filename: "Part.tsx" },
                content: [{ type: "text", text: code }],
              },
              {
                type: "codeBlock",
                attrs: { language: "css", filename: "part.css" },
                content: [
                  { type: "text", text: ".part { color: rgb(1, 2, 3); }" },
                ],
              },
            ],
          },
        },
        files: [],
      },
    });
  await capture(
    "Static part",
    '<p className="part">Drawn<img src="/missing" onError="parent.leaked = 1" /><script>parent.leaked = 1; document.body.textContent = "Ran"</script></p>'
  );
  await capture("Dynamic part", "<p>{window.location.href}</p>");
  // Chromium reports a request the frame's CSP stops before it is sent.
  const blocked = page.waitForEvent("requestfailed", (request) =>
    request.url().endsWith("/missing")
  );
  await page.goto(`/collections/${space.id}`);
  await expect(
    page.getByRole("button", { name: "New Item", exact: true })
  ).toBeEnabled({ timeout: 15_000 });
  const dialog = await openPackage(page);
  const tree = dialog.getByRole("tree", { name: "Package folders" });
  await tree.getByRole("treeitem", { name: "Static part" }).click();
  const frame = dialog.getByTitle("Preview of Static part");
  await expect(frame).toHaveAttribute("sandbox", "");
  const drawn = frame.contentFrame().locator(".part");
  await expect(drawn).toContainText("Drawn");
  await expect(drawn).toHaveCSS("color", "rgb(1, 2, 3)");
  expect(await page.evaluate(() => "leaked" in window)).toBe(false);
  const stopped = await blocked;
  expect(stopped.failure()?.errorText).toBe("csp");
  // Code that needs to run shows the Item's title instead.
  await tree.getByRole("treeitem", { name: "Dynamic part" }).click();
  await expect(
    dialog.getByRole("figure").getByText("Dynamic part")
  ).toBeVisible();
  await expect(dialog.locator("iframe")).toHaveCount(0);
});
