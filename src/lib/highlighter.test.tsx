import { expect, test } from "bun:test";

import { loadCodeParser } from "./highlighter";

test("editor highlighting loads an aliased grammar and skips CR line endings", async () => {
  const parse = await loadCodeParser("TS");
  if (!parse) {
    throw new Error("Expected TypeScript parser");
  }
  const content = "const n = 42;\n";
  const decorated = parse({
    content,
    language: "TS",
    pos: 0,
    size: content.length + 2,
  });
  expect(Array.isArray(decorated) && decorated.length > 0).toBe(true);
  const original = "const n = 42;\r\n";
  expect(
    parse({
      content: original,
      language: "TS",
      pos: 0,
      size: original.length + 2,
    })
  ).toEqual([]);
  expect(await loadCodeParser("plain text")).toBeNull();
});
