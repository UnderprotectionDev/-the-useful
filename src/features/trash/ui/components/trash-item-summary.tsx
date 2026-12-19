import { Archive, Folder, Square } from "lucide-react";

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
  const Icon = lifecycle === "archived" ? Archive : Square;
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
  <span className="flex min-w-0 items-center gap-1.5">
    <SpaceSwatch path={path} />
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

export const RemovedMemberships = ({
  memberships,
}: {
  memberships: { collectionId: string; path: string }[];
}) =>
  memberships.length === 0 ? null : (
    <ul aria-label="Deleted Collections" className="space-y-2">
      {memberships.map(({ collectionId, path }) => (
        <li
          key={collectionId}
          className="flex items-center gap-2 text-label text-subtle-foreground"
        >
          <Folder aria-hidden="true" className="size-3.5 shrink-0" />
          <span className="min-w-0 flex-1 font-mono wrap-anywhere">{path}</span>
          <span className="text-caption">Deleted</span>
        </li>
      ))}
    </ul>
  );
