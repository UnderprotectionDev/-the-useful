import { noop, useQuery } from "@tanstack/react-query";
import { CopyIcon, MaximizeIcon } from "lucide-react";
import { useState } from "react";

import { RetryAlert } from "@/components/layout/retry-alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import {
  assetNodes,
  copyOriginal,
  DownloadContent,
  quickCopyBlocks,
  TemplateFillForm,
} from "@/features/items/public";
import { useIsInvalidated } from "@/hooks/use-is-invalidated";
import { rpcQuery } from "@/lib/orpc/query";

const CopyAction = ({
  value,
  label,
  multiple,
  onCopied,
}: {
  value?: string;
  label: string;
  multiple: boolean;
  onCopied: () => void;
}) => {
  const [failed, setFailed] = useState(false);
  const copy = async () => {
    if (value === undefined) {
      return;
    }
    try {
      await copyOriginal(value);
    } catch {
      setFailed(true);
      return;
    }
    onCopied();
  };
  return (
    <div className="space-y-2">
      <Button
        variant="outline"
        disabled={value === undefined}
        focusableWhenDisabled
        onClick={() => {
          void copy();
        }}
      >
        <CopyIcon aria-hidden="true" />
        {multiple ? `Copy ${label}` : "Copy"}
      </Button>
      {!failed && (
        <p className="line-clamp-3 text-xs wrap-anywhere whitespace-pre-wrap">
          {value}
        </p>
      )}
      {failed && value !== undefined && (
        <>
          <p role="alert" className="text-destructive">
            Copy failed. Try again or select the original text to copy manually.
          </p>
          <Textarea
            aria-label={multiple ? `Original ${label}` : "Original text"}
            readOnly
            value={value}
          />
        </>
      )}
    </div>
  );
};

export interface ImageTarget {
  assetId: string;
  filename: string;
}

type PaletteItemActionProps = {
  itemId: string;
  onCopied: () => void;
} & (
  | {
      blockIndex: number | null;
      onFillTemplate?: never;
      onOpenImage?: never;
    }
  | {
      blockIndex?: never;
      onFillTemplate: (blockIndex: number | null) => void;
      onOpenImage: (image: ImageTarget) => void;
    }
);

export const PaletteItemActions = ({
  itemId,
  onCopied,
  blockIndex,
  onFillTemplate,
  onOpenImage,
}: PaletteItemActionProps) => {
  const options = rpcQuery.items.detail.queryOptions({
    input: { id: itemId },
    retry: false,
  });
  const result = useQuery(options);
  const invalidated = useIsInvalidated(options.queryKey);
  if (result.isError) {
    return (
      <RetryAlert
        message="Unable to load Content actions."
        onRetry={() => {
          result.refetch().catch(noop);
        }}
      />
    );
  }
  const loading =
    result.isPending || (invalidated && result.fetchStatus !== "idle");
  if (
    !loading &&
    (result.data.lifecycle !== "active" ||
      result.data.validity === "deprecated")
  ) {
    return <p>This Item is no longer available in ordinary search.</p>;
  }
  if (blockIndex !== undefined) {
    if (loading) {
      return <output>Loading Content actions…</output>;
    }
    const target = result.data.templates?.find(
      (template) => template.blockIndex === blockIndex
    );
    return target ? (
      <TemplateFillForm
        key={result.data.revision}
        target={target}
        autoFocus
        onCopied={onCopied}
      />
    ) : (
      <p role="alert">This template is no longer available.</p>
    );
  }
  // The placeholder keeps the first Copy button mounted and focusable, so Tab
  // during loading lands on it instead of New Item.
  const blocks = loading
    ? [{ label: "", text: undefined }]
    : quickCopyBlocks(result.data.content);
  const assets = loading ? [] : assetNodes(result.data.content);
  const templates = loading ? [] : (result.data.templates ?? []);
  return (
    <div className="space-y-2">
      {blocks.length === 0 && templates.length === 0 && (
        <p>No quick copy for this Content</p>
      )}
      {blocks.map(({ label, text }, position) => (
        <CopyAction
          // eslint-disable-next-line react/no-array-index-key
          key={position}
          label={label}
          value={text}
          multiple={blocks.length > 1}
          onCopied={onCopied}
        />
      ))}
      {templates.map(({ blockIndex: index }) => (
        <Button
          key={index ?? "whole"}
          variant="outline"
          className="flex"
          onClick={() => {
            onFillTemplate(index);
          }}
        >
          {index === null
            ? "Fill template"
            : `Fill template · Text ${index + 1}`}
        </Button>
      ))}
      {loading && (
        <>
          <output className="sr-only">Loading Content actions…</output>
          <Skeleton className="h-3 w-4/5" aria-hidden="true" />
          <Skeleton className="h-3 w-2/3" aria-hidden="true" />
        </>
      )}
      {assets.map(({ type, attrs }, index) => {
        const { assetId, filename, relativePath } = attrs;
        const label = relativePath ?? filename;
        return (
          <div
            key={`${assetId}:${index}`}
            className="flex flex-wrap items-center gap-2"
          >
            <span className="min-w-0 flex-1 wrap-anywhere">{label}</span>
            {type === "image" && (
              <Button
                variant="outline"
                aria-label={`Open image: ${label}`}
                onClick={() => {
                  onOpenImage({ assetId, filename });
                }}
              >
                <MaximizeIcon aria-hidden="true" />
                Open image
              </Button>
            )}
            <DownloadContent
              assetId={assetId}
              filename={filename}
              label={label}
            />
          </div>
        );
      })}
    </div>
  );
};
