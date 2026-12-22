import { getSchema } from "@tiptap/core";
import type { Node } from "@tiptap/pm/model";

import { contentExtensions } from "./extensions";
import { contentDocumentShape } from "./schema";
import type { ContentDocument, ContentNode } from "./schema";
import { assetReferences } from "./serialization";

export const contentSchema = getSchema(contentExtensions);
export const contentDocument = contentDocumentShape.refine(({ doc }) => {
  try {
    contentSchema.nodeFromJSON(doc).check();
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

export const sameContent = (before: ContentDocument, after: ContentDocument) =>
  contentSchema
    .nodeFromJSON(before.doc)
    .eq(contentSchema.nodeFromJSON(after.doc));

export const sameContentBlock = (before: ContentNode, after: ContentNode) =>
  contentSchema.nodeFromJSON(before).eq(contentSchema.nodeFromJSON(after));

// The owner can attest to prose corrections, including link text, not changed
// code, files or link targets.
const technicalNodes = (document: ContentDocument) => {
  const nodes: Node[] = [];
  contentSchema.nodeFromJSON(document.doc).descendants((node) => {
    if (
      ["codeBlock", "image", "file", "linkBlock"].includes(node.type.name) ||
      node.marks.some(({ type }) => type.name === "code")
    ) {
      nodes.push(node);
      return false;
    }
    if (node.marks.some(({ type }) => type.name === "link")) {
      // A placeholder keeps the marks, so only the link text is ignored.
      nodes.push(contentSchema.text("link", node.marks));
    }
    return true;
  });
  return nodes;
};

export const sameTechnicalContent = (
  before: ContentDocument,
  after: ContentDocument
) => {
  const previous = technicalNodes(before);
  const next = technicalNodes(after);
  return (
    previous.length === next.length &&
    previous.every((node, index) => {
      const candidate = next[index];
      return candidate !== undefined && node.eq(candidate);
    })
  );
};
