import { stanceLabels, validityLabels } from "@/features/items/schemas";
import type { ItemDetail } from "@/features/items/schemas";

import type { ContentNode } from "./schema";
import { originalText } from "./serialization";

type AgentContextItem = Pick<
  ItemDetail,
  | "title"
  | "description"
  | "itemType"
  | "stance"
  | "validity"
  | "usage"
  | "scope"
  | "compatibility"
  | "sources"
  | "content"
>;

const fence = (text: string) => {
  let length = 3;
  for (const run of text.matchAll(/`+/gu)) {
    length = Math.max(length, run[0].length + 1);
  }
  return "`".repeat(length);
};

const blockText = (node: ContentNode): string | null => {
  if (node.type === "image" || node.type === "file") {
    return null;
  }
  if (node.type === "codeBlock") {
    const text = originalText(node);
    const marker = fence(text);
    const { language, filename } = node.attrs ?? {};
    const heading =
      filename === undefined || filename === null ? "" : `${filename}\n`;
    return `${heading}${marker}${language ?? ""}\n${text}\n${marker}`;
  }
  if (node.type === "heading") {
    return `${"#".repeat(node.attrs.level)} ${originalText(node)}`;
  }
  if (node.type === "linkBlock") {
    return node.attrs.url;
  }
  const text = originalText(node).trim();
  return text === "" ? null : text;
};

// Copy for agent (Paper 05.1): text and code, Stance, Validity, Usage and
// Source as plain text. Stored files are not included.
export const agentContext = (item: AgentContextItem) => {
  const facts = [
    item.itemType === null ? null : `Item type: ${item.itemType}`,
    `Stance: ${stanceLabels[item.stance]}`,
    `Validity: ${validityLabels[item.validity]}`,
    item.usage === null ? null : `Usage: ${item.usage}`,
    item.scope === null ? null : `Scope: ${item.scope}`,
    item.compatibility === null ? null : `Compatibility: ${item.compatibility}`,
    ...item.sources.flatMap((source) =>
      [source.url, source.project, source.commit, source.document]
        .filter((value) => value !== null && value !== undefined)
        .map((value) => `Source: ${value}`)
    ),
  ].filter((line) => line !== null);
  const body = item.content.doc.content
    .map(blockText)
    .filter((text) => text !== null);
  return [
    `# ${item.title}`,
    item.description === null || item.description === ""
      ? null
      : item.description,
    facts.join("\n"),
    ...body,
  ]
    .filter((part) => part !== null)
    .join("\n\n");
};

export const codeBlocks = (item: Pick<ItemDetail, "content">) =>
  item.content.doc.content.filter(
    (node): node is Extract<ContentNode, { type: "codeBlock" }> =>
      node.type === "codeBlock"
  );
