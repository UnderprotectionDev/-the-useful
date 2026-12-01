import { expect, test } from "bun:test";

import { fromLegacyContent } from "./legacy";
import { assertAllowedAssetReferences } from "./validation";

test("a stored document can only reference assets prepared for its publication", () => {
  const id = "7e5c6aa4-922e-44e4-b0fb-ef2f3a34efc0";
  const document = fromLegacyContent([
    {
      kind: "file",
      assetId: id,
      filename: "notes.txt",
      mediaType: "text/plain",
      size: 5,
    },
  ]);
  expect(() => {
    assertAllowedAssetReferences(document, new Set([id]));
  }).not.toThrow();
  expect(() => {
    assertAllowedAssetReferences(document, new Set());
  }).toThrow("Unexpected Content asset");
});
