import { useQuery } from "@tanstack/react-query";
import { ArrowDownToLine, CircleAlert } from "lucide-react";
import { useId, useState } from "react";
import type { CSSProperties, ReactNode, RefObject } from "react";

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
} from "@/components/ui/dialog";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { spaceColor } from "@/features/collections/public";
import type { CollectionSummary } from "@/features/collections/schemas";
import { useZipDownload } from "@/features/export/hooks/use-zip-download";
import { packageEntryName } from "@/features/export/package-names";
import {
  branchesTo,
  folderPath,
  planPackage,
} from "@/features/export/package-tree";
import { collectionPackagePath } from "@/features/export/params";
import type { PackageContents } from "@/features/export/schemas";
import { rpcQuery } from "@/lib/orpc/query";

import { PackageCovers } from "./package-covers";
import { PackageItemPreview } from "./package-item-preview";
import { PackageTree } from "./package-tree";
import { ZipButton } from "./zip-button";

const plural = (count: number, noun: string) =>
  `${count} ${noun}${count === 1 ? "" : "s"}`;

const Panes = ({
  tree,
  children,
}: {
  tree: ReactNode;
  children: ReactNode;
}) => (
  <div className="flex min-h-0 flex-1 flex-col max-md:overflow-y-auto md:flex-row">
    <div className="shrink-0 border-divider px-2 py-3 max-md:max-h-64 max-md:overflow-y-auto max-md:border-b md:w-72 md:overflow-y-auto md:border-r">
      {tree}
    </div>
    <div className="flex min-w-0 flex-1 flex-col bg-background px-5 pt-5 pb-3 md:overflow-y-auto">
      {children}
    </div>
  </div>
);

