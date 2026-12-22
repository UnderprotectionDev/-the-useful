import { expect, test } from "bun:test";

import { fromLegacyContent } from "./legacy";
import { toMarkdown } from "./markdown";
import { assetReferences, originalText } from "./serialization";
import { contentDocument } from "./validation";

test("legacy content retains the exact text, code metadata, and explicit link order", () => {
  expect(
    fromLegacyContent([
      { kind: "text", text: "  Original\r\n" },
      {
        kind: "code",
        text: "\tconst n = 42;\r\n",
        language: "ts",
        filename: "example.ts",
        usage: "Example",
      },
      { kind: "link", url: "https://example.test/guide#section" },
    ])
  ).toEqual({
    version: 1,
    doc: {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [{ type: "text", text: "  Original\r\n" }],
        },
        {
          type: "codeBlock",
          attrs: { language: "ts", filename: "example.ts", usage: "Example" },
          content: [{ type: "text", text: "\tconst n = 42;\r\n" }],
        },
        {
          type: "linkBlock",
          attrs: { url: "https://example.test/guide#section" },
        },
      ],
    },
  });
});

test("the shared contract accepts rich formatting but rejects unknown attributes and invalid document structure", () => {
  const valid = {
    version: 1,
    doc: {
      type: "doc",
      content: [
        {
          type: "heading",
          attrs: { level: 2 },
          content: [{ type: "text", text: "Title", marks: [{ type: "bold" }] }],
        },
        {
          type: "bulletList",
          content: [
            {
              type: "listItem",
              content: [
                {
                  type: "paragraph",
                  content: [{ type: "text", text: "Example" }],
                },
              ],
            },
          ],
        },
      ],
    },
  };
  expect(contentDocument.safeParse(valid).success).toBe(true);
  expect(
    contentDocument.safeParse({
      version: 1,
      doc: {
        type: "doc",
        content: [{ type: "paragraph", attrs: { color: "blue" } }],
      },
    }).success
  ).toBe(false);
  expect(
    contentDocument.safeParse({
      version: 1,
      doc: { type: "doc", content: [{ type: "unknownBlock" }] },
    }).success
  ).toBe(false);
  expect(
    contentDocument.safeParse({
      version: 1,
      doc: {
        type: "doc",
        content: [
          {
            type: "file",
            attrs: {
              assetId: "pending-upload",
              filename: "notes.txt",
              mediaType: "text/plain",
              size: 5,
            },
          },
        ],
      },
    }).success
  ).toBe(false);
  expect(contentDocument.safeParse({ ...valid, version: 2 }).success).toBe(
    false
  );
  expect(
    contentDocument.safeParse({
      version: 1,
      doc: { type: "doc", content: [{ type: "heading", attrs: { level: 7 } }] },
    }).success
  ).toBe(false);
  expect(
    contentDocument.safeParse({
      version: 1,
      doc: {
        type: "doc",
        content: [{ type: "listItem", content: [{ type: "paragraph" }] }],
      },
    }).success
  ).toBe(false);
});

test("serialization keeps original whitespace and represents rich formatting and asset references", () => {
  const document = contentDocument.parse({
    version: 1,
    doc: {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [{ type: "text", text: "  Original\r\n" }],
        },
        {
          type: "codeBlock",
          attrs: { language: "ts" },
          content: [{ type: "text", text: "const n = `x`;\r\n" }],
        },
        {
          type: "paragraph",
          content: [
            { type: "text", text: "Important", marks: [{ type: "bold" }] },
          ],
        },
        {
          type: "file",
          attrs: {
            assetId: "7e5c6aa4-922e-44e4-b0fb-ef2f3a34efc0",
            filename: "notes.txt",
            mediaType: "text/plain",
            size: 5,
            relativePath: "docs/notes.txt",
          },
        },
      ],
    },
  });
  expect(originalText(document.doc)).toContain("  Original\r\n");
  expect(toMarkdown(document)).toContain("**Important**");
  expect(toMarkdown(document)).toContain("const n = `x`;\r\n");
  const fenced = fromLegacyContent([
    { kind: "code", text: "Example ``` fence", language: "text" },
  ]);
  expect(toMarkdown(fenced)).toBe("````text\nExample ``` fence\n````");
  expect(assetReferences(document)).toEqual([
    {
      assetId: "7e5c6aa4-922e-44e4-b0fb-ef2f3a34efc0",
      filename: "notes.txt",
      mediaType: "text/plain",
      size: 5,
      relativePath: "docs/notes.txt",
    },
  ]);
});

