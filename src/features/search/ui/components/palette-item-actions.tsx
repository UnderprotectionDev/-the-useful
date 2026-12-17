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
  templateTitle,
} from "@/features/items/public";
import { useIsInvalidated } from "@/hooks/use-is-invalidated";
import { rpcQuery } from "@/lib/orpc/query";

type TextAction =
  | { type: "copy"; label?: string; value?: string }
  | { type: "fill"; label: string; blockIndex: number | null };

const TextActionButton = ({
  action,
  onCopied,
  onFillTemplate,
}: {
  action: TextAction;
  onCopied: () => void;
  onFillTemplate: (blockIndex: number | null) => void;
}) => {
  const [failed, setFailed] = useState(false);
  const isCopy = action.type === "copy";
  const value = isCopy ? action.value : undefined;
  const label = isCopy ? action.label : undefined;
  const copyTitle = label === undefined ? "Copy" : `Copy ${label}`;
  const activate = async () => {
    if (action.type === "fill") {
      onFillTemplate(action.blockIndex);
      return;
    }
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
        className={isCopy ? undefined : "flex"}
        disabled={isCopy && value === undefined}
        focusableWhenDisabled
        onClick={() => {
          void activate();
        }}
      >
        {isCopy ? <CopyIcon aria-hidden="true" /> : null}
        {isCopy ? copyTitle : action.label}
      </Button>
      {isCopy && !failed && (
        <p className="line-clamp-3 text-xs wrap-anywhere whitespace-pre-wrap">
          {value}
        </p>
      )}
      {failed && value !== undefined && (
        <>
          <p role="alert" className="text-foreground">
            Copy failed. Try again or select the original text to copy manually.
          </p>
          <Textarea
            aria-label={
              label === undefined ? "Original text" : `Original ${label}`
            }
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

export const PaletteItemActions = ({
  itemId,
  onCopied,
  blockIndex,
  onFillTemplate,
  onOpenImage,
}: {
  itemId: string;
  onCopied: () => void;
  blockIndex?: number | null;
  onFillTemplate: (blockIndex: number | null) => void;
  onOpenImage: (image: ImageTarget) => void;
}) => {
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
  const blocks = loading
    ? []
    : quickCopyBlocks(
        result.data.content,
        result.data.itemType === "Reusable Part"
      );
  const assets = loading ? [] : assetNodes(result.data.content);
  const templates = loading ? [] : (result.data.templates ?? []);
  // Keep the loading button in the first action's slot so it retains focus
  // when the preview arrives, whether that action is Copy or Fill template.
  const actions: TextAction[] = loading
    ? [{ type: "copy" }]
    : [
        ...blocks.map(({ label, text }) => ({
          type: "copy" as const,
          label: blocks.length > 1 ? label : undefined,
          value: text,
        })),
        ...templates.map(({ blockIndex: index }) => ({
          type: "fill" as const,
          blockIndex: index,
          label: templateTitle(index),
        })),
      ];
  return (
    <div className="space-y-2">
      {actions.length === 0 && <p>No quick copy for this Content</p>}
      {actions.map((action, position) => (
        <TextActionButton
          // eslint-disable-next-line react/no-array-index-key
          key={position}
          action={action}
          onCopied={onCopied}
          onFillTemplate={onFillTemplate}
        />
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