const PackageBrowser = ({
  collection,
  collections,
  contents,
  includeArchived,
}: {
  collection: CollectionSummary;
  collections: CollectionSummary[];
  contents: PackageContents;
  includeArchived: boolean;
}) => {
  const plan = planPackage(collection, collections, contents, includeArchived);
  const [selected, setSelected] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(() => [
    collection.id,
    ...(branchesTo(plan.tree, plan.opening?.value ?? "") ?? []),
  ]);
  // Leaving Archived Items out can remove the inspected copy.
  const inspected =
    plan.copies.find(({ value }) => value === selected) ?? plan.opening;
  const counts = new Map<string, number>();
  for (const { item } of plan.copies) {
    counts.set(item.id, (counts.get(item.id) ?? 0) + 1);
  }
  const shared = new Set(
    [...counts].flatMap(([id, count]) => (count > 1 ? [id] : []))
  );
  const inspect = (value: string) => {
    if (!plan.copies.some((copy) => copy.value === value)) {
      return;
    }
    setSelected(value);
    setExpanded((previous) => [
      ...new Set([...previous, ...(branchesTo(plan.tree, value) ?? [])]),
    ]);
  };
  // A Collection that only holds Collections shows the inspected folder.
  const covers =
    plan.direct.length > 0
      ? { name: collection.name, copies: plan.direct }
      : {
          name: inspected?.folder.name ?? "",
          copies: plan.copies.filter(
            ({ folder }) => folder.id === inspected?.folder.id
          ),
        };
  const archivedOnly = contents.items.length;
  return (
    <Panes
      tree={
        <PackageTree
          root={plan.tree}
          shared={shared}
          inspected={inspected?.value ?? null}
          expanded={expanded}
          onExpandedChange={setExpanded}
          onInspect={inspect}
        />
      }
    >
      {inspected ? (
        <>
          <PackageItemPreview
            copy={inspected}
            path={folderPath(collection, collections, inspected.folder)}
            others={plan.copies.filter(
              ({ item, value }) =>
                item.id === inspected.item.id && value !== inspected.value
            )}
            onInspect={inspect}
          />
          <PackageCovers
            name={covers.name}
            copies={covers.copies}
            shared={shared}
            inspectedId={inspected.item.id}
            onInspect={inspect}
          />
        </>
      ) : (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>No Items in this package</EmptyTitle>
            <EmptyDescription>
              {archivedOnly > 0
                ? `Turn on Include archived to add ${plural(archivedOnly, "archived Item")}.`
                : "The ZIP will hold only the Collection folders and their guidance."}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}
    </Panes>
  );
};

const PackageLoading = () => (
  <Panes
    tree={
      <div className="space-y-2 p-1">
        <output className="sr-only">Loading package contents…</output>
        {["w-3/5", "w-4/5", "w-3/4", "w-2/3"].map((width) => (
          <Skeleton key={width} className={`h-6 ${width}`} />
        ))}
      </div>
    }
  >
    <Skeleton className="h-14 w-1/2" />
    <Skeleton className="mt-6 h-70 w-full rounded-md" />
  </Panes>
);

export const CollectionPackageDialog = ({
  collection,
  collections,
  path,
  returnFocus,
  onClose,
}: {
  collection: CollectionSummary;
  collections: CollectionSummary[];
  path: string;
  returnFocus: RefObject<HTMLElement | null>;
  onClose: () => void;
}) => {
  const switchId = useId();
  const [includeArchived, setIncludeArchived] = useState(false);
  const { phase, start } = useZipDownload();
  const contents = useQuery(
    rpcQuery.exports.packageContents.queryOptions({
      input: { id: collection.id },
      staleTime: 0,
    })
  );
  const preparing = phase === "preparing";
  const archived = contents.data?.items.filter(
    ({ lifecycle }) => lifecycle === "archived"
  ).length;
  const itemCount =
    contents.data &&
    contents.data.items.length - (includeArchived ? 0 : (archived ?? 0));
  const ink: CSSProperties & { "--space-ink": string } = {
    "--space-ink": spaceColor(path.split(" / ")[0] ?? ""),
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
    >
      <DialogContent
        finalFocus={returnFocus}
        style={ink}
        data-package-dialog=""
        className="flex h-[min(720px,calc(100dvh-2rem))] flex-col gap-0 overflow-hidden p-0 font-sans ring-1 ring-border-raised sm:max-w-[min(1120px,calc(100%-2rem))] [&>[data-slot=dialog-close]]:top-7 [&>[data-slot=dialog-close]]:right-5 [&>[data-slot=dialog-close]]:text-muted-foreground"
      >
        <DialogHeader className="min-h-21 shrink-0 flex-row flex-wrap items-center justify-between gap-x-4 gap-y-0 border-b border-divider py-3 pr-16 pl-5">
          <div className="flex min-w-0 flex-col gap-1">
            <DialogTitle className="leading-6 tracking-normal">
              Download package
            </DialogTitle>
            <DialogDescription className="flex items-baseline gap-2 text-body-sm leading-5 wrap-anywhere">
              <span
                aria-hidden="true"
                className="size-2 shrink-0 rounded-[2px] bg-(--space-ink)"
              />
              {path}
            </DialogDescription>
          </div>
          <p className="text-body-sm leading-5 text-muted-foreground">
            Markdown and original files
          </p>
        </DialogHeader>
        {contents.data && (
          <PackageBrowser
            collection={collection}
            collections={collections}
            contents={contents.data}
            includeArchived={includeArchived}
          />
        )}
        {contents.isPending && <PackageLoading />}
        {contents.isError && !contents.data && (
          <div className="flex min-h-0 flex-1 items-center justify-center">
            <RetryAlert
              message="Unable to load package contents."
              pending={contents.isFetching}
              onRetry={() => {
                void contents.refetch();
              }}
            />
          </div>
        )}
        <DialogFooter className="min-h-22 shrink-0 flex-row flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-divider px-5 py-4 sm:justify-between">
          <div className="flex min-w-0 flex-wrap items-center gap-x-10 gap-y-2">
            <div className="flex items-start gap-3">
              <Switch
                id={switchId}
                aria-describedby={`${switchId}-hint`}
                checked={includeArchived}
                disabled={preparing}
                className="mt-px"
                onCheckedChange={setIncludeArchived}
              />
              <div className="flex min-w-0 flex-col gap-0.5">
                <Label htmlFor={switchId} className="leading-5">
                  Include archived
                </Label>
                <p
                  id={`${switchId}-hint`}
                  className="text-[12px] leading-4 text-muted-foreground"
                >
                  {archived === undefined
                    ? "Left out by default"
                    : `${plural(archived, "archived Item")} ${
                        includeArchived ? "included" : "left out"
                      }`}
                </p>
              </div>
            </div>
            {phase === "failed" ? (
              <p
                role="alert"
                className="flex max-w-60 items-start gap-2 text-body-sm text-destructive"
              >
                <CircleAlert
                  aria-hidden="true"
                  className="mt-0.5 size-4 shrink-0"
                />
                Unable to download the Collection package. Try again.
              </p>
            ) : (
              <output className="text-body-sm leading-5 text-muted-foreground">
                {phase === "started"
                  ? "Download started."
                  : "Trash is always excluded"}
                {preparing && <span className="sr-only">Preparing ZIP…</span>}
              </output>
            )}
          </div>
          <div className="flex min-w-0 flex-wrap items-center gap-3">
            {itemCount !== undefined && (
              <p className="w-full truncate pr-2 text-body-sm leading-5 font-semibold sm:w-auto sm:max-w-60">
                {plural(itemCount, "Item")} in {collection.name}
              </p>
            )}
            <DialogClose render={<Button variant="outline" size="lg" />}>
              Cancel
            </DialogClose>
            <ZipButton
              phase={phase}
              label="Download package"
              icon={ArrowDownToLine}
              className="min-w-[174px]"
              onStart={() => {
                void start(
                  collectionPackagePath(collection.id, { includeArchived }),
                  `${packageEntryName(collection.name)}.zip`
                );
              }}
            />
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
