import type { DocumentCapture } from "@/features/items/schemas";

import { webUrl } from "./schema";
import type { ContentNode } from "./schema";
import { isAssetNode, originalText } from "./serialization";
import { hasTemplateVariables } from "./templates";

const explicitCode =
  /^(?:```|~~~|#!|(?:export\s+)?(?:const|let|var)\s+[\w$]+\s*=|(?:import|export)\s+(?:["']|\S[^\r\n]*?\bfrom\s+["']))/u;
const codeStart = /^(?:import|export|const|let|var|def|function|class)\s/u;
const codeEnd = /[{};]$/u;

export const classifyText = (text: string): ContentNode => {
  const value = text.trim();
  if (!/\s/u.test(value) && webUrl.safeParse(value).success) {
    return { type: "linkBlock", attrs: { url: value } };
  }
  const isCode =
    explicitCode.test(value) ||
    ((codeStart.test(value) || codeEnd.test(value)) &&
      !hasTemplateVariables(value));
  return {
    type: isCode ? "codeBlock" : "paragraph",
    ...(text ? { content: [{ type: "text", text }] } : {}),
  };
};

const droppedPath = (file: File) => {
  const path = (
    "relativePath" in file && typeof file.relativePath === "string"
      ? file.relativePath
      : (file.webkitRelativePath ?? "")
  ).replace(/^\.?\//u, "");
  return path === "" || path === file.name ? undefined : path;
};

export const draftFileAtPath = (file: File, relativePath?: string) => {
  const assetId = crypto.randomUUID();
  const node: ContentNode = {
    type: file.type.startsWith("image/") ? "image" : "file",
    attrs: {
      assetId,
      filename: file.name,
      size: file.size,
      mediaType: file.type || "application/octet-stream",
      relativePath,
    },
  };
  return { node, assetId, file };
};

export const draftFile = (file: File) =>
  draftFileAtPath(file, droppedPath(file));

export const initialContent = (value: string | File[]): DocumentCapture => {
  if (typeof value === "string") {
    return {
      document: {
        version: 1,
        doc: { type: "doc", content: [classifyText(value)] },
      },
      files: [],
    };
  }
  const entries = value.map(draftFile);
  return {
    document: {
      version: 1,
      doc: { type: "doc", content: entries.map(({ node }) => node) },
    },
    files: entries.map(({ assetId, file }) => ({ assetId, file })),
  };
};

export const deriveTitle = (node: ContentNode | undefined) => {
  if (!node) {
    return "";
  }
  if (isAssetNode(node)) {
    return node.attrs.filename.slice(0, 120);
  }
  return (originalText(node).trim().split(/\r?\n/u)[0] ?? "").slice(0, 120);
};
