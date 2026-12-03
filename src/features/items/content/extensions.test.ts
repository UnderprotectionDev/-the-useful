import { afterAll, beforeAll, expect, test } from "bun:test";

import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { generateHTML, generateJSON } from "@tiptap/core";
import type { JSONContent } from "@tiptap/core";

import { contentExtensions } from "./extensions";

beforeAll(() => {
  GlobalRegistrator.register({
    settings: { enableJavaScriptEvaluation: false },
  });
});
afterAll(async () => {
  await GlobalRegistrator.unregister();
});

const styled: JSONContent = {
  type: "doc",
  content: [
    {
      type: "paragraph",
      attrs: { textAlign: null },
      content: [
        {
          type: "text",
          text: "blue",
          marks: [
            {
              type: "textStyle",
              attrs: { color: "#1d4ed8", fontFamily: null, fontSize: null },
            },
          ],
        },
        {
          type: "text",
          text: "marked",
          marks: [{ type: "highlight", attrs: { color: "#fef08a" } }],
        },
      ],
    },
  ],
};

test("rich text colours render the dark-theme ink but keep the stored value", () => {
  const html = generateHTML(styled, contentExtensions);
  expect(html).toContain('data-color="#1d4ed8"');
  expect(html).toContain("color: #60a5fa");
  expect(html).toContain("background-color: #fef08a; color: #151515");
  expect(generateJSON(html, contentExtensions)).toEqual(styled);
});

test("pasted Detail HTML restores stored colours from data-color", () => {
  const pasted = generateJSON(
    '<p><span data-color="#1d4ed8" style="color: rgb(96, 165, 250)">blue</span>' +
      '<mark data-color="#fef08a" style="background-color: rgb(254, 240, 138); color: #151515">marked</mark></p>',
    contentExtensions
  );
  expect(pasted).toEqual(styled);
});
