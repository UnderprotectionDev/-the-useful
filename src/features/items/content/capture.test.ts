import { expect, test } from "bun:test";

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
