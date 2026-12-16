import { useQuery } from "@tanstack/react-query";
import { useHydrated } from "@tanstack/react-router";
import { Download, Folder, Link2 } from "lucide-react";
import { useId, useState } from "react";

import { RetryAlert } from "@/components/layout/retry-alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import type { CollectionSummary } from "@/features/collections/schemas";
import { packageEntryName } from "@/features/export/package-names";
import { collectionPackagePath } from "@/features/export/params";
import { downloadFile } from "@/lib/download";
import { rpcQuery } from "@/lib/orpc/query";

const plural = (count: number, noun: string) =>
  `${count} ${noun}${count === 1 ? "" : "s"}`;

const PackageFolders = ({
  collections,
  parentId,
}: {
  collections: CollectionSummary[];
  parentId: string;
}) => {
  const children = collections.filter((entry) => entry.parentId === parentId);
  if (children.length === 0) {
    return null;
  }
  return (
    <ul className="ml-2 border-l pl-3">
      {children.map((entry) => (
        <li key={entry.id} className="min-w-0">
          <span className="flex min-w-0 items-center gap-2 py-1 text-muted-foreground">
            <Folder aria-hidden="true" className="size-4 shrink-0" />
            <span className="min-w-0 wrap-break-word">{entry.name}</span>
          </span>
          <PackageFolders collections={collections} parentId={entry.id} />
        </li>
      ))}
    </ul>
  );
};

export const CollectionPackageDialog = ({
  collection,
  collections,
  path,
}: {
  collection: CollectionSummary;
  collections: CollectionSummary[];
  path: string;
}) => {
  const hydrated = useHydrated();
  const switchId = useId();
  const [open, setOpen] = useState(false);
  const [includeArchived, setIncludeArchived] = useState(false);
  const [phase, setPhase] = useState<
    "idle" | "preparing" | "failed" | "started"
  >("idle");
  const summary = useQuery({
    ...rpcQuery.collections.packageSummary.queryOptions({
      input: { id: collection.id },
    }),
    enabled: open,
    staleTime: 0,
  });
  const preparing = phase === "preparing";
  const counts = summary.data;
  const itemCount =
    counts &&
    counts.activeItemCount + (includeArchived ? counts.archivedItemCount : 0);

  const download = async () => {
    setPhase("preparing");
    try {
      await downloadFile(
        collectionPackagePath(collection.id, { includeArchived }),
        `${packageEntryName(collection.name)}.zip`
      );
      setPhase("started");
    } catch {
      setPhase("failed");
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setPhase("idle");
          setIncludeArchived(false);
        }
        setOpen(next);
      }}
    >
      <DialogTrigger render={<Button variant="ghost" disabled={!hydrated} />}>
        <Download aria-hidden="true" />
        Download package
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-4xl">
        <DialogHeader className="pr-8 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 flex-col gap-1">
            <DialogTitle>Download package</DialogTitle>
            <DialogDescription className="wrap-break-word">
              {path}
            </DialogDescription>
          </div>
          <p className="shrink-0 text-muted-foreground">
            Markdown and original files
          </p>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <ul
            aria-label="Package folders"
            className="max-h-72 overflow-y-auto rounded-md border p-2"
          >
            <li className="min-w-0">
              <span className="flex min-w-0 items-center gap-2 py-1 font-medium">
                <Folder aria-hidden="true" className="size-4 shrink-0" />
                <span className="min-w-0 wrap-break-word">
                  {collection.name}
                </span>
              </span>
              <PackageFolders
                collections={collections}
                parentId={collection.id}
              />
            </li>
          </ul>
          <div className="space-y-3 text-muted-foreground">
            <p className="flex gap-2">
              <Link2 aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              <span>
                An Item filed in several of these Collections appears in each
                folder. Every copy shares one Item ID in the package index.
              </span>
            </p>
            <p>Memberships outside this Collection are not added as folders.</p>
          </div>
        </div>
        {summary.isError && (
          <RetryAlert
            message="Unable to count package Items."
            onRetry={() => {
              void summary.refetch();
            }}
          />
        )}
        {phase === "failed" && (
          <p role="alert" className="text-sm text-destructive">
            Unable to download the Collection package. Try again.
          </p>
        )}
        <output className="block text-sm text-muted-foreground empty:hidden">
          {preparing && "Preparing package…"}
          {phase === "started" && "Download started."}
        </output>
        <DialogFooter className="border-t pt-4 sm:items-center sm:gap-4">
          <div className="flex items-start gap-3 sm:mr-auto">
            <Switch
              id={switchId}
              aria-describedby={`${switchId}-hint`}
              checked={includeArchived}
              disabled={preparing}
              onCheckedChange={setIncludeArchived}
            />
            <div className="flex min-w-0 flex-col gap-0.5">
              <Label htmlFor={switchId}>Include archived</Label>
              <p
                id={`${switchId}-hint`}
                className="text-label text-subtle-foreground sm:whitespace-nowrap"
              >
                {counts
                  ? `${plural(counts.archivedItemCount, "archived Item")} ${
                      includeArchived ? "included" : "left out"
                    }`
                  : "Left out by default"}
              </p>
            </div>
          </div>
          <p className="text-muted-foreground sm:whitespace-nowrap">
            Trash is always excluded
          </p>
          <p className="font-medium empty:hidden sm:whitespace-nowrap">
            {summary.isPending && "Counting Items…"}
            {itemCount !== undefined &&
              `${plural(itemCount, "Item")} in this package`}
          </p>
          <DialogClose render={<Button variant="outline" size="lg" />}>
            Cancel
          </DialogClose>
          <Button
            size="lg"
            aria-busy={preparing}
            disabled={preparing}
            focusableWhenDisabled
            onClick={() => {
              void download();
            }}
          >
            <Download aria-hidden="true" />
            {phase === "failed" ? "Retry" : "Download package"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
