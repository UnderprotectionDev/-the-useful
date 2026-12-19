import { useQuery } from "@tanstack/react-query";
import { createClientOnlyFn } from "@tanstack/react-start";
import { useState } from "react";

import { RetryAlert } from "@/components/layout/retry-alert";
import { CodeBlock, CodeBlockContent } from "@/components/ui/code-block";
import { isTextMediaType } from "@/features/assets/public";
import type { ContentNode } from "@/features/items/content/schema";

import { CopyContent, DownloadContent } from "./detail-actions";
import { HighlightedCode } from "./detail-content";
import { StoredImage } from "./stored-image";

const loadText = createClientOnlyFn(
  async (assetId: string, signal: AbortSignal) => {
    const { readOriginalText } = await import("./original-text.client");
    const { text } = await readOriginalText(assetId, signal);
    return text;
  }
);

export const useOriginalFileText = (assetId: string, enabled: boolean) =>
  useQuery({
    queryKey: ["original-file-text", assetId],
    enabled,
    staleTime: Infinity,
    retry: false,
    queryFn: async ({ signal }) => await loadText(assetId, signal),
  });

const languageNames = new Map([
  ["css", "CSS"],
  ["diff", "Diff"],
  ["html", "HTML"],
  ["js", "JavaScript"],
  ["json", "JSON"],
  ["jsx", "JSX"],
  ["md", "Markdown"],
  ["py", "Python"],
  ["sh", "Shell"],
  ["sql", "SQL"],
  ["ts", "TypeScript"],
  ["tsx", "TSX"],
  ["yaml", "YAML"],
  ["yml", "YAML"],
]);

const previewLimit = 16_384;

export const FilePreview = ({
  file,
}: {
  file: Extract<ContentNode, { type: "image" | "file" }>;
}) => {
  const [showOriginal, setShowOriginal] = useState(false);
  const { assetId, filename, relativePath, mediaType, alt } = file.attrs;
  const textFile = file.type === "file" && isTextMediaType(mediaType);
  const extension = filename.includes(".")
    ? (filename.split(".").pop()?.toLowerCase() ?? "")
    : "";
  const language = textFile ? languageNames.get(extension) : undefined;
  const text = useOriginalFileText(assetId, textFile);
  return (
    <section aria-label="Selected file" className="min-w-0 space-y-3">
      <div className="space-y-1">
        <h3 className="font-medium wrap-anywhere">{filename}</h3>
        {Boolean(relativePath) && (
          <p className="text-sm wrap-anywhere text-muted-foreground">
            {relativePath}
          </p>
        )}
        <p className="text-xs text-muted-foreground">{language ?? mediaType}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {text.isSuccess && textFile && (
          <CopyContent
            value={text.data}
            label={`Copy ${filename}`}
            onFailure={() => {
              setShowOriginal(true);
            }}
          />
        )}
        <DownloadContent
          key={assetId}
          assetId={assetId}
          filename={filename}
          label={`file: ${filename}`}
        />
      </div>
      {textFile && text.isPending && <output>Loading file…</output>}
      {textFile && text.isError && (
        <RetryAlert
          message="Unable to load this file as text."
          pending={text.isFetching}
          onRetry={() => {
            void text.refetch();
          }}
        />
      )}
      {textFile && text.isSuccess && (
        <>
          <CodeBlock>
            {showOriginal ? (
              <CodeBlockContent aria-label="Original text" className="max-h-96">
                {text.data}
              </CodeBlockContent>
            ) : (
              <HighlightedCode
                text={text.data.slice(0, previewLimit)}
                language={extension}
                label="File preview"
                className="max-h-96"
              />
            )}
          </CodeBlock>
          {!showOriginal && text.data.length > previewLimit && (
            <p className="text-sm text-muted-foreground">
              Preview shortened. Copy or download the full file.
            </p>
          )}
        </>
      )}
      {file.type === "image" && (
        <StoredImage
          key={assetId}
          assetId={assetId}
          filename={filename}
          alt={alt}
        />
      )}
    </section>
  );
};
