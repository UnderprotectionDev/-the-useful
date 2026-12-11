import type { ContentDocument } from "./schema";
import { originalText } from "./serialization";

// Each original text/code block is an independent copy target, never an
// aggregate of a mixed Item. Template expansion belongs to the later phase.
export const quickCopyBlocks = ({ doc }: ContentDocument) =>
  doc.content.flatMap((node, index) => {
    if (node.type !== "paragraph" && node.type !== "codeBlock") {
      return [];
    }
    const text = originalText(node);
    if (text.trim() === "" || /\{\{.*?\}\}/su.test(text)) {
      return [];
    }
    return [
      {
        index,
        label:
          node.type === "paragraph" ? `text ${index + 1}` : `code ${index + 1}`,
        text,
      },
    ];
  });
