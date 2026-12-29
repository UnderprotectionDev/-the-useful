import { expect, test } from "bun:test";

import { captureInput, captureRequest } from "@/features/items/schemas";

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
