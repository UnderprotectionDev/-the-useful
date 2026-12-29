import { readFile } from "node:fs/promises";

import { AxeBuilder } from "@axe-core/playwright";
import { expect } from "@playwright/test";
import {
  TextWriter,
  Uint8ArrayReader,
  Uint8ArrayWriter,
  ZipReader,
} from "@zip.js/zip.js";
import type { Entry } from "@zip.js/zip.js";
import { z } from "zod";

import { test } from "./fixtures/browser";
import { ownerClient } from "./fixtures/owner-client";

const manifestShape = z.looseObject({
  items: z.array(
    z.looseObject({
      id: z.uuid(),
      markdownPath: z.string(),
      staticPreviewAssetIds: z.array(z.uuid()),
      content: z.object({
        doc: z.object({
          content: z.array(
            z.looseObject({
              attrs: z.looseObject({ assetId: z.uuid().optional() }).optional(),
            })
          ),
        }),
      }),
    })
  ),
  assets: z.array(z.looseObject({ id: z.uuid(), path: z.string() })),
  missingAssets: z.array(
    z.object({ id: z.uuid(), path: z.string(), filename: z.string() })
  ),
  regionComments: z.array(z.looseObject({ id: z.uuid(), assetId: z.uuid() })),
});
const requireFile = (entries: Entry[], path: string) => {
  const entry = entries.find(({ filename }) => filename === path);
  if (!entry || entry.directory) {
    throw new Error(`Missing ZIP file ${path}`);
  }
  return entry;
};

test("Library export requires an owner session", async ({ request }) => {
  const response = await request.get("/api/export");
  expect(response.status()).toBe(401);
  expect(response.headers()["cache-control"]).toBe("private, no-store");
});

