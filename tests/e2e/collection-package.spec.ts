import { readFile } from "node:fs/promises";
import nodePath from "node:path";

import { AxeBuilder } from "@axe-core/playwright";
import { expect } from "@playwright/test";
import type { Download, Locator, Page } from "@playwright/test";
import { Uint8ArrayReader, Uint8ArrayWriter, ZipReader } from "@zip.js/zip.js";
import { z } from "zod";

import type { ItemDetail } from "@/features/items/schemas";

import { connectAgent } from "./fixtures/agent-client";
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
      content: z.object({
        doc: z.object({
          content: z.array(
            z.looseObject({
              attrs: z
                .looseObject({
                  assetId: z.uuid().optional(),
                  relativePath: z.string().optional(),
                })
                .optional(),
            })
          ),
        }),
      }),
    })
  ),
  missingAssets: z
    .array(z.object({ id: z.uuid(), path: z.string(), filename: z.string() }))
    .optional(),
  assets: z.array(z.looseObject({ id: z.uuid(), path: z.string() })),
  relationships: z.array(
    z.object({
      sourceItemId: z.uuid(),
      targetItemId: z.uuid(),
      type: z.string(),
      origin: z.string(),
      createdByConnectionId: z.string().min(1).nullable(),
    })
  ),
  regionComments: z.array(
    z.looseObject({ assetId: z.uuid(), text: z.string() })
  ),
  verifications: z.array(
    z.looseObject({ itemId: z.uuid(), retiredAt: z.iso.datetime().nullable() })
  ),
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

const markdownSection = (markdown: string, heading: string) =>
  markdown.split(`\n## ${heading}\n`)[1]?.split("\n## ")[0] ?? "";

const { posix: zipPath } = nodePath;
const linkedFiles = (markdown: string, path: string) =>
  [...markdown.matchAll(/\]\((?<target>[^)]+)\)/gu)].map(({ groups }) =>
    zipPath.join(
      zipPath.dirname(path),
      decodeURIComponent(groups?.target ?? "")
    )
  );

