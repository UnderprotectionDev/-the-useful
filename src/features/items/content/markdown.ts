import { serializeChildrenToHTMLString } from "@tiptap/static-renderer/pm/html-string";
import { renderToMarkdown } from "@tiptap/static-renderer/pm/markdown";

import { contentExtensions } from "./extensions";
import type { ContentDocument } from "./schema";
import { contentSchema } from "./validation";

const escapeMarkdown = (value: string) =>
  value.replaceAll(/[\\`*_{}[\]<>#|~]/gu, "\\$&");
const backticks = (value: string, minimum: number) => {
  let length = minimum;
  for (const run of value.matchAll(/`+/gu)) {
    length = Math.max(length, run[0].length + 1);
  }
  return "`".repeat(length);
};
const destination = (value: string) =>
  value.replaceAll(/[()<>\s]/gu, (char) => encodeURIComponent(char));

// The renderer supplies ordinary heading, paragraph, table, quote and
// emphasis mappings. Its HTML-backed text escaping, fixed code fences,
// list numbering/nesting and missing task/asset mappings need overrides.
export const toMarkdown = (
  document: ContentDocument,
  assetDestination: (id: string) => string = (id) => `asset:${id}`
) =>
  renderToMarkdown({
    // Given plain JSON, the renderer rebuilds the schema for every document.
    content: contentSchema.nodeFromJSON(document.doc),
    extensions: contentExtensions,
    options: {
      nodeMapping: {
        doc: ({ children }) =>
          serializeChildrenToHTMLString(children).replaceAll(/^\n|\n$/gu, ""),
        text: ({ node }) => escapeMarkdown(node.text ?? ""),
        hardBreak: () => "  \n",
        horizontalRule: () => "\n---\n",
        codeBlock: ({ node }) => {
          const text = node.textContent;
          const fence = backticks(text, 3);
          const language = String(node.attrs.language ?? "").replaceAll(
            /[^\w+-]/gu,
            ""
          );
          return `\n${fence}${language}\n${text}${text.endsWith("\n") ? "" : "\n"}${fence}\n`;
        },
        linkBlock: ({ node }) => `\n<${destination(String(node.attrs.url))}>\n`,
        image: ({ node }) =>
          `\n![${escapeMarkdown(String(node.attrs.alt ?? node.attrs.relativePath ?? node.attrs.filename))}](${destination(assetDestination(String(node.attrs.assetId)))})\n`,
        file: ({ node }) =>
          `\n[${escapeMarkdown(String(node.attrs.relativePath ?? node.attrs.filename))}](${destination(assetDestination(String(node.attrs.assetId)))})\n`,
        taskList: ({ children }) =>
          `\n${serializeChildrenToHTMLString(children)}`,
        taskItem: ({ node, children }) => {
          const prefix = node.attrs.checked === true ? "- [x] " : "- [ ] ";
          return listLine(prefix, children);
        },
        listItem: ({ node, parent, children }) => {
          let prefix = "- ";
          if (parent?.type.name === "orderedList") {
            for (let index = 0; index < parent.childCount; index += 1) {
              if (parent.child(index) === node) {
                prefix = `${Number(parent.attrs.start ?? 1) + index}. `;
                break;
              }
            }
          }
          return listLine(prefix, children);
        },
        tableCell: ({ children }) =>
          serializeChildrenToHTMLString(children).trim().replaceAll("\n", " "),
        tableHeader: ({ children }) =>
          serializeChildrenToHTMLString(children).trim().replaceAll("\n", " "),
      },
      markMapping: {
        // Font, color and underline have no portable Markdown syntax.
        textStyle: ({ children }) => serializeChildrenToHTMLString(children),
        underline: ({ children }) => serializeChildrenToHTMLString(children),
        highlight: ({ children }) =>
          `<mark>${serializeChildrenToHTMLString(children)}</mark>`,
        code: ({ node }) => {
          const text = node.textContent;
          const fence = backticks(text, 1);
          return `${fence} ${text} ${fence}`;
        },
        link: ({ mark, children }) =>
          `[${serializeChildrenToHTMLString(children)}](${destination(String(mark.attrs.href))})`,
      },
    },
  });

const listLine = (prefix: string, children?: string | string[]) =>
  `${prefix}${serializeChildrenToHTMLString(children)
    .trim()
    .replaceAll("\n", `\n${" ".repeat(prefix.length)}`)}\n`;
