import { expect, test } from "bun:test";

import { quickCopyBlocks } from "./quick-copy";
import type { ContentNode } from "./schema";

const copied = (content: ContentNode[], templated = false) =>
  quickCopyBlocks({ version: 1, doc: { type: "doc", content } }, templated).map(
    ({ text }) => text
  );
const paragraph = (text: string): ContentNode => ({
  type: "paragraph",
  content: [{ type: "text", text }],
});
const code = (text: string): ContentNode => ({
  type: "codeBlock",
  content: [{ type: "text", text }],
});

test("prose with several blocks is one copy target", () => {
  expect(
    copied([
      { type: "heading", attrs: { level: 1 }, content: [paragraph("Title")] },
      paragraph("Body"),
      {
        type: "bulletList",
        content: [{ type: "listItem", content: [paragraph("Point")] }],
      },
    ])
  ).toEqual(["Title\nBody\nPoint"]);
});

test("mixed Content keeps independent copy targets", () => {
  expect(copied([paragraph("Run"), code("bun test")])).toEqual([
    "Run",
    "bun test",
  ]);
});

test("text blocks around code stay separate and are told apart by their words", () => {
  const blocks = quickCopyBlocks({
    version: 1,
    doc: {
      type: "doc",
      content: [paragraph("Install"), code("bun i"), paragraph("Then run it")],
    },
  });
  expect(blocks.map(({ label, text }) => [label, text])).toEqual([
    ["“Install”", "Install"],
    ["code", "bun i"],
    ["“Then run it”", "Then run it"],
  ]);
});

test("only template variables of a Reusable Part block quick copy", () => {
  const jsx = '<p style={{ color: "red" }} />';
  expect(copied([code(jsx)])).toEqual([jsx]);
  expect(copied([paragraph("For {{audience:developers}}")], true)).toEqual([]);
  expect(copied([paragraph("Ship {{product name}}")], true)).toEqual([]);
});

test("a Reference or code block keeps Copy for text with variables", () => {
  expect(copied([paragraph("For {{audience}}")])).toEqual(["For {{audience}}"]);
  expect(copied([paragraph("Run"), code("echo {{name}}")], true)).toEqual([
    "Run",
    "echo {{name}}",
  ]);
});

const labels = (content: ContentNode[]) =>
  quickCopyBlocks({ version: 1, doc: { type: "doc", content } }).map(
    ({ label }) => label
  );

test("copy targets are numbered only among several of their kind", () => {
  expect(labels([paragraph("Run"), code("bun test")])).toEqual([
    "text",
    "code",
  ]);
  expect(labels([code("one"), paragraph("Then"), code("two")])).toEqual([
    "code 1",
    "text",
    "code 2",
  ]);
});
