import type { ContentDocument } from "./schema";
import { containsNodeType, originalText } from "./serialization";
import { hasTemplateVariables } from "./templates";

// Prose is one copy target. Content with code or files is mixed: each block is
// an independent target, never an aggregate.
export const quickCopyBlocks = ({ doc }: ContentDocument) => {
  const mixed = containsNodeType(doc, "codeBlock", "image", "file");
  return (mixed ? doc.content : [doc]).flatMap((node, index) => {
    if (node.type === "image" || node.type === "file") {
      return [];
    }
    const text = originalText(node);
    if (text.trim() === "" || hasTemplateVariables(text)) {
      return [];
    }
    const kind = node.type === "codeBlock" ? "code" : "text";
    return [{ index, label: `${kind} ${index + 1}`, text }];
  });
};
