import type { ContentDocument } from "./schema";
import { containsNodeType, originalText } from "./serialization";
import { hasTemplateVariables } from "./templates";

// The first words of a block, to tell it from the others in a list.
const opening = (text: string) => {
  const line = text.trim().split("\n", 1)[0] ?? "";
  return line.length > 40 ? `${line.slice(0, 40).trimEnd()}…` : line;
};

// Prose is one copy target. Content with code or files is mixed: each block is
// an independent target, never an aggregate.
// Only Reusable Part text with variables is a template (filled, not copied).
export const quickCopyBlocks = (
  { doc }: ContentDocument,
  templated = false
) => {
  const mixed = containsNodeType(doc, "codeBlock", "image", "file");
  const blocks = (mixed ? doc.content : [doc]).flatMap((node, index) => {
    if (node.type === "image" || node.type === "file") {
      return [];
    }
    const text = originalText(node);
    if (
      text.trim() === "" ||
      (templated && node.type !== "codeBlock" && hasTemplateVariables(text))
    ) {
      return [];
    }
    return [{ index, code: node.type === "codeBlock", text }];
  });
  const texts = blocks.filter(({ code }) => !code).length;
  const codes = blocks.length - texts;
  let codeNumber = 0;
  return blocks.map(({ index, code, text }) => {
    if (code) {
      codeNumber += 1;
      return {
        index,
        kind: "code" as const,
        label: codes > 1 ? `code ${codeNumber}` : "code",
        text,
      };
    }
    return {
      index,
      kind: "text" as const,
      // Several text blocks are told apart by their first words.
      label: texts > 1 ? `“${opening(text)}”` : "text",
      text,
    };
  });
};