test("owner downloads a portable Library from Settings and can retry an interrupted export", async ({
  page,
  context,
  baseURL,
}, testInfo) => {
  test.skip(
    process.env.PRIVATE_ACCESS_TEST_DATABASE !== "1",
    "Requires the isolated owner fixture"
  );
  const owner = await ownerClient(context, baseURL);
  const prefix = crypto.randomUUID();
  const collections = await owner.collections.list();
  const space = collections.find(
    ({ name, parentId }) => name === "AI & Workflows" && parentId === null
  );
  if (!space) {
    throw new Error("Missing initial Space");
  }
  const collection = await owner.collections.create({
    parentId: space.id,
    name: `Export Collection ${prefix}`,
  });
  await owner.collections.updateGuidance({
    id: collection.id,
    revision: 0,
    purpose: "",
    notes: "",
    description: "Portable Collection description.",
  });

  const imageBytes = Buffer.from(
    "R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7",
    "base64"
  );
  const image = new File([imageBytes], "preview.gif", { type: "image/gif" });
  const previousImage = new File([imageBytes], "previous.gif", {
    type: "image/gif",
  });
  const sourceText =
    "---\r\nname: example\r\ndescription: A sample Skill\r\n---\r\nOriginal lines.\r\n";
  const skill = new File([sourceText], "SKILL.md", { type: "text/plain" });
  const uploads = [image, skill, previousImage].map((file) => ({
    assetId: crypto.randomUUID(),
    file,
  }));
  const component = await owner.items.capture({
    title: `Export component ${prefix}`,
    itemType: "Reusable Part",
    collectionIds: [space.id, collection.id],
    notes: "Personal export notes.",
    stance: "preference",
    tags: ["portable"],
    sources: [
      {
        url: `https://example.test/demo/${prefix}`,
        project: "Private source project",
        commit: "abc123",
        document: "Sample screen",
      },
      { document: "Second Source without a URL" },
    ],
    content: {
      document: {
        version: 1,
        doc: {
          type: "doc",
          content: uploads.map(({ assetId, file }) => ({
            type: file === skill ? "file" : "image",
            attrs: {
              assetId,
              filename: file.name,
              mediaType: file.type,
              size: file.size,
              relativePath: `library/${file.name}`,
            },
          })),
        },
      },
      files: uploads,
    },
  });
  const notesDocument = {
    version: 1,
    doc: {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            { type: "text", text: "Read", marks: [{ type: "bold" }] },
            { type: "text", text: " " },
            {
              type: "text",
              text: "the guide",
              marks: [
                { type: "link", attrs: { href: "https://example.test/guide" } },
              ],
            },
          ],
        },
      ],
    },
  } satisfies NonNullable<
    Parameters<typeof owner.collections.updateGuidance>[0]["notesDocument"]
  >;
  await owner.collections.updateGuidance({
    id: collection.id,
    revision: 1,
    purpose: "",
    description: "Portable Collection description.",
    notes: "",
    notesDocument,
    noteItemIds: [component.id],
  });
  await owner.collections.setPinned({ id: collection.id, pinned: true });
  await owner.items.setPinned({ id: component.id, pinned: true });
  const captured = await owner.items.detail({ id: component.id });
  const [imageNode, , previousImageNode] = captured.content.doc.content;
  if (imageNode?.type !== "image" || previousImageNode?.type !== "image") {
    throw new Error("Missing captured assets");
  }
  const previousComment = await owner.items.saveRegionComment({
    itemId: component.id,
    assetId: previousImageNode.attrs.assetId,
    revision: captured.revision,
    text: "Earlier preview feedback.",
    region: { x: 0.2, y: 0.2, width: 0.5, height: 0.5 },
  });
  const { revision } = await owner.items.detail({ id: component.id });
  const prepared = await owner.items.update({
    id: component.id,
    revision,
    description: "An example fence:\n```\n<example>",
    usage: "Use the sample in the Library layout.",
    maturity: "reviewed",
    compatibility: "React 19",
    content: {
      document: {
        ...captured.content,
        doc: {
          ...captured.content.doc,
          content: captured.content.doc.content.slice(0, 2),
        },
      },
      files: [],
    },
  });
  const verified = await owner.items.setValidity({
    id: component.id,
    revision: prepared.revision,
    validity: "verified",
    evidence: {
      scope: "Collapsed layout",
      version: "1.0",
      conditions: "Desktop",
      date: "2026-12-01",
      notes: "Keyboard verification.",
    },
  });
  const comment = await owner.items.saveRegionComment({
    itemId: component.id,
    assetId: imageNode.attrs.assetId,
    revision: verified.revision,
    text: "Look here.",
    region: { x: 0.1, y: 0.1, width: 0.5, height: 0.5 },
  });

  const template = await owner.items.capture({
    title: `Export template ${prefix}`,
    itemType: "Reusable Part",
    collectionIds: [collection.id],
    content: {
      kind: "text",
      text: "A portable note for {{audience:developers}}.",
    },
  });
  await owner.items.addRelationship({
    sourceItemId: component.id,
    targetItemId: template.id,
    type: "derived from",
  });
  await owner.items.archive({ id: template.id });
  const trashed = await owner.items.capture({
    title: `Export Trash ${prefix}`,
    collectionIds: [collection.id],
    content: {
      kind: "file",
      relativePath: "library/SKILL.md",
      file: new File(["different bytes"], "SKILL.md"),
    },
  });
  await owner.items.archive({ id: trashed.id });
  await owner.items.trash({ id: trashed.id });
  const deleted = await owner.items.capture({
    title: `Permanent deletion ${prefix}`,
    collectionIds: [collection.id],
    content: { kind: "text", text: "This Item was permanently deleted." },
  });
  await owner.items.trash({ id: deleted.id });
  await owner.items.deletePermanently({ id: deleted.id, confirmed: true });

  await page.goto("/");
  await expect(
    page
      .getByRole("navigation", { name: "Library navigation" })
      .getByRole("button", { name: "New Item", exact: true })
  ).toBeEnabled({
    timeout: 15_000,
  });
  await page
    .getByRole("button", { name: "Account", exact: true })
    .press("Enter");
  await page.getByRole("menuitem", { name: "Settings" }).press("Enter");
  await expect(
    page.getByRole("heading", { name: "Export Library" })
  ).toBeFocused();
  await expect(
    page.getByRole("link", { name: "Close Settings page" })
  ).toBeVisible();
  const contents = page.getByRole("region", { name: "In the ZIP" });
  await expect(
    contents.getByRole("list", { name: "Spaces and files" })
  ).toContainText(space.name);
  await expect(
    contents.getByRole("list", { name: "Item states" })
  ).toContainText("Archived");
  const accessibility = await new AxeBuilder({ page }).analyze();
  expect(accessibility.violations).toEqual([]);

  const storageFailure = new URL("/__test_fail_get", process.env.S3_ENDPOINT);
  storageFailure.searchParams.set("assetId", imageNode.attrs.assetId);
  const downloads: string[] = [];
  page.on("download", (download) => {
    downloads.push(download.suggestedFilename());
  });
  const toggle = await fetch(storageFailure, { method: "PUT" });
  expect(toggle.ok).toBe(true);
  try {
    await page.getByRole("button", { name: "Export Library" }).press("Enter");
    await expect(page.getByRole("alert")).toContainText(
      "Unable to download the Library export."
    );
    expect(downloads).toEqual([]);
  } finally {
    await fetch(storageFailure, { method: "DELETE" });
  }
  const interrupted = new URL("/__test_interrupt_get", storageFailure);
  interrupted.search = storageFailure.search;
  const interrupt = await fetch(interrupted, { method: "PUT" });
  expect(interrupt.ok).toBe(true);
  try {
    await page.getByRole("button", { name: "Retry" }).press("Enter");
    await expect(page.getByRole("alert")).toContainText(
      "Unable to download the Library export."
    );
    expect(downloads).toEqual([]);
  } finally {
    await fetch(interrupted, { method: "DELETE" });
  }

  const failedHead = new URL("/__test_fail_head", storageFailure);
  failedHead.search = storageFailure.search;
  const rejectHead = await fetch(failedHead, { method: "PUT" });
  expect(rejectHead.ok).toBe(true);
  const download = await (async () => {
    try {
      const pending = page.waitForEvent("download");
      await page.getByRole("button", { name: "Retry" }).press("Enter");
      return await pending;
    } finally {
      await fetch(failedHead, { method: "DELETE" });
    }
  })();
  expect(download.suggestedFilename()).toBe("library-export.zip");
  expect(await download.failure()).toBeNull();
  await download.saveAs(testInfo.outputPath("library-export.zip"));
  const bytes = await readFile(await download.path());
  const zip = new ZipReader(new Uint8ArrayReader(bytes));
  try {
    const entries = await zip.getEntries();
    const raw = await requireFile(entries, "manifest.json").getData(
      new TextWriter()
    );
    const manifest = manifestShape.parse(JSON.parse(raw));
    expect(manifest).toMatchObject({
      version: 1,
      collections: expect.arrayContaining([
        expect.objectContaining({
          id: collection.id,
          parentId: space.id,
          description: "Portable Collection description.",
          notesDocument,
          noteItemIds: [component.id],
          createdAt: expect.any(String),
          pinned: true,
        }),
      ]),
      memberships: expect.arrayContaining([
        { collectionId: collection.id, itemId: component.id },
        { collectionId: space.id, itemId: component.id },
        { collectionId: collection.id, itemId: trashed.id },
      ]),
      relationships: expect.arrayContaining([
        expect.objectContaining({
          sourceItemId: component.id,
          targetItemId: template.id,
          type: "derived from",
        }),
      ]),
      sources: expect.arrayContaining([
        expect.objectContaining({
          itemId: component.id,
          url: `https://example.test/demo/${prefix}`,
        }),
      ]),
      verifications: expect.arrayContaining([
        expect.objectContaining({
          itemId: component.id,
          date: "2026-12-01",
          notes: "Keyboard verification.",
        }),
      ]),
      items: expect.arrayContaining([
        expect.objectContaining({
          id: component.id,
          origin: "user",
          notes: "Personal export notes.",
          tags: ["portable"],
          stance: "preference",
          maturity: "reviewed",
          validity: "verified",
          pinned: true,
          reviewedAt: expect.any(String),
          agentEditLocked: true,
          usage: "Use the sample in the Library layout.",
          compatibility: "React 19",
          createdAt: captured.createdAt,
          updatedAt: expect.any(String),
        }),
        expect.objectContaining({
          id: template.id,
          lifecycle: "archived",
          templates: [
            {
              blockIndex: null,
              source: "A portable note for {{audience:developers}}.",
              variables: [{ name: "audience", defaultValue: "developers" }],
            },
          ],
        }),
        expect.objectContaining({
          id: trashed.id,
          lifecycle: "trashed",
          previousLifecycle: "archived",
        }),
      ]),
    });
    expect(raw).not.toContain(deleted.id);
    expect(raw).not.toContain(imageNode.attrs.assetId);
    expect(raw).not.toContain("storageId");
    expect(raw).not.toContain("Another user's Item");
    const exported = manifest.items.find(({ id }) => id === component.id);
    const archived = manifest.items.find(({ id }) => id === template.id);
    const inTrash = manifest.items.find(({ id }) => id === trashed.id);
    const previewId = exported?.staticPreviewAssetIds[0];
    const skillId = exported?.content.doc.content[1]?.attrs?.assetId;
    const trashId = inTrash?.content.doc.content[0]?.attrs?.assetId;
    const previewFile = manifest.assets.find(({ id }) => id === previewId);
    const skillFile = manifest.assets.find(({ id }) => id === skillId);
    const trashFile = manifest.assets.find(({ id }) => id === trashId);
    const previousId = manifest.regionComments.find(
      ({ id }) => id === previousComment.id
    )?.assetId;
    const previousFile = manifest.assets.find(({ id }) => id === previousId);
    if (
      !(
        exported &&
        archived &&
        previewFile &&
        skillFile &&
        trashFile &&
        previousFile
      )
    ) {
      throw new Error("Unresolved Item or asset reference");
    }
    expect(exported).toMatchObject({
      content: {
        doc: {
          content: [
            {
              attrs: {
                assetId: previewFile.id,
                relativePath: "library/preview.gif",
              },
            },
            {
              attrs: {
                assetId: skillFile.id,
                relativePath: "library/SKILL.md",
              },
            },
          ],
        },
      },
      skill: { entryAssetId: skillFile.id, entryPath: "library/SKILL.md" },
    });
    expect(manifest.regionComments).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          ...comment,
          itemId: component.id,
          assetId: previewFile.id,
        }),
        expect.objectContaining({
          ...previousComment,
          itemId: component.id,
          assetId: previousFile.id,
        }),
      ])
    );
    expect(skillFile.path).not.toBe(trashFile.path);
    expect(
      await requireFile(entries, previewFile.path).getData(
        new Uint8ArrayWriter()
      )
    ).toEqual(new Uint8Array(imageBytes));
    expect(
      await requireFile(entries, previousFile.path).getData(
        new Uint8ArrayWriter()
      )
    ).toEqual(new Uint8Array(imageBytes));
    expect(
      await requireFile(entries, skillFile.path).getData(new Uint8ArrayWriter())
    ).toEqual(new TextEncoder().encode(sourceText));
    expect(
      await requireFile(entries, trashFile.path).getData(new Uint8ArrayWriter())
    ).toEqual(new TextEncoder().encode("different bytes"));
    const markdown = await requireFile(entries, exported.markdownPath).getData(
      new TextWriter()
    );
    const collectionTitle = `Export Collection ${prefix}`;
    const escapedPrefix = prefix.replaceAll("-", "\\-");
    const encodedSpace = encodeURIComponent(space.name);
    const spaceLink = `[AI \\& Workflows](../collections/${encodedSpace}.md)`;
    const childLink = `[Export Collection ${escapedPrefix}](../collections/${encodedSpace}/${encodeURIComponent(collectionTitle)}.md)`;
    const collectionLinks = [
      { id: space.id, markdown: spaceLink },
      { id: collection.id, markdown: childLink },
    ]
      // oxlint-disable-next-line unicorn/no-array-sort -- Sort only these two fixture links.
      .sort((left, right) => left.id.localeCompare(right.id))
      .map(({ markdown: entry }) => entry)
      .join(", ");
    expect(markdown).toBe(
      [
        `# Export component ${escapedPrefix}`,
        "",
        "- Type: Reusable Part",
        "- Tags: portable",
        "- Stance: Preference",
        "- Validity: Verified",
        "- Lifecycle: active",
        `- Saved: ${captured.createdAt.slice(0, 10)}`,
        `- Source: <https://example.test/demo/${prefix}>`,
        `- Collections: ${collectionLinks}`,
        "",
        "## Description",
        "",
        "An example fence:",
        "\\`\\`\\`",
        "\\<example\\>",
        "",
        "## Content",
        "",
        `![library/preview.gif](../${previewFile.path})`,
        "",
        `[library/SKILL.md](../${skillFile.path})`,
        "",
        "## Usage",
        "",
        "Use the sample in the Library layout.",
        "",
        "## Compatibility",
        "",
        "React 19",
        "",
        "## Notes",
        "",
        "Personal export notes.",
        "",
      ].join("\n")
    );
    const templateMarkdown = await requireFile(
      entries,
      archived.markdownPath
    ).getData(new TextWriter());
    expect(templateMarkdown).toContain("A portable note for");
    // Files carry the names the Library uses, a Collection under its parent.
    expect(exported.markdownPath).toBe(`items/Export component ${prefix}.md`);
    const collectionMarkdown = await requireFile(
      entries,
      `collections/${space.name}/Export Collection ${prefix}.md`
    ).getData(new TextWriter());
    expect(collectionMarkdown).toContain(
      `](../../items/${encodeURIComponent(`Export component ${prefix}`)}.md)`
    );
    expect(collectionMarkdown).toContain("Portable Collection description.");
    expect(collectionMarkdown).toContain("**Read**");
    expect(collectionMarkdown).toContain(
      "[the guide](https://example.test/guide)"
    );
    expect(manifest.missingAssets).toEqual([]);
  } finally {
    await zip.close();
  }
});

