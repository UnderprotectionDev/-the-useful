import type { ContentNode } from "@/features/items/content/schema";
import {
  assetNodes,
  originalText,
} from "@/features/items/content/serialization";
import type { ItemDetail } from "@/features/items/schemas";
import { HighlightedCode } from "@/features/items/ui/components/content/highlighted-code";

// What an Item card shows of its Content: its first image, its first code
// block, or its opening text (Add Relationship and Derive Item cards).
export interface CardPreview {
  imageId: string | null;
  code: string | null;
  language: string | null;
  excerpt: string;
  url: string | null;
}

const firstCodeBlock = (
  nodes: ContentNode[]
): Extract<ContentNode, { type: "codeBlock" }> | undefined => {
  for (const node of nodes) {
    if (node.type === "codeBlock") {
      return node;
    }
    if ("content" in node && Array.isArray(node.content)) {
      const nested = firstCodeBlock(node.content);
      if (nested) {
        return nested;
      }
    }
  }
  return undefined;
};

export const detailCardPreview = (detail: ItemDetail): CardPreview => {
  const image = assetNodes(detail.content).find(
    (node) => node.type === "image" && node.attrs.mediaType.startsWith("image/")
  );
  const code = firstCodeBlock(detail.content.doc.content);
  return {
    imageId: image?.attrs.assetId ?? null,
    code: code ? originalText(code).slice(0, 480) : null,
    language: code?.attrs?.language ?? null,
    excerpt:
      detail.description !== null && detail.description !== ""
        ? detail.description
        : detail.content.doc.content
            .map((node) => originalText(node, ["image", "file", "codeBlock"]))
            .join(" ")
            .slice(0, 360),
    url: detail.sources.find((source) => source.url !== null)?.url ?? null,
  };
};

export const PreviewFigure = ({
  preview,
  title,
  fit = "contain",
}: {
  preview: CardPreview;
  title: string;
  // Large renders load the inline original instead of the thumbnail.
  fit?: "contain" | "cover";
}) => {
  if (preview.imageId !== null) {
    return (
      <img
        alt={`Preview of ${title}`}
        className={
          fit === "contain"
            ? "size-full object-contain p-4"
            : "size-full object-cover"
        }
        src={`/api/assets/${preview.imageId}?view=thumbnail`}
      />
    );
  }
  if (preview.code !== null) {
    return (
      <div className="flex size-full flex-col justify-center overflow-hidden px-5 py-4">
        <HighlightedCode
          text={preview.code}
          language={preview.language ?? ""}
          label={title}
          preview
          className="max-h-none overflow-hidden border-0 bg-transparent p-0 font-mono text-[11px] leading-[17px] whitespace-pre text-code-foreground [&_*]:leading-[17px]"
        />
      </div>
    );
  }
  return (
    <p className="line-clamp-6 px-5 py-4 text-body-sm text-muted-foreground">
      {preview.excerpt}
    </p>
  );
};
