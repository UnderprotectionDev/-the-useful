import { Link } from "@tanstack/react-router";
import { ArrowUpRight, FileText, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { GuidanceReference } from "@/features/collections/guidance-schemas";

export const GuidanceReferenceCard = ({
  entry,
  onRemove,
}: {
  entry: GuidanceReference;
  onRemove?: () => void;
}) => {
  const host =
    entry.url === null
      ? undefined
      : URL.parse(entry.url)?.hostname.replace(/^www\./u, "");
  return (
    <div className="flex min-w-0 items-center gap-3 border-t border-divider py-3">
      <div className="grid h-11 w-[70px] shrink-0 place-items-center overflow-hidden rounded-sm bg-background">
        {entry.previewAssetId === null ? (
          <FileText
            aria-hidden="true"
            className="size-4 text-muted-foreground"
          />
        ) : (
          <img
            alt=""
            className="size-full object-cover"
            src={`/api/assets/${entry.previewAssetId}?view=thumbnail`}
          />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <Link
          to="/items/$itemId"
          params={{ itemId: entry.id }}
          className="block truncate rounded-xs text-body outline-none hover:underline focus-visible:focus-ring"
        >
          {entry.title}
        </Link>
        <p className="truncate text-xs text-muted-foreground">
          {entry.itemType ?? "Item"}
          {host !== undefined && ` · ${host}`}
        </p>
      </div>
      {onRemove ? (
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={`Remove ${entry.title} from Notes`}
          onClick={onRemove}
        >
          <X aria-hidden="true" />
        </Button>
      ) : (
        <ArrowUpRight
          aria-hidden="true"
          className="size-4 shrink-0 text-muted-foreground"
        />
      )}
    </div>
  );
};
