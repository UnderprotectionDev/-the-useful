import { noop, useQuery } from "@tanstack/react-query";
import { CopyIcon, MaximizeIcon } from "lucide-react";
import { useState } from "react";

import { RetryAlert } from "@/components/layout/retry-alert";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import {
  assetNodes,
  DownloadContent,
  quickCopyText,
} from "@/features/items/public";
import { useIsInvalidated } from "@/hooks/use-is-invalidated";
import { rpcQuery } from "@/lib/orpc/query";

const CopyAction = ({
  value,
  onCopied,
}: {
  value: string;
  onCopied: () => void;
}) => {
  const [failed, setFailed] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      setFailed(true);
      return;
    }
    toast.add({ title: "Copied", type: "success" });
    onCopied();
  };
  return (
    <div className="space-y-2">
      <Button
        variant="outline"
        onClick={() => {
          void copy();
        }}
      >
        <CopyIcon aria-hidden="true" />
        Copy
      </Button>
      {failed && (
        <p role="alert" className="text-destructive">
          Copy failed. Try again or open the Item to copy manually.
        </p>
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
  onOpenImage,
}: {
  itemId: string;
  onCopied: () => void;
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
  if (result.isPending || (invalidated && result.isFetching)) {
    return <output>Loading Content actions…</output>;
  }
  if (
    result.data.lifecycle !== "active" ||
    result.data.validity === "deprecated"
  ) {
    return <p>This Item is no longer available in ordinary search.</p>;
  }
  const text = quickCopyText(result.data.content);
  const assets = assetNodes(result.data.content);
  return (
    <div className="space-y-2">
      {text === undefined ? (
        <p>No quick copy for this Content</p>
      ) : (
        <CopyAction value={text} onCopied={onCopied} />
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
