import type { ContentDocument } from "./schema";
import { originalText } from "./serialization";

// Only a single original plain text or code block is unambiguous. Ignore the
// editor's empty paragraph scaffolding, not whitespace within actual blocks.
// Template expansion belongs to the later template workflow.
export const quickCopyText = ({ doc }: ContentDocument): string | undefined => {
  const blocks = doc.content.filter(
    (node) => node.type !== "paragraph" || Boolean(node.content?.length)
  );
  const [block] = blocks;
  if (blocks.length !== 1 || block === undefined) {
    return undefined;
  }
  if (
    block.type !== "codeBlock" &&
    (block.type !== "paragraph" ||
      block.content?.every(
        (node) => node.type === "text" && (node.marks?.length ?? 0) === 0
      ) !== true)
  ) {
    return undefined;
  }
  const text = originalText(block);
  return text.trim() !== "" && !/\{\{.*?\}\}/su.test(text) ? text : undefined;
};
