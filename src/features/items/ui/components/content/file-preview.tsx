import { ChevronRight, WrapText } from "lucide-react";
import { lazy, Suspense, useState } from "react";

import { RetryAlert } from "@/components/layout/retry-alert";
import { Button } from "@/components/ui/button";
import { CodeBlock, CodeBlockContent } from "@/components/ui/code-block";
import { Toggle } from "@/components/ui/toggle";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { isTextMediaType } from "@/features/assets/public";
import { assetPath } from "@/features/items/content/serialization";
import { cn } from "@/lib/utils";

import { CopyContent, DownloadContent } from "./detail-actions";
import { formatBytes, HighlightedCode } from "./detail-content";
import { useStoredFileText, useOriginalFileText } from "./file-text-query";
import { StoredFileIcon } from "./file-tree";
import type { StoredFile } from "./file-tree";
import type { ImageSize } from "./image-inspector";
import { StoredImage } from "./stored-image";

const FileMarkdown = lazy(async () => {
  const { FileMarkdown: Markdown } = await import("./file-markdown");
  return { default: Markdown };
});

const languageNames = new Map([
  ["js", "JavaScript"],
  ["md", "Markdown"],
  ["markdown", "Markdown"],
  ["py", "Python"],
  ["sh", "Shell"],
  ["ts", "TypeScript"],
]);

const previewLimit = 16_384;
const fileExtension = (filename: string) =>
  filename.includes(".")
    ? (filename.split(".").at(-1) ?? "").toLowerCase()
    : "";

const filePathLabel = (file: StoredFile, root?: string) => {
  const path = assetPath(file.attrs);
  return root === undefined ? path : path.slice(root.length + 1);
};

const FileToolbarTitle = ({
  file,
  label,
  metadata,
}: {
  file: StoredFile;
  label: string;
  metadata?: string;
}) => (
  <div className="flex min-w-0 flex-1 items-center gap-2.5">
    <StoredFileIcon file={file} />
    <h2 className="min-w-0 truncate text-label" title={assetPath(file.attrs)}>
      {label}
    </h2>
    {metadata !== undefined && metadata !== "" && (
      <span className="shrink-0 text-caption text-muted-foreground">
        {metadata}
      </span>
    )}
  </div>
);

export const UsageFile = ({
  file,
  root,
  compact,
  onOpen,
}: {
  file: StoredFile;
  root?: string;
  compact: boolean;
  onOpen: () => void;
}) => {
  const { assetId, filename } = file.attrs;
  const text = useOriginalFileText(assetId, true);
  const extension = fileExtension(filename);
  const preview = text.data?.slice(0, previewLimit);
  const exampleLine = preview
    ?.split(/\r?\n/u)
    .findIndex((line) => /^\s*return\s+<\w/u.test(line));
  const startLine = compact ? Math.max(0, exampleLine ?? 0) + 1 : 1;
  return (
    <section aria-label="Usage" className="w-full space-y-2.5">
      <h2 className="text-title font-semibold">Usage</h2>
      <CodeBlock className="border-divider">
        <div className="flex flex-wrap items-center gap-2 border-b border-divider px-4 py-2">
          <FileToolbarTitle
            file={file}
            label={filePathLabel(file, root)}
            metadata={extension.toUpperCase()}
          />
          <Button variant="outline" size="sm" onClick={onOpen}>
            View full file{" "}
            <ChevronRight aria-hidden="true" className="size-3!" />
          </Button>
        </div>
        {preview !== undefined && (
          <HighlightedCode
            label="Usage example"
            text={preview}
            startLine={startLine}
            language={extension}
            lineNumbers
            maxLines={compact ? 1 : 14}
            className="px-6 py-4 leading-[21px]"
          />
        )}
        {text.isPending && <output className="p-4">Loading file…</output>}
        {text.isError && (
          <div className="p-4">
            <RetryAlert
              message="Unable to load the usage example."
              pending={text.isFetching}
              onRetry={() => {
                void text.refetch();
              }}
            />
          </div>
        )}
      </CodeBlock>
    </section>
  );
};

const fileMetadata = (
  file: StoredFile,
  extension: string,
  dimensions: ImageSize | null,
  data: { text: string; encoding: string } | undefined,
  markdown: boolean,
  embedded: boolean
) => {
  if (file.type === "image") {
    return [
      dimensions && `${dimensions.width} × ${dimensions.height}`,
      extension.toUpperCase(),
      formatBytes(file.attrs.size),
    ]
      .filter(Boolean)
      .join(" · ");
  }
  if (markdown) {
    return embedded ? undefined : "Markdown";
  }
  const language =
    (isTextMediaType(file.attrs.mediaType)
      ? languageNames.get(extension)
      : file.attrs.mediaType) ??
    (extension.toUpperCase() || file.attrs.mediaType);
  if (data === undefined) {
    return language;
  }
  const { text, encoding } = data;
  const rows = text.replace(/\r?\n$/u, "").split(/\r\n|\n|\r/u).length;
  const endings = text.includes("\r\n") ? "CRLF" : "LF";
  return [
    language,
    `${rows} ${rows === 1 ? "line" : "lines"}`,
    encoding.toUpperCase(),
    endings,
  ].join(" · ");
};