test("Markdown renderer keeps ordered starts, task checks, literal text and custom references", () => {
  const document = contentDocument.parse({
    version: 1,
    doc: {
      type: "doc",
      content: [
        {
          type: "orderedList",
          attrs: { start: 3 },
          content: [
            {
              type: "listItem",
              content: [
                {
                  type: "paragraph",
                  content: [{ type: "text", text: "Three" }],
                },
              ],
            },
            {
              type: "listItem",
              content: [
                {
                  type: "paragraph",
                  content: [{ type: "text", text: "Four" }],
                },
              ],
            },
          ],
        },
        {
          type: "taskList",
          content: [
            {
              type: "taskItem",
              attrs: { checked: true },
              content: [
                {
                  type: "paragraph",
                  content: [{ type: "text", text: "Done" }],
                },
              ],
            },
          ],
        },
        {
          type: "paragraph",
          content: [
            { type: "text", text: "A & B < C " },
            { type: "text", text: "a ` b", marks: [{ type: "code" }] },
          ],
        },
        { type: "linkBlock", attrs: { url: "https://example.test/guide" } },
        {
          type: "file",
          attrs: {
            assetId: "7e5c6aa4-922e-44e4-b0fb-ef2f3a34efc0",
            filename: "notes.txt",
            mediaType: "text/plain",
            size: 5,
          },
        },
      ],
    },
  });
  const markdown = toMarkdown(document);
  expect(markdown).toContain("3. Three\n4. Four");
  expect(markdown).toContain("- [x] Done");
  expect(markdown).toContain("A & B \\< C");
  expect(markdown).toContain("`` a ` b ``");
  expect(markdown).toContain("<https://example.test/guide>");
  expect(markdown).toContain(
    "[notes.txt](asset:7e5c6aa4-922e-44e4-b0fb-ef2f3a34efc0)"
  );
});

test("Markdown images retain their supplied alt text", () => {
  const assetId = "7e5c6aa4-922e-44e4-b0fb-ef2f3a34efc0";
  const document = contentDocument.parse({
    version: 1,
    doc: {
      type: "doc",
      content: [
        {
          type: "image",
          attrs: {
            assetId,
            filename: "guide.png",
            relativePath: "media/guide.png",
            mediaType: "image/png",
            size: 42,
            alt: "Menu [open]",
          },
        },
      ],
    },
  });
  expect(toMarkdown(document)).toBe(`![Menu \\[open\\]](asset:${assetId})`);
});

test("rich typography values are portable, strict and preserve original text", () => {
  const document = contentDocument.parse({
    version: 1,
    doc: {
      type: "doc",
      content: [
        {
          type: "heading",
          attrs: { level: 1, textAlign: "center" },
          content: [
            {
              type: "text",
              text: "Styled",
              marks: [
                { type: "underline" },
                {
                  type: "textStyle",
                  attrs: {
                    fontFamily: "serif",
                    fontSize: "24px",
                    color: "#1d4ed8",
                  },
                },
                { type: "highlight", attrs: { color: "#fef08a" } },
              ],
            },
          ],
        },
        { type: "horizontalRule" },
        {
          type: "paragraph",
          content: [{ type: "text", text: "Original text" }],
        },
      ],
    },
  });
  expect(originalText(document.doc)).toContain("Styled");
  expect(toMarkdown(document)).toContain("<mark>Styled</mark>");
  expect(toMarkdown(document)).not.toContain("==");
  expect(toMarkdown(document)).toContain("---");
  expect(
    contentDocument.safeParse({
      version: 1,
      doc: {
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [
              {
                type: "text",
                text: "Not a preset",
                marks: [{ type: "textStyle", attrs: { fontSize: "999px" } }],
              },
            ],
          },
        ],
      },
    }).success
  ).toBe(false);
});
