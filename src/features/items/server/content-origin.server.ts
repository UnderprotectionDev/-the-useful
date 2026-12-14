import type {
  ContentDocument,
  ContentNode,
} from "@/features/items/content/schema";
import {
  sameContent,
  sameContentBlock,
} from "@/features/items/content/validation";

const sameContribution = (previous: ContentNode, next: ContentNode) => {
  if (previous.type === "file" || previous.type === "image") {
    return (
      (next.type === "file" || next.type === "image") &&
      previous.attrs.assetId === next.attrs.assetId
    );
  }
  return previous.type === next.type && sameContentBlock(previous, next);
};

export const reconcileAgentContent = (
  previous: ContentDocument,
  next: ContentDocument,
  attributed: number[]
) => {
  if (attributed.length === 0 || sameContent(previous, next)) {
    return [...attributed];
  }
  const agentBlocks = new Set(attributed);
  return next.doc.content.flatMap((node, index) => {
    const originalIndices = previous.doc.content.flatMap(
      (original, originalIndex) =>
        sameContribution(original, node) ? [originalIndex] : []
    );
    if (
      originalIndices.length === 0 ||
      originalIndices.some((originalIndex) => !agentBlocks.has(originalIndex))
    ) {
      return [];
    }
    // An extra identical block could belong to the Owner and has no stable
    // text identity. Preserve attribution only when the matches are unambiguous.
    const matches = next.doc.content.filter((candidate) =>
      sameContribution(node, candidate)
    );
    return matches.length <= originalIndices.length ? [index] : [];
  });
};
