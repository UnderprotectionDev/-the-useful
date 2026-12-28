import { expect, test } from "bun:test";

import { classifyText, deriveTitle } from "./draft";

test("one fenced code block is captured as its code and language", () => {
  const node = classifyText("```ts\nconst a = 1;\n\nrun(a);\n```\n");
  expect(node).toEqual({
    type: "codeBlock",
    attrs: { language: "ts" },
    content: [{ type: "text", text: "const a = 1;\n\nrun(a);" }],
  });
  expect(deriveTitle(node)).toBe("const a = 1;");
  expect(classifyText("~~~\r\nplain\r\n~~~")).toEqual({
    type: "codeBlock",
    attrs: { language: null },
    content: [{ type: "text", text: "plain" }],
  });
});

test("Markdown around or between fences is kept as it was pasted", () => {
  for (const text of [
    "```ts\nconst a = 1;\n```\nThen this.",
    "```ts\na\n```\n\n```ts\nb\n```",
    "```\n```",
    '```tsx title="src/app.tsx" {3}\nconst a = 1;\n```',
  ]) {
    expect(classifyText(text)).toEqual({
      type: "codeBlock",
      content: [{ type: "text", text }],
    });
  }
  expect(deriveTitle(classifyText("```ts\na\n```\n\n```ts\nb\n```"))).toBe("a");
});