const requireImage = (
  node: ItemDetail["content"]["doc"]["content"][number] | undefined
) => {
  if (node?.type !== "image") {
    throw new Error("Missing captured image");
  }
  return node;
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
}, testInfo) => {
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
  const replacements = await owner.collections.create({
    parentId: tabs.id,
    name: "Replacements (β)",
  });
  const outside = await owner.collections.create({
    parentId: space.id,
    name: `Outside ${prefix}`,
  });

  const imageBytes = Buffer.from(
    "R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7",
    "base64"
  );
  const uploads = ["desktop/preview.gif", "mobile/preview.gif", "old.gif"].map(
    (relativePath) => ({
      relativePath,
      assetId: crypto.randomUUID(),
      file: new File([imageBytes], zipPath.basename(relativePath), {
        type: "image/gif",
      }),
    })
  );
  const shared = await owner.items.capture({
    title: "Accessible breadcrumb",
    itemType: "Reference",
    collectionIds: [breadcrumbs.id, tabs.id, outside.id],
    content: {
      document: {
        version: 1,
        doc: {
          type: "doc",
          content: uploads.map(({ assetId, relativePath, file }) => ({
            type: "image",
            attrs: {
              assetId,
              relativePath,
              filename: file.name,
              mediaType: file.type,
              size: file.size,
            },
          })),
        },
      },
      files: uploads.map(({ assetId, file }) => ({ assetId, file })),
    },
  });
  const captured = await owner.items.detail({ id: shared.id });
  const storedImage = requireImage(captured.content.doc.content[0]);
  const mobileImage = requireImage(captured.content.doc.content[1]);
  const oldImage = requireImage(captured.content.doc.content[2]);
  const desktopComment =
    "1. Desktop focus.\n## Fake heading\n[Fake link](https://example.test/fake)";
  await owner.items.saveRegionComment({
    itemId: shared.id,
    assetId: storedImage.attrs.assetId,
    revision: captured.revision,
    text: desktopComment,
    region: { x: 0.1, y: 0.2, width: 0.3, height: 0.4 },
  });
  await owner.items.saveRegionComment({
    itemId: shared.id,
    assetId: mobileImage.attrs.assetId,
    revision: captured.revision + 1,
    text: "Mobile focus.",
    region: { x: 0.25, y: 0.3, width: 0.3, height: 0.45 },
  });
  await owner.items.saveRegionComment({
    itemId: shared.id,
    assetId: oldImage.attrs.assetId,
    revision: captured.revision + 2,
    text: "Removed image comment.",
    region: { x: 0.1, y: 0.1, width: 0.5, height: 0.5 },
  });
  const edited = await owner.items.update({
    id: shared.id,
    revision: captured.revision + 3,
    content: {
      document: {
        ...captured.content,
        doc: { ...captured.content.doc, content: [storedImage, mobileImage] },
      },
      files: [],
    },
  });
  await owner.items.setValidity({
    id: shared.id,
    revision: edited.revision,
    validity: "deprecated",
  });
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
  const agentName = `Package Agent ${prefix}`;
  const connection = await owner.agentAccess.create({
    name: agentName,
    read: true,
    create: true,
  });
  const agent = await connectAgent(baseURL, connection.credential);
  const successorTitle = "Better breadcrumb (β) #100%";
  const successor = await (async () => {
    try {
      const result = await agent.callTool({
        name: "create_item",
        arguments: {
          title: successorTitle,
          collectionIds: [replacements.id],
          content: [{ kind: "text", text: "Use the new pattern." }],
          relationships: [{ type: "supersedes", targetItemId: shared.id }],
        },
      });
      expect(result.isError).not.toBe(true);
      return z.object({ id: z.uuid() }).parse(result.structuredContent);
    } finally {
      await agent.close();
    }
  })();
  await owner.items.addRelationship({
    sourceItemId: direct.id,
    targetItemId: shared.id,
    type: "supersedes",
  });
  await owner.items.addRelationship({
    sourceItemId: shared.id,
    targetItemId: archived.id,
    type: "derived from",
  });
  await owner.items.addRelationship({
    sourceItemId: outsideOnly.id,
    targetItemId: shared.id,
    type: "supersedes",
  });
  await owner.items.archive({ id: archived.id });
  const unrelatedDetail = await owner.items.detail({ id: duplicate.id });
  await owner.items.setValidity({
    id: duplicate.id,
    revision: unrelatedDetail.revision,
    validity: "deprecated",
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
  await expect(dialog).toContainText(`4 Items in Navigation ${prefix}`);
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
  await first.saveAs(testInfo.outputPath("collection-package.zip"));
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
    new Set([navigation.id, breadcrumbs.id, tabs.id, replacements.id])
  );
  expect(new Set(manifest.items.map(({ id }) => id))).toEqual(
    new Set([shared.id, direct.id, duplicate.id, successor.id])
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
  expect(manifest.relationships).toEqual(
    expect.arrayContaining([
      {
        sourceItemId: successor.id,
        targetItemId: shared.id,
        type: "supersedes",
        origin: `agent:${agentName}`,
        createdByConnectionId: connection.connection.id,
      },
      {
        sourceItemId: direct.id,
        targetItemId: shared.id,
        type: "supersedes",
        origin: "user",
        createdByConnectionId: null,
      },
    ])
  );
  expect(manifest.relationships).toHaveLength(2);

  const sharedEntry = manifest.items.find(({ id }) => id === shared.id);
  if (!sharedEntry) {
    throw new Error("Missing shared Item");
  }
  expect(sharedEntry.markdownPath).toBe("Breadcrumbs/Accessible breadcrumb.md");
  expect(sharedEntry.packagePaths).toEqual([
    "Breadcrumbs/Accessible breadcrumb.md",
    "Tabs/Accessible breadcrumb.md",
  ]);
  const successorPath = `${root}/Tabs/Replacements (β)/${successorTitle}.md`;
  expect(
    manifest.items.find(({ id }) => id === successor.id)?.markdownPath
  ).toBe(`Tabs/Replacements (β)/${successorTitle}.md`);
  const directPath = `${root}/Same title.md`;
  const canonical = `${root}/${sharedEntry.markdownPath}`;
  const inverse = markdownSection(text(files, successorPath), "Relationships");
  expect(inverse).toMatch(/Supersedes:.*Agent/u);
  expect(linkedFiles(inverse, successorPath)).toEqual([canonical]);
  const assetAt = (relativePath: string) => {
    const assetId = sharedEntry.content.doc.content.find(
      ({ attrs }) => attrs?.relativePath === relativePath
    )?.attrs?.assetId;
    const asset = manifest.assets.find(({ id }) => id === assetId);
    if (!asset) {
      throw new Error(`Missing packaged original ${relativePath}`);
    }
    expect(files.get(`${root}/${asset.path}`)).toEqual(
      new Uint8Array(imageBytes)
    );
    return asset;
  };
  const desktopAsset = assetAt("desktop/preview.gif");
  const mobileAsset = assetAt("mobile/preview.gif");
  expect(desktopAsset.path).not.toBe(mobileAsset.path);
  expect(manifest.regionComments).toContainEqual(
    expect.objectContaining({ text: "Removed image comment." })
  );
  for (const path of sharedEntry.packagePaths) {
    const archivePath = `${root}/${path}`;
    const copy = text(files, archivePath);
    expect(copy).toContain(`Item ID: ${shared.id}`);
    const beforeFacts = copy.split("- Type:")[0] ?? "";
    expect(beforeFacts).toMatch(/^# Accessible breadcrumb\n\nSuperseded by:/u);
    expect(beforeFacts).toMatch(/Superseded by:.*Agent/u);
    expect(beforeFacts).toContain("Deprecated");
    expect(new Set(linkedFiles(beforeFacts, archivePath))).toEqual(
      new Set([directPath, successorPath])
    );
    const relationships = markdownSection(copy, "Relationships");
    expect(relationships.match(/Superseded by:/gu)).toHaveLength(2);
    expect(relationships.trim().split("\n")).toHaveLength(2);
    expect(relationships).toMatch(/Superseded by:.*Agent/u);
    expect(new Set(linkedFiles(relationships, archivePath))).toEqual(
      new Set([directPath, successorPath])
    );
    const regionComments = markdownSection(copy, "Region comments");
    const groups = regionComments
      .split("\n### ")
      .filter((group) => group.trim() !== "");
    expect(groups).toHaveLength(2);
    const desktop =
      groups.find((group) => group.includes("Desktop focus.")) ?? "";
    const mobile =
      groups.find((group) => group.includes("Mobile focus.")) ?? "";
    expect(desktop).toContain("preview.gif");
    expect(desktop).toContain(desktopAsset.path);
    expect(desktop).toContain("Left: 10%, Top: 20%, Width: 30%, Height: 40%");
    expect(desktop).toContain("\n  Comment: 1. Desktop focus.");
    expect(desktop).not.toMatch(/^\s*## Fake heading/mu);
    expect(linkedFiles(desktop.split("\n")[0] ?? "", archivePath)).toEqual([
      `${root}/${desktopAsset.path}`,
    ]);
    expect(desktop).not.toContain("[Fake link](https://example.test/fake)");
    expect(mobile).toContain("preview.gif");
    expect(mobile).toContain(mobileAsset.path);
    expect(mobile).toContain("Left: 25%, Top: 30%, Width: 30%, Height: 45%");
    expect(linkedFiles(mobile.split("\n")[0] ?? "", archivePath)).toEqual([
      `${root}/${mobileAsset.path}`,
    ]);
    expect(copy).not.toContain("Removed image comment.");
  }
  const index = text(files, `${root}/INDEX.md`);
  expect(index).toContain(shared.id);
  expect(index).toContain("Breadcrumbs/Accessible%20breadcrumb.md");
  expect(index).toContain("Tabs/Accessible%20breadcrumb.md");
  expect(index.split("\n").find((line) => line.includes(shared.id))).toContain(
    "Deprecated"
  );
  expect(
    text(files, `${root}/Breadcrumbs/README.md`)
      .split("\n")
      .find((line) => line.includes(shared.id))
  ).toContain("Deprecated");
  const relationshipNotice =
    "Relationships to Items outside this package are not listed.";
  expect(index).toContain(relationshipNotice);
  expect(text(files, `${root}/README.md`)).toContain(relationshipNotice);
  expect(text(files, `${root}/README.md`)).toContain("Wayfinding patterns.");
  expect(text(files, directPath)).toContain("First copy");
  const unrelated = text(files, `${root}/Same title (2).md`);
  expect(unrelated).toContain("Second copy");
  expect(unrelated).toMatch(/^# Same title\n\nDeprecated\n/u);
  expect(unrelated).not.toContain("Superseded by");
  expect(unrelated).not.toMatch(/^## (?:Relationships|Region comments)$/mu);
  const paths = [...files.keys()];
  expect(paths.every((path) => path.startsWith(`${root}/`))).toBe(true);
  expect(paths.some((path) => path.includes(`Outside ${prefix}`))).toBe(false);
  for (const path of paths.filter((entry) => entry.endsWith(".md"))) {
    const markdown = text(files, path);
    for (const item of [outsideOnly, archived]) {
      expect(markdown).not.toContain(item.id);
      expect(markdown).not.toContain(item.title);
    }
  }

  await includeArchived.press("Space");
  await expect(includeArchived).toBeChecked();
  await expect(dialog).toContainText(`5 Items in Navigation ${prefix}`);
  const archiveDownload = await downloadPackage(page, dialog);
  await archiveDownload.saveAs(testInfo.outputPath("with-archived.zip"));
  const withArchive = await readPackage(archiveDownload);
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
  const archivedPath = `${root}/Tabs/Archived tab ${prefix}.md`;
  const archivedMarkdown = text(withArchive, archivedPath);
  expect(archivedMarkdown).toContain("Lifecycle: archived");
  const sourceOf = markdownSection(archivedMarkdown, "Relationships");
  expect(sourceOf).toContain("Source of:");
  expect(linkedFiles(sourceOf, archivedPath)).toEqual([canonical]);
  const relationshipsWithArchive = markdownSection(
    text(withArchive, canonical),
    "Relationships"
  );
  expect(relationshipsWithArchive).toContain("Derived from:");
  expect(linkedFiles(relationshipsWithArchive, canonical)).toContain(
    archivedPath
  );
  expect(text(withArchive, `${root}/README.md`)).toContain(relationshipNotice);
  expect(text(withArchive, `${root}/INDEX.md`)).toContain(relationshipNotice);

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
    const partialItem = partialManifest.items.find(
      ({ id }) => id === shared.id
    );
    const missing = partialManifest.assets.find(
      ({ id }) => id === partialItem?.content.doc.content[0]?.attrs?.assetId
    );
    expect(partialManifest.missingAssets).toEqual([
      { id: missing?.id, path: missing?.path, filename: "preview.gif" },
    ]);
    expect(partial.has(`${root}/${missing?.path}`)).toBe(false);
    expect(text(partial, `${root}/README.md`)).toContain("## Missing files");
    expect(text(partial, `${root}/README.md`)).toContain("preview.gif");
    expect(
      markdownSection(text(partial, canonical), "Region comments")
    ).toContain("Desktop focus.");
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
}, testInfo) => {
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
  const sourceUrl = `https://example.test/forms/${prefix}`;
  const sourceProject = "Forms prototype\n## Fake source heading";
  const sourceDocument = "[Fake source link](https://example.test/fake)";
  const inline = await owner.items.capture({
    title: "Inline errors",
    collectionIds: [validation.id, otherSpace.id],
    sources: [
      {
        url: sourceUrl,
        project: sourceProject,
        commit: "abc123",
        document: sourceDocument,
      },
      { document: "Additional design record by owner@example.test" },
    ],
    content: { kind: "text", text: "Show errors next to fields." },
  });
  const previousEvidence = {
    scope: "Original form",
    version: "1.0",
    conditions: "Desktop defaults",
    date: "2026-01-01",
    notes: "Older keyboard checks.",
  };
  const currentEvidence = {
    scope: "Inline validation",
    version: "2.0",
    conditions: "Mobile and keyboard",
    date: "2026-01-02",
    notes: "Repeat when the field changes.\n## Fake verification heading",
  };
  const overviewDetail = await owner.items.detail({ id: overview.id });
  const verifiedOverview = await owner.items.setValidity({
    id: overview.id,
    revision: overviewDetail.revision,
    validity: "verified",
    evidence: previousEvidence,
  });
  await owner.items.setValidity({
    id: overview.id,
    revision: verifiedOverview.revision,
    validity: "needs-reverification",
  });
  const inlineDetail = await owner.items.detail({ id: inline.id });
  const originalInline = await owner.items.setValidity({
    id: inline.id,
    revision: inlineDetail.revision,
    validity: "verified",
    evidence: previousEvidence,
  });
  await owner.items.setValidity({
    id: inline.id,
    revision: originalInline.revision,
    validity: "verified",
    evidence: currentEvidence,
  });

  await owner.items.addRelationship({
    sourceItemId: inline.id,
    targetItemId: overview.id,
    type: "supersedes",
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
  await download.saveAs(testInfo.outputPath("verification-package.zip"));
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

  const inlineMarkdown = text(
    files,
    `${root}/Forms/Validation/Inline errors.md`
  );
  const sources = markdownSection(inlineMarkdown, "Sources");
  expect(sources).toContain(`URL: \`${sourceUrl}\``);
  expect(inlineMarkdown.split(sourceUrl)).toHaveLength(2);
  expect(sources).toContain("`owner@example.test`");
  expect(sources.split("\n").find((line) => line.includes(sourceUrl))).toEqual(
    expect.stringContaining("Commit: abc123")
  );
  expect(sources).toContain("Forms prototype");
  expect(sources).toContain("Fake source heading");
  expect(sources).toContain("Commit: abc123");
  expect(sources).toContain("Fake source link");
  expect(sources).toContain("Additional design record");
  expect(inlineMarkdown).not.toContain(sourceDocument);
  expect(inlineMarkdown).not.toMatch(/^\s*## Fake source heading/mu);
  const current = markdownSection(inlineMarkdown, "Verification");
  expect(current).toContain("Scope: Inline validation");
  expect(current).toContain("Version: 2.0");
  expect(current).toContain("Conditions: Mobile and keyboard");
  expect(current.replaceAll("\\-", "-")).toContain("Date: 2026-01-02");
  expect(current).toContain("Notes: Repeat when the field changes.");
  expect(current).toContain("Origin: User");
  expect(current).not.toContain(previousEvidence.scope);
  expect(inlineMarkdown).not.toMatch(/^\s*## Fake verification heading/mu);
  const retirement = manifest.verifications.find(
    ({ itemId, retiredAt }) => itemId === inline.id && retiredAt !== null
  )?.retiredAt;
  expect(retirement).toBeTruthy();
  const history = markdownSection(inlineMarkdown, "Verification history");
  expect(history).toContain("Scope: Original form");
  expect(history).toContain("Older keyboard checks.");
  expect(history.replaceAll("\\-", "-")).toContain(
    `Moved to history: ${retirement?.slice(0, 10)}`
  );
  expect(history).not.toContain(currentEvidence.scope);
  const needsReverification = text(files, `${root}/Pattern overview.md`);
  const overviewNotices = needsReverification.split("- Lifecycle:")[0] ?? "";
  expect(overviewNotices).toContain("Superseded by:");
  expect(overviewNotices).not.toContain("Deprecated");
  expect(needsReverification).toContain("Validity: Needs reverification");
  expect(needsReverification).not.toContain("Validity: Verified");
  expect(needsReverification).not.toMatch(/^## (?:Verification|Sources)$/mu);
  expect(
    markdownSection(needsReverification, "Verification history")
  ).toContain(previousEvidence.scope);

  const again = await readPackage(await downloadPackage(page, dialog));
  expect([...again.keys()]).toEqual([...files.keys()]);
  for (const path of files.keys()) {
    if (path.endsWith(".md")) {
      expect(text(again, path)).toBe(text(files, path));
    }
  }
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
