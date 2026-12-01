import type { DocumentCapture } from "@/features/items/schemas";

import type { ContentNode } from "./schema";
import { originalText } from "./serialization";

const codePattern =
  /^(?:\s*(?:```|~~~|import\s|export\s|(?:const|let|var|def|function|class)\s|#!))|[{};]\s*$/u;

export const classifyText = (text: string): ContentNode => {
  const value = text.trim();
  try {
    const url = new URL(value);
    if (["http:", "https:"].includes(url.protocol) && !/\s/u.test(value)) {
      return { type: "linkBlock", attrs: { url: value } };
    }
  } catch {
    // Keep original text.
  }
  return {
    type: codePattern.test(text) ? "codeBlock" : "paragraph",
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

export const draftFile = (file: File) => {
  const assetId = crypto.randomUUID();
  const node: ContentNode = {
    type: file.type.startsWith("image/") ? "image" : "file",
    attrs: {
      assetId,
      filename: file.name,
      size: file.size,
      mediaType: file.type || "application/octet-stream",
      relativePath: droppedPath(file),
    },
  };
  return { node, assetId, file };
};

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
  if (node.type === "image" || node.type === "file") {
    return node.attrs.filename.slice(0, 120);
  }
  return (originalText(node).trim().split(/\r?\n/u)[0] ?? "").slice(0, 120);
};