test("Library export lists a missing original and aborts on a checksum mismatch", async ({
  context,
  baseURL,
}) => {
  test.skip(
    process.env.PRIVATE_ACCESS_TEST_DATABASE !== "1",
    "Requires the isolated owner fixture"
  );
  const owner = await ownerClient(context, baseURL);
  const original = "Bytes for the missing original.";
  const captured = await owner.items.capture({
    title: "Library missing file fixture",
    content: { kind: "file", file: new File([original], "missing.txt") },
    collectionIds: [],
  });
  const detail = await owner.items.detail({ id: captured.id });
  const [reference] = detail.content.doc.content;
  if (reference?.type !== "file") {
    throw new Error("Missing fixture file");
  }
  const storageObject = new URL(
    `/${process.env.S3_BUCKET}/${reference.attrs.assetId}`,
    process.env.S3_ENDPOINT
  );
  try {
    const corrupted = await fetch(storageObject, {
      method: "PUT",
      body: original.replace("Bytes", "Wrong"),
    });
    expect(corrupted.ok).toBe(true);
    // The download breaks off; the development server can answer 500 instead.
    const downloaded = async () => {
      try {
        const response = await context.request.get("/api/export");
        return response.ok();
      } catch {
        return false;
      }
    };
    expect(await downloaded()).toBe(false);

    const deletedObject = await fetch(storageObject, { method: "DELETE" });
    expect(deletedObject.ok).toBe(true);
    const response = await context.request.get("/api/export");
    expect(response.status()).toBe(200);
    const zip = new ZipReader(new Uint8ArrayReader(await response.body()));
    try {
      const entries = await zip.getEntries();
      const manifest = manifestShape.parse(
        JSON.parse(
          await requireFile(entries, "manifest.json").getData(new TextWriter())
        )
      );
      const exported = manifest.items.find(({ id }) => id === captured.id);
      const assetId = exported?.content.doc.content[0]?.attrs?.assetId;
      const asset = manifest.assets.find(({ id }) => id === assetId);
      if (!(exported && asset)) {
        throw new Error("Missing archived file reference");
      }
      expect(manifest.missingAssets).toContainEqual({
        id: asset.id,
        path: asset.path,
        filename: "missing.txt",
      });
      expect(
        entries.find(({ filename }) => filename === asset.path)
      ).toBeUndefined();
      const readme = await requireFile(entries, "README.md").getData(
        new TextWriter()
      );
      expect(readme).toContain("## Missing files");
      expect(readme).toContain("missing.txt");
      expect(requireFile(entries, exported.markdownPath)).toBeDefined();
    } finally {
      await zip.close();
    }
  } finally {
    const restored = await fetch(storageObject, {
      method: "PUT",
      body: original,
    });
    expect(restored.ok).toBe(true);
  }
});
