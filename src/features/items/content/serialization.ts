import type { AssetAttributes, ContentDocument, ContentNode } from "./schema";

export type AssetNode = Extract<ContentNode, { type: "image" | "file" }>;
export const assetNodeTypes = ["image", "file"] as const;
export const isAssetNode = (node: ContentNode): node is AssetNode =>
  node.type === "image" || node.type === "file";

const childrenOf = (node: ContentNode): ContentNode[] =>
  "content" in node ? (node.content ?? []) : [];

export const originalText = (
  node: ContentNode,
  omitTypes?: readonly ContentNode["type"][]
): string => {
  if (omitTypes?.includes(node.type) === true) {
    return "";
  }
  if (node.type === "text") {
    return node.text;
  }
  if (node.type === "hardBreak") {
    return "\n";
  }
  if (node.type === "linkBlock") {
    return node.attrs.url;
  }
  if (isAssetNode(node)) {
    return node.attrs.relativePath ?? node.attrs.filename;
  }
  const separator =
    node.type === "paragraph" ||
    node.type === "heading" ||
    node.type === "codeBlock"
      ? ""
      : "\n";
  const children = childrenOf(node);
  return (
    omitTypes
      ? children.filter((child) => !omitTypes.includes(child.type))
      : children
  )
    .map((child) => originalText(child, omitTypes))
    .join(separator);
};

const collectAssets = (node: ContentNode): AssetNode[] =>
  isAssetNode(node) ? [node] : childrenOf(node).flatMap(collectAssets);
export const assetNodes = (document: ContentDocument) =>
  document.doc.content.flatMap(collectAssets);
export const assetReferences = (document: ContentDocument): AssetAttributes[] =>
  assetNodes(document).map(({ attrs }) => attrs);

export const contentFilePresentation = (
  document: ContentDocument,
  reusablePart: boolean,
  attributedBlocks = 0
) => {
  const files = assetNodes(document);
  const filesOnly =
    files.length > 0 &&
    attributedBlocks === 0 &&
    document.doc.content.every(isAssetNode) &&
    files.every(({ attrs }) => Boolean(attrs.relativePath));
  return {
    files,
    filesOnly,
    storedPreviews:
      filesOnly && reusablePart
        ? files.filter(({ type }) => type === "image")
        : [],
  };
};

export const assetPath = ({ relativePath, filename }: AssetAttributes) =>
  relativePath ?? filename;

// Every named file in the Content: stored files and code blocks with a filename.
export const contentFileNames = (document: ContentDocument) => [
  ...assetNodes(document).map(({ attrs }) => assetPath(attrs)),
  ...document.doc.content.flatMap((node) =>
    node.type === "codeBlock" && typeof node.attrs?.filename === "string"
      ? [node.attrs.filename]
      : []
  ),
];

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
  replace: (node: AssetNode) => ContentNode
): ContentNode => {
  if (isAssetNode(node)) {
    return replace(node);
  }
  return "content" in node && node.content
    ? {
        ...node,
        content: node.content.map((child) => mapContentAssets(child, replace)),
      }
    : node;
};
