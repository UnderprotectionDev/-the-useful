import { expect, test } from "bun:test";

import { codeForHighlighting } from "./use-highlighted-code";

test("highlighting a line range keeps its preceding grammar context and empty lines", () => {
  const code = "/* start\ncontinued */\n\nconst value = 1;\n";
  expect(codeForHighlighting(code, 2)).toBe("/* start\ncontinued */");
  expect(codeForHighlighting(code, 3)).toBe("/* start\ncontinued */\n");
  expect(codeForHighlighting(code)).toBe(code.slice(0, -1));
  expect(codeForHighlighting(code, 6)).toBe(code.slice(0, -1));
  expect(codeForHighlighting(code, 0)).toBe("");
});
