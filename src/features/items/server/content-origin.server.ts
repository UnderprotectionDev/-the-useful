import type { ContentDocument } from "@/features/items/content/schema";
import { sameContentBlock } from "@/features/items/content/validation";

export const reconcileAgentContent = (
  previous: {
    content: ContentDocument;
    agentContentBlocks: number[];
    agentAssetIds: string[];
  },
  next: ContentDocument
) => {
  const agentBlocks = new Set(previous.agentContentBlocks);
  const agentAssets = new Set(previous.agentAssetIds);
  const matched = new Set<number>();
  return next.doc.content.flatMap((node, index) => {
    if (node.type === "file" || node.type === "image") {
      return agentAssets.has(node.attrs.assetId) ? [index] : [];
    }
    // Blocks without IDs match in document order. Extra copies are Owner
    // edits and do not inherit attribution from already matched originals.
    const originalIndex = previous.content.doc.content.findIndex(
      (original, candidateIndex) =>
        !matched.has(candidateIndex) &&
        original.type === node.type &&
        sameContentBlock(original, node)
    );
    if (originalIndex === -1) {
      return [];
    }
    matched.add(originalIndex);
    return agentBlocks.has(originalIndex) ? [index] : [];
  });
};
