import { expect, test } from "bun:test";

import { captureRequest } from "@/features/items/capture-request";
import { captureInput } from "@/features/items/schemas";

test("capture accepts a formatted Content document with a referenced original file", () => {
  const assetId = "7e5c6aa4-922e-44e4-b0fb-ef2f3a34efc0";
  const document = {
    version: 1,
    doc: {
      type: "doc",
      content: [
        {
          type: "heading",
          attrs: { level: 2 },
          content: [
            { type: "text", text: "Example", marks: [{ type: "bold" }] },
          ],
        },
        {
          type: "file",
          attrs: {
            assetId,
            filename: "example.txt",
            size: 5,
            mediaType: "text/plain",
          },
        },
      ],
    },
  };
  expect(
    captureInput.safeParse({
      title: "Example",
      collectionIds: [],
      content: {
        document,
        files: [{ assetId, file: new File(["hello"], "example.txt") }],
      },
    }).success
  ).toBe(true);
});

test("capture does not publish an empty Content document", () => {
  expect(
    captureInput.safeParse({
      title: "No content",
      collectionIds: [],
      content: {
        document: {
          version: 1,
          doc: { type: "doc", content: [{ type: "paragraph" }] },
        },
        files: [],
      },
    }).success
  ).toBe(false);
});

test("capture limits meaningful top-level Content entries while allowing empty editing paragraphs", () => {
  const paragraph = {
    type: "paragraph",
    content: [{ type: "text", text: "Example" }],
  };
  const capture = (count: number) =>
    captureInput.safeParse({
      title: "Example",
      collectionIds: [],
      content: {
        document: {
          version: 1,
          doc: {
            type: "doc",
            content: [
              ...Array.from({ length: count }, () => paragraph),
              { type: "paragraph" },
            ],
          },
        },
        files: [],
      },
    }).success;
  expect(capture(20)).toBe(true);
  expect(capture(21)).toBe(false);
});

const request = (content: unknown, templateSourceItemId?: string) =>
  captureRequest.safeParse({
    title: "Example",
    collectionIds: [],
    templateSourceItemId,
    content,
  }).success;

test("only a document created from a template exceeds the Content entry limit", () => {
  const templateId = "7e5c6aa4-922e-44e4-b0fb-ef2f3a34efc0";
  const document = {
    document: {
      version: 1,
      doc: {
        type: "doc",
        content: Array.from({ length: 21 }, () => ({
          type: "paragraph",
          content: [{ type: "text", text: "Example" }],
        })),
      },
    },
    files: [],
  };
  const entries = Array.from({ length: 21 }, () => ({
    kind: "text",
    text: "Example",
  }));
  expect(request(document, templateId)).toBe(true);
  expect(request(document)).toBe(false);
  expect(request(document, "not-an-id")).toBe(false);
  expect(request(entries, templateId)).toBe(false);
});

const content = (...nodes: unknown[]) => ({
  document: { version: 1, doc: { type: "doc", content: nodes } },
  files: [],
});
const accepts = (fields: object) =>
  captureRequest.safeParse({ title: "Example", collectionIds: [], ...fields })
    .success;
const attachment = (assetId: string) => ({
  type: "file",
  attrs: { assetId, filename: "a.txt", size: 1, mediaType: "text/plain" },
});

test("only a template request references stored files and inherited links", () => {
  const id = "7e5c6aa4-922e-44e4-b0fb-ef2f3a34efc0";
  const link = { type: "linkBlock", attrs: { url: "https://example.com" } };
  const template = { templateSourceItemId: id };
  const file = content(attachment(id));
  expect(accepts({ ...template, content: file })).toBe(true);
  expect(accepts({ content: file })).toBe(false);
  expect(accepts({ derivedFromItemId: id, content: file })).toBe(false);
  // An upload that no attachment uses is still refused.
  expect(
    accepts({
      ...template,
      content: {
        ...content(link),
        files: [{ assetId: id, file: new File(["a"], "a.txt") }],
      },
    })
  ).toBe(false);

  // Positions count link blocks at any depth, not other blocks.
  const links = content(
    { type: "paragraph" },
    { type: "blockquote", content: [link] },
    link
  );
  const inherits = (...inheritedLinkIndexes: number[]) =>
    accepts({ ...template, content: links, inheritedLinkIndexes });
  expect(inherits(0, 1)).toBe(true);
  expect(inherits(2)).toBe(false);
  expect(inherits(-1)).toBe(false);
  expect(inherits(0.5)).toBe(false);
  expect(inherits(0, 0)).toBe(false);
  expect(accepts({ content: links, inheritedLinkIndexes: [0] })).toBe(false);
  expect(
    accepts({
      ...template,
      content: { kind: "link", url: "https://example.com" },
      inheritedLinkIndexes: [0],
    })
  ).toBe(false);
});

const upload = (count: number) => {
  const files = Array.from({ length: count }, () => ({
    assetId: crypto.randomUUID(),
    file: new File(["a"], "a.txt"),
  }));
  return accepts({
    templateSourceItemId: crypto.randomUUID(),
    content: {
      ...content(
        attachment(crypto.randomUUID()),
        ...files.map(({ assetId }) => attachment(assetId))
      ),
      files,
    },
  });
};

test("new files keep their count limit beside inherited template files", () => {
  expect(upload(20)).toBe(true);
  expect(upload(21)).toBe(false);
});

test("an Item is created from either a template or a derived Item", () => {
  const id = "7e5c6aa4-922e-44e4-b0fb-ef2f3a34efc0";
  const text = { content: { kind: "text", text: "Example" } };
  expect(accepts({ ...text, templateSourceItemId: id })).toBe(true);
  expect(accepts({ ...text, derivedFromItemId: id })).toBe(true);
  expect(
    accepts({ ...text, templateSourceItemId: id, derivedFromItemId: id })
  ).toBe(false);
});
