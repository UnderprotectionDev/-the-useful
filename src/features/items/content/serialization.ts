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