const FileTextPreview = ({
  text,
  language,
  rendered,
  embedded,
  showOriginal,
  wrap,
  onOpenLink,
}: {
  text: string;
  language: string;
  rendered: boolean;
  embedded: boolean;
  showOriginal: boolean;
  wrap: boolean;
  onOpenLink: (href: string) => (() => void) | undefined;
}) => {
  if (showOriginal) {
    return (
      <CodeBlockContent
        aria-label="Original text"
        className="px-6 py-4"
        wrap={wrap}
      >
        {text}
      </CodeBlockContent>
    );
  }
  const preview = text.slice(0, previewLimit);
  return (
    <>
      {rendered ? (
        <div
          className={cn("min-h-0 overflow-auto pt-4", !embedded && "px-6 pb-6")}
        >
          <Suspense fallback={<output>Loading Markdown…</output>}>
            <FileMarkdown text={preview} onOpenLink={onOpenLink} />
          </Suspense>
        </div>
      ) : (
        <HighlightedCode
          text={preview}
          language={language}
          label="File preview"
          className="px-6 py-4 leading-[21px]"
          lineNumbers
          wrap={wrap}
        />
      )}
      {text.length > previewLimit && (
        <p className="border-t border-divider p-3 text-label text-muted-foreground">
          Preview shortened. Copy or download the full file.
        </p>
      )}
    </>
  );
};

const FileTextStatus = ({
  status,
  fetching,
  onRetry,
}: {
  status: ReturnType<typeof useStoredFileText>["status"];
  fetching: boolean;
  onRetry: () => void;
}) => (
  <>
    {status === "pending" && <output className="p-4">Loading file…</output>}
    {status === "error" && (
      <div className="p-4">
        <RetryAlert
          message="Unable to load this file as text."
          pending={fetching}
          onRetry={onRetry}
        />
      </div>
    )}
  </>
);

export const FilePreview = ({
  file,
  root,
  embedded = false,
  onOpenLink,
}: {
  file: StoredFile;
  root?: string;
  embedded?: boolean;
  onOpenLink: (href: string) => (() => void) | undefined;
}) => {
  const [mode, setMode] = useState<"rendered" | "text">("rendered");
  const [showOriginal, setShowOriginal] = useState(false);
  const [wrap, setWrap] = useState(false);
  const [dimensions, setDimensions] = useState<ImageSize | null>(null);
  const { assetId, filename, mediaType, alt } = file.attrs;
  const textFile = file.type === "file" && isTextMediaType(mediaType);
  const extension = fileExtension(filename);
  const markdown = textFile && ["md", "markdown"].includes(extension);
  const text = useStoredFileText(assetId, textFile);
  const rendered = markdown && mode === "rendered" && !showOriginal;
  const path = embedded ? filename : filePathLabel(file, root);
  const metadata = fileMetadata(
    file,
    extension,
    dimensions,
    text.data,
    markdown,
    embedded
  );
  return (
    <section aria-label="Selected file" className="w-full">
      <CodeBlock
        className={cn(
          "border-divider",
          rendered && "bg-background text-foreground",
          embedded
            ? "overflow-visible rounded-none border-0"
            : "min-h-[min(420px,55vh)] lg:h-[calc(100dvh-180px)]"
        )}
      >
        <div
          className={cn(
            "flex min-h-11 shrink-0 flex-wrap items-center gap-2 border-b border-divider py-1.5",
            !embedded && "px-4"
          )}
        >
          <FileToolbarTitle file={file} label={path} metadata={metadata} />
          {markdown && (
            <ToggleGroup
              aria-label="Markdown view"
              size="sm"
              value={[showOriginal ? "text" : mode]}
              className="gap-0.5 rounded-sm border border-divider bg-code p-0.5"
              onValueChange={([value]) => {
                if (value === "rendered" || value === "text") {
                  setShowOriginal(false);
                  setMode(value);
                }
              }}
            >
              <ToggleGroupItem value="rendered" className="h-5.5">
                Rendered
              </ToggleGroupItem>
              <ToggleGroupItem value="text" className="h-5.5">
                File text
              </ToggleGroupItem>
            </ToggleGroup>
          )}
          {textFile && !markdown && (
            <Toggle size="sm" pressed={wrap} onPressedChange={setWrap}>
              <WrapText aria-hidden="true" /> Wrap
            </Toggle>
          )}
          <DownloadContent
            assetId={assetId}
            filename={filename}
            label={`file: ${filename}`}
            text="Download file"
            size="sm"
          />
          {text.isSuccess && (
            <CopyContent
              label={`Copy file: ${filename}`}
              value={text.data.text}
              text="Copy file"
              size="sm"
              onFailure={() => {
                setShowOriginal(true);
              }}
            />
          )}
        </div>
        {textFile && (
          <FileTextStatus
            status={text.status}
            fetching={text.isFetching}
            onRetry={() => {
              void text.refetch();
            }}
          />
        )}
        {text.isSuccess && (
          <FileTextPreview
            text={text.data.text}
            language={extension}
            rendered={rendered}
            embedded={embedded}
            showOriginal={showOriginal}
            wrap={wrap}
            onOpenLink={onOpenLink}
          />
        )}
        {file.type === "image" && (
          <StoredImage
            assetId={assetId}
            filename={filename}
            alt={alt}
            presentation="file"
            onSize={setDimensions}
          />
        )}
        {file.type === "file" && !textFile && (
          <p className="m-auto p-6 text-center text-label text-muted-foreground">
            Preview unavailable for {mediaType}. Download the original file to
            open it.
          </p>
        )}
      </CodeBlock>
    </section>
  );
};
