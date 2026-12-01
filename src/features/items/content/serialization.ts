import type { AssetAttributes, ContentDocument, ContentNode } from "./schema";

const childrenOf = (node: ContentNode): ContentNode[] =>
  "content" in node ? (node.content ?? []) : [];

export const originalText = (node: ContentNode): string => {
  if (node.type === "text") {
    return node.text;
  }
  if (node.type === "hardBreak") {
    return "\n";
  }
  if (node.type === "linkBlock") {
    return node.attrs.url;
  }
  if (node.type === "image" || node.type === "file") {
    return node.attrs.relativePath ?? node.attrs.filename;
  }
  const separator =
    node.type === "paragraph" ||
    node.type === "heading" ||
    node.type === "codeBlock"
      ? ""
      : "\n";
  return childrenOf(node).map(originalText).join(separator);
};

const collectAssets = (node: ContentNode): AssetAttributes[] =>
  node.type === "image" || node.type === "file"
    ? [node.attrs]
    : childrenOf(node).flatMap(collectAssets);
export const assetReferences = (document: ContentDocument) =>
  document.doc.content.flatMap(collectAssets);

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

const markdownText = (node: Extract<ContentNode, { type: "text" }>) => {
  let text = escapeMarkdown(node.text);
  const marks = node.marks ?? [];
  for (let index = marks.length - 1; index >= 0; index -= 1) {
    const mark = marks[index];
    if (!mark) {
      continue;
    }
    switch (mark.type) {
      case "bold": {
        text = `**${text}**`;
        break;
      }
      case "italic": {
        text = `*${text}*`;
        break;
      }
      case "strike": {
        text = `~~${text}~~`;
        break;
      }
      case "code": {
        const fence = backticks(node.text, 1);
        text = `${fence} ${node.text} ${fence}`;
        break;
      }
      case "link": {
        text = `[${text}](${destination(mark.attrs.href)})`;
        break;
      }
      default: {
        break;
      }
    }
  }
  return text;
};

const listPrefix = (node: ContentNode, child: ContentNode, index: number) => {
  if (node.type === "orderedList") {
    return `${(node.attrs?.start ?? 1) + index}. `;
  }
  if (child.type === "taskItem") {
    return `- [${child.attrs.checked ? "x" : " "}] `;
  }
  return "- ";
};

const markdownLeaf = (node: ContentNode): string | undefined => {
  if (node.type === "text") {
    return markdownText(node);
  }
  if (node.type === "hardBreak") {
    return "  \n";
  }
  if (node.type === "linkBlock") {
    return `<${destination(node.attrs.url)}>`;
  }
  if (node.type === "image" || node.type === "file") {
    return `${node.type === "image" ? "!" : ""}[${escapeMarkdown(node.attrs.relativePath ?? node.attrs.filename)}](asset:${node.attrs.assetId})`;
  }
  if (node.type === "codeBlock") {
    const text = originalText(node);
    const fence = backticks(text, 3);
    const language = node.attrs?.language?.replaceAll(/[^\w+-]/gu, "") ?? "";
    return `${fence}${language}\n${text}${text.endsWith("\n") ? "" : "\n"}${fence}`;
  }
  return undefined;
};

const markdownNode = (node: ContentNode): string => {
  const leaf = markdownLeaf(node);
  if (leaf !== undefined) {
    return leaf;
  }
  const children = childrenOf(node);
  if (node.type === "paragraph") {
    return children.map(markdownNode).join("");
  }
  if (node.type === "heading") {
    return `${"#".repeat(node.attrs.level)} ${children.map(markdownNode).join("")}`;
  }
  if (node.type === "blockquote") {
    return children
      .map(markdownNode)
      .join("\n\n")
      .split("\n")
      .map((line) => `> ${line}`)
      .join("\n");
  }
  if (
    node.type === "bulletList" ||
    node.type === "orderedList" ||
    node.type === "taskList"
  ) {
    return children
      .map((child, index) => {
        const prefix = listPrefix(node, child, index);
        return (
          prefix +
          markdownNode(child).replaceAll("\n", `\n${" ".repeat(prefix.length)}`)
        );
      })
      .join("\n");
  }
  if (node.type === "table") {
    return markdownTable(children);
  }
  return children.map(markdownNode).join("\n\n");
};

const markdownTable = (children: ContentNode[]) => {
  const rows = children.map((row) =>
    childrenOf(row).map((cell) => markdownNode(cell).replaceAll("\n", " "))
  );
  const [header, ...body] = rows;
  if (!header) {
    return "";
  }
  return [header, header.map(() => "---"), ...body]
    .map((row) => `| ${row.join(" | ")} |`)
    .join("\n");
};
export const toMarkdown = (document: ContentDocument) =>
  document.doc.content.map(markdownNode).join("\n\n");

export const containsNodeType = (
  node: ContentNode,
  ...types: ContentNode["type"][]
): boolean =>
  types.includes(node.type) ||
  childrenOf(node).some((child) => containsNodeType(child, ...types));

export const explicitLinks = (node: ContentNode): string[] =>
  node.type === "linkBlock"
    ? [node.attrs.url]
    : childrenOf(node).flatMap(explicitLinks);

export const mapContentAssets = (
  node: ContentNode,
  replace: (
    node: Extract<ContentNode, { type: "image" | "file" }>
  ) => ContentNode
): ContentNode => {
  if (node.type === "image" || node.type === "file") {
    return replace(node);
  }
  return "content" in node && node.content
    ? {
        ...node,
        content: node.content.map((child) => mapContentAssets(child, replace)),
      }
    : node;
};
