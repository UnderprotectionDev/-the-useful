import type { ContentDocument, ContentNode } from "./schema";
import { originalText } from "./serialization";
import {
  excludedTemplateNodes,
  hasTemplateVariables,
  readTemplateDocumentVariables,
  templateTokens,
  templateValues,
} from "./templates";

type TextNode = Extract<ContentNode, { type: "text" }>;

type TemplateReplacement = (
  name: string,
  block: boolean,
  marker: TextNode
) => string | TextNode | undefined;

const projectInlineTemplate = (
  node: Extract<ContentNode, { type: "paragraph" | "heading" }>,
  content: ContentNode[],
  replacement: TemplateReplacement
) => {
  const source = originalText(node);
  const matches = templateTokens(source);
  if (matches.length === 0) {
    return content;
  }

  let offset = 0;
  let matchIndex = 0;
  let literalFrom: number | undefined;
  return content.flatMap((child): ContentNode[] => {
    const start = offset;
    offset += originalText(child).length;
    if (child.type !== "text") {
      return [child];
    }

    const parts: TextNode[] = [];
    let cursor = start;
    let text = "";
    const keep = (from: number, to: number) => {
      if (to > from) {
        text += child.text.slice(from - start, to - start);
      }
    };
    const flush = () => {
      if (text !== "") {
        parts.push({ ...child, text });
        text = "";
      }
    };

    for (
      let match = matches[matchIndex];
      match && match.from < offset;
      match = matches[matchIndex]
    ) {
      keep(cursor, match.from);
      // A spanning token calls the replacement only where its first character lives.
      if (match.from >= start) {
        literalFrom = undefined;
        if (match.escaped) {
          literalFrom = match.from + 1;
        } else {
          const value = replacement(
            match.name,
            node.type === "paragraph" &&
              match.from === 0 &&
              match.to === source.length,
            {
              type: "text",
              text: child.text.slice(match.from - start, match.to - start),
            }
          );
          if (value === undefined) {
            literalFrom = match.from;
          } else if (typeof value === "string") {
            text += value;
          } else {
            flush();
            parts.push(value);
          }
        }
      }
      if (literalFrom !== undefined) {
        keep(Math.max(start, literalFrom), Math.min(offset, match.to));
      }
      cursor = match.to;
      if (cursor > offset) {
        break;
      }
      matchIndex += 1;
    }
    keep(cursor, offset);
    flush();
    return parts;
  });
};

export const projectTemplateDocument = (
  document: ContentDocument,
  replacement: TemplateReplacement
): ContentDocument => {
  const project = (node: ContentNode): ContentNode => {
    if (
      excludedTemplateNodes.includes(node.type) ||
      !("content" in node) ||
      !node.content
    ) {
      return node;
    }
    if (node.type === "paragraph" || node.type === "heading") {
      return {
        ...node,
        content: projectInlineTemplate(node, node.content, replacement),
      };
    }
    return { ...node, content: node.content.map(project) };
  };
  return {
    ...document,
    doc: { ...document.doc, content: document.doc.content.map(project) },
  };
};

export const fillTemplateDocument = (
  document: ContentDocument,
  entries: ReadonlyMap<string, string>
): ContentDocument => {
  const values = templateValues(
    readTemplateDocumentVariables(document),
    entries
  );
  return projectTemplateDocument(document, (name) => values.get(name));
};

export const hasCodeVariables = (node: ContentNode): boolean =>
  node.type === "codeBlock"
    ? hasTemplateVariables(originalText(node))
    : "content" in node && (node.content ?? []).some(hasCodeVariables);
