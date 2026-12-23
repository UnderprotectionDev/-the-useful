import { ActiveIcon, ArchivedIcon } from "@/components/ui/icons";
import { ItemPath, ItemThumbnail, SpaceSwatch } from "@/features/items/public";
import { previousLifecycleLabels } from "@/features/items/schemas";
import type {
  PreviousLifecycle,
  TrashedItemSummary,
} from "@/features/items/schemas";

export const RestoreLifecycle = ({
  lifecycle,
}: {
  lifecycle: PreviousLifecycle;
}) => {
  const Icon = lifecycle === "archived" ? ArchivedIcon : ActiveIcon;
  return (
    <span className="inline-flex items-center gap-1.5">
      <Icon
        aria-hidden="true"
        className="size-3.5 shrink-0 text-muted-foreground"
      />
      <span className="sr-only">Previously </span>
      <span>{previousLifecycleLabels[lifecycle]}</span>
    </span>
  );
};

export const RestorePath = ({ path }: { path: string }) => (
  <span className="flex min-w-0 items-center gap-2">
    <SpaceSwatch path={path} className="size-2" />
    <ItemPath path={path} className="wrap-anywhere" />
  </span>
);

export const TrashThumbnail = ({
  entry,
  className,
}: {
  entry: Pick<TrashedItemSummary, "title" | "description" | "preview"> & {
    previewAssetId?: string | null;
  };
  className?: string;
}) => (
  <ItemThumbnail
    entry={{ ...entry, previewAssetId: entry.previewAssetId ?? null }}
    preview={entry.preview}
    className={className}
  />
);
