import { describe, expect, test } from "bun:test";

import type { ContentDocument } from "./schema";
import { sameTechnicalContent } from "./validation";

const linked = (text: string, href: string): ContentDocument => ({
  version: 1,
  doc: {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [
          { type: "text", text, marks: [{ type: "link", attrs: { href } }] },
        ],
      },
    ],
  },
});

describe("sameTechnicalContent", () => {
  const before = linked("Instalation guide", "https://example.test/v1");

  test("treats corrected link text as writing and a new target as technical", () => {
    expect(
      sameTechnicalContent(
        before,
        linked("Installation guide", "https://example.test/v1")
      )
    ).toBe(true);
    expect(
      sameTechnicalContent(
        before,
        linked("Instalation guide", "https://example.test/v2")
      )
    ).toBe(false);
  });
});
