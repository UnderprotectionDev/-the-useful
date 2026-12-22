import { isTextMediaType } from "@/features/assets/public";
import { packageEntryName } from "@/features/export/package-names";
import {
  assetNodes,
  assetPath,
  codeBlockFiles,
  originalText,
} from "@/features/items/public";
import type { ItemDetail } from "@/features/items/schemas";

// One readable or original file the package holds for an Item.
export interface PackageFile {
  key: string;
  name: string;
  extension: string;
  // Text already in Content; stored text files are read by asset ID.
  text?: string;
  assetId?: string;
  kind: "text" | "image" | "other";
}

const extensionOf = (name: string) =>
  name.includes(".") ? (name.split(".").at(-1) ?? "").toLowerCase() : "";

// The parts of the packaged Markdown file that read the same as plain text.
const markdownPreview = (detail: ItemDetail) => {
  const content = detail.content.doc.content
    .map((node) => originalText(node, ["image", "file"]))
    .filter((text) => text !== "")
    .join("\n\n");
  return [
    `# ${detail.title}`,
    `Item ID: ${detail.id}`,
    `Lifecycle: ${detail.lifecycle}`,
    ...(detail.description === null || detail.description === ""
      ? []
      : [`## Description\n\n${detail.description}`]),
    ...(content === "" ? [] : [`## Content\n\n${content}`]),
  ].join("\n\n");
};

// Code and stored files first. An Item without readable files is shown
// through the Markdown file the package writes for it.
export const packageFiles = (detail: ItemDetail): PackageFile[] => {
  const copies = new Set(
    [...codeBlockFiles(detail.content).values()].map(({ assetId }) => assetId)
  );
  const code = detail.content.doc.content.flatMap(
    (node, index): PackageFile[] => {
      if (node.type !== "codeBlock") {
        return [];
      }
      const filename = node.attrs?.filename ?? "";
      const language = node.attrs?.language ?? "";
      return [
        {
          key: `code:${index}`,
          name: filename === "" ? "Code" : filename,
          extension: filename === "" ? language : extensionOf(filename),
          text: originalText(node),
          kind: "text",
        },
      ];
    }
  );
  const stored = assetNodes(detail.content)
    .filter(({ attrs }) => !copies.has(attrs.assetId))
    .map(({ type, attrs }): PackageFile => {
      const name = assetPath(attrs);
      const shared = {
        key: `asset:${attrs.assetId}/${name}`,
        name,
        extension: extensionOf(attrs.filename),
        assetId: attrs.assetId,
      };
      if (type === "image") {
        return { ...shared, kind: "image" };
      }
      return {
        ...shared,
        kind: isTextMediaType(attrs.mediaType) ? "text" : "other",
      };
    });
  const files = [...code, ...stored];
  return files.some(({ kind }) => kind === "text")
    ? files
    : [
        {
          key: "markdown",
          name: `${packageEntryName(detail.title)}.md`,
          extension: "md",
          text: markdownPreview(detail),
          kind: "text",
        },
        ...files,
      ];
};
