import { MarkdownManager } from "@tiptap/markdown";

import { contentExtensions } from "@/features/items/content/extensions";
import { legacyNode } from "@/features/items/content/legacy";
import type { ContentNode } from "@/features/items/content/schema";
import { contentDocument } from "@/features/items/content/validation";
import type { StoredContent } from "@/features/items/schemas";

const markdown = new MarkdownManager({ extensions: contentExtensions });

// A text entry marked as Markdown becomes headings, lists and emphasis.
// Markdown the Content schema cannot hold (such as a remote image) keeps its
// exact characters in one paragraph, as plain text always does.
type AgentEntry =
  | StoredContent
  | { kind: "text"; text: string; format?: "markdown" };

const markdownNodes = (entry: { kind: "text"; text: string }) => {
  const parsed = contentDocument.safeParse({
    version: 1,
    doc: { type: "doc", content: markdown.parse(entry.text).content ?? [] },
  });
  return parsed.success && parsed.data.doc.content.length > 0
    ? parsed.data.doc.content
    : [legacyNode({ kind: "text", text: entry.text })];
};

const plain = (entry: AgentEntry): StoredContent =>
  entry.kind === "text" ? { kind: "text", text: entry.text } : entry;

export const agentContentDocument = (entries: AgentEntry[]) =>
  contentDocument.parse({
    version: 1,
    doc: {
      type: "doc",
      content: entries.flatMap((entry): ContentNode[] =>
        entry.kind === "text" &&
        "format" in entry &&
        entry.format === "markdown"
          ? markdownNodes(entry)
          : [legacyNode(plain(entry))]
      ),
    },
  });
