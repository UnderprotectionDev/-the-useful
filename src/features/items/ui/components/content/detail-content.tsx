import { ExternalLinkIcon, MaximizeIcon } from "lucide-react";
import { lazy, Suspense, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  CodeBlock,
  CodeBlockActions,
  CodeBlockContent,
  CodeBlockHeader,
  CodeBlockLine,
  CodeBlockTitle,
} from "@/components/ui/code-block";
import type { StoredContent } from "@/features/items/schemas";
import { useHighlightedCode } from "@/hooks/use-highlighted-code";

import { CopyContent, DownloadContent } from "./detail-actions";

const CodeContent = ({
  entry,
  number,
}: {
  entry: Extract<StoredContent, { kind: "code" }>;
  number: number;
}) => {
  const lines = useHighlightedCode(entry.text, entry.language ?? "");
  return (
    <div className="space-y-2">
      <CodeBlock>
        <CodeBlockHeader>
          <CodeBlockTitle className="wrap-break-word whitespace-normal">
            {entry.filename ?? `Code ${number}`}
          </CodeBlockTitle>
          {entry.language !== undefined && <span>{entry.language}</span>}
          <CodeBlockActions>
            <CopyContent value={entry.text} label={`Copy code ${number}`} />
          </CodeBlockActions>
        </CodeBlockHeader>
        <CodeBlockContent aria-label={entry.filename ?? `Code ${number}`}>
          {lines.map((line, index) => (
            <CodeBlockLine key={index}>{line}</CodeBlockLine>
          ))}
        </CodeBlockContent>
      </CodeBlock>
      {entry.usage !== undefined && (
        <p className="text-sm wrap-break-word whitespace-pre-wrap">
          {entry.usage}
        </p>
      )}
    </div>
  );
};

const ImageInspector = lazy(async () => await import("./image-inspector"));

const StoredImage = ({
  assetId,
  filename,
}: {
  assetId: string;
  filename: string;
}) => {
  const [failed, setFailed] = useState(false);
  const [inspecting, setInspecting] = useState(false);
  return failed ? (
    <p role="alert" className="rounded-lg bg-muted p-4 text-sm">
      Preview unavailable. Download the original image to inspect it.
    </p>
  ) : (
    <div className="space-y-3">
      <img
        src={`/api/assets/${assetId}?view=inline`}
        alt={filename}
        className="mx-auto max-h-[75vh] max-w-full rounded-lg object-contain"
        onError={() => {
          setFailed(true);
        }}
      />
      <Button
        variant="outline"
        aria-label={`Inspect image: ${filename}`}
        onClick={() => {
          setInspecting(true);
        }}
      >
        <MaximizeIcon aria-hidden="true" />
        Inspect image
      </Button>
      {inspecting && (
        <Suspense fallback={<output>Opening image…</output>}>
          <ImageInspector
            assetId={assetId}
            filename={filename}
            onClose={() => {
              setInspecting(false);
            }}
          />
        </Suspense>
      )}
    </div>
  );
};

const FileContent = ({
  entry,
}: {
  entry: Extract<StoredContent, { assetId: string }>;
}) => (
  <div className="space-y-3 rounded-lg border p-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="min-w-0 space-y-1">
        <p className="font-medium wrap-break-word">{entry.filename}</p>
        {entry.relativePath !== undefined && (
          <p className="text-sm wrap-break-word text-muted-foreground">
            {entry.relativePath}
          </p>
        )}
        <p className="text-xs text-muted-foreground">
          {entry.kind === "image" ? "Stored image" : "Stored file"} ·{" "}
          {entry.mediaType}
        </p>
      </div>
      <DownloadContent assetId={entry.assetId} filename={entry.filename} />
    </div>
    {entry.kind === "image" && (
      <StoredImage
        key={entry.assetId}
        assetId={entry.assetId}
        filename={entry.filename}
      />
    )}
  </div>
);

export const ExternalContentLink = ({ url }: { url: string }) => (
  <a
    href={url}
    target="_blank"
    rel="noreferrer"
    className="inline-flex items-baseline gap-1 wrap-anywhere text-primary underline"
  >
    {url}
    <ExternalLinkIcon aria-hidden="true" className="size-3 shrink-0" />
  </a>
);

export const DetailContent = ({
  entry,
  number,
}: {
  entry: StoredContent;
  number: number;
}) => {
  if ("assetId" in entry) {
    return <FileContent entry={entry} />;
  }
  switch (entry.kind) {
    case "text": {
      return (
        <div className="space-y-3 rounded-lg border p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-medium">Text {number}</p>
            <CopyContent value={entry.text} label={`Copy text ${number}`} />
          </div>
          <p className="wrap-break-word whitespace-pre-wrap">{entry.text}</p>
        </div>
      );
    }
    case "code": {
      return <CodeContent entry={entry} number={number} />;
    }
    case "link": {
      return (
        <div className="space-y-2 rounded-lg border p-4">
          <p className="text-sm text-muted-foreground">
            External link · Not stored in Library
          </p>
          <ExternalContentLink url={entry.url} />
        </div>
      );
    }
    default: {
      return null;
    }
  }
};
