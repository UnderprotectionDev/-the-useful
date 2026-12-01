import { getSchema } from "@tiptap/core";

import { contentExtensions } from "./extensions";
import { contentDocumentShape } from "./schema";
import type { ContentDocument } from "./schema";
import { assetReferences } from "./serialization";

const schema = getSchema(contentExtensions);
export const contentDocument = contentDocumentShape.refine(({ doc }) => {
  try {
    schema.nodeFromJSON(doc).check();
    return true;
  } catch {
    return false;
  }
}, "Invalid Content document structure.");

export const assertAllowedAssetReferences = (
  document: ContentDocument,
  allowedIds: ReadonlySet<string>
) => {
  for (const { assetId } of assetReferences(document)) {
    if (!allowedIds.has(assetId)) {
      throw new Error("Unexpected Content asset");
    }
  }
};
