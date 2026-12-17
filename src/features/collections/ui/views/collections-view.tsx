import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { Link, useHydrated } from "@tanstack/react-router";
import { ChevronRight, FolderOpen, Plus, Search } from "lucide-react";
import { useId, useRef, useState } from "react";
import type { CSSProperties, RefObject } from "react";

import { itemRowLinkClassName } from "@/components/layout/item-row-styles";
import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { DialogTrigger } from "@/components/ui/dialog";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import {
  collectionLineage,
  collectionPath,
} from "@/features/collections/hierarchy";
import type { CollectionSummary } from "@/features/collections/schemas";
import { spaceColor } from "@/features/collections/space-color";
import { CollectionBreadcrumb } from "@/features/collections/ui/components/collection-breadcrumb";
import { CollectionFolder } from "@/features/collections/ui/components/collection-folder";
import { CollectionGuidanceSheet } from "@/features/collections/ui/components/collection-guidance";
import { CollectionItems } from "@/features/collections/ui/components/collection-items";
import { CollectionMenu } from "@/features/collections/ui/components/collection-menu";
import type { CollectionAction } from "@/features/collections/ui/components/collection-menu";
import { CollectionPin } from "@/features/collections/ui/components/collection-pin";
import { DeleteCollectionDialog } from "@/features/collections/ui/components/delete-collection-dialog";
import { useCollectionDropTarget } from "@/features/collections/ui/components/item-drag";
import {
  CreateCollectionForm,
  MoveCollectionForm,
  RenameCollectionForm,
} from "@/features/collections/ui/forms/collection-form";
import { CollectionPackageDialog } from "@/features/export/public";
import { rpcQuery } from "@/lib/orpc/query";
import { cn } from "@/lib/utils";

interface OpenAction {
  action: CollectionAction;
  target: CollectionSummary;
  previews?: string[];
}

const ChildCollection = ({
  entry,
  collections,
  summary,
  highlighted,
  disabled,
  onAction,
}: {
  entry: CollectionSummary;
  collections: CollectionSummary[];
  summary?: {
    itemCount: number;
    childCount: number;
    previewAssetIds: string[];
  };
  highlighted: boolean;
  disabled: boolean;
  onAction: (action: OpenAction, trigger: HTMLButtonElement | null) => void;
}) => {
  const trigger = useRef<HTMLButtonElement>(null);
  const countId = useId();
  // A child Collection is a drop target while Items are dragged.
  const drop = useCollectionDropTarget("child", entry);
  const ink: CSSProperties & { "--space-ink": string } = {
    "--space-ink": spaceColor(
      collectionLineage(collections, entry)[0]?.name ?? ""
    ),
  };
  return (
    <li
      ref={drop.ref}
      style={ink}
      data-drop-target={drop.isDropTarget ? "" : undefined}
      className={cn(
        "group/child relative flex min-w-0 items-center gap-2 border-b border-divider pr-1 focus-within:bg-highlight hover:bg-highlight",
        highlighted &&
          "rounded-sm outline-1 -outline-offset-1 outline-destructive-border",
        drop.isDropTarget &&
          "rounded-lg border-transparent shadow-[0_0_0_2px_var(--space-ink)]"
      )}
    >
      <div className="flex min-h-[77px] min-w-0 flex-1 items-center gap-4 py-2">
        <CollectionFolder previews={summary?.previewAssetIds} />
        <div className="min-w-0">
          <Link
            className={cn(
              itemRowLinkClassName,
              "block truncate text-title font-semibold"
            )}
            to="/collections/$collectionId"
            params={{ collectionId: entry.id }}
            aria-describedby={summary ? countId : undefined}
          >
            {entry.name}
          </Link>
          {summary && (
            <p
              id={countId}
              className={cn(
                "mt-1 text-xs text-muted-foreground",
                drop.isDropTarget && "text-(--space-ink)"
              )}
            >
              {summary.itemCount} {summary.itemCount === 1 ? "Item" : "Items"}
              {drop.isDropTarget
                ? " · drop to move"
                : summary.childCount > 0 &&
                  ` · ${summary.childCount} ${summary.childCount === 1 ? "Collection" : "Collections"}`}
            </p>
          )}
        </div>
      </div>
      <CollectionMenu
        isChild
        entry={entry}
        collections={collections}
        counts={
          summary && {
            items: summary.itemCount,
            collections: summary.childCount,
          }
        }
        trigger={trigger}
        disabled={disabled}
        onAction={(action) => {
          onAction(
            { action, target: entry, previews: summary?.previewAssetIds },
            trigger.current
          );
        }}
      />
    </li>
  );
};

const CollectionActionSheet = ({
  opened,
  collections,
  viewingId,
  onClose,
  returnFocus,
  preferredChildren,
}: {
  opened: OpenAction;
  collections: CollectionSummary[];
  viewingId: string;
  onClose: () => void;
  returnFocus: RefObject<HTMLElement | null>;
  preferredChildren: CollectionSummary[];
}) => {
  const { action, target, previews } = opened;
  const formProps = { collections, onClose, returnFocus };
  const path = collectionPath(collections, target);
  switch (action) {
    case "space": {
      return <CreateCollectionForm {...formProps} />;
    }
    case "create": {
      const preferred = new Set(preferredChildren.map(({ id }) => id));
      return (
        <CreateCollectionForm
          {...formProps}
          collections={[
            ...preferredChildren,
            ...collections.filter(({ id }) => !preferred.has(id)),
          ]}
          current={target}
        />
      );
    }
    case "rename": {
      return <RenameCollectionForm {...formProps} current={target} />;
    }
    case "move": {
      return <MoveCollectionForm {...formProps} current={target} />;
    }
    case "guidance": {
      return (
        <CollectionGuidanceSheet
          id={target.id}
          name={target.name}
          path={path}
          onClose={onClose}
          returnFocus={returnFocus}
        />
      );
    }
    case "delete": {
      return (
        <DeleteCollectionDialog
          current={target}
          path={path}
          childNames={collections
            .filter((entry) => entry.parentId === target.id)
            .map((entry) => entry.name)}
          previews={previews}
          viewingId={viewingId}
          onClose={onClose}
          returnFocus={returnFocus}
        />
      );
    }
    default: {
      return null;
    }
  }
};

const CollectionPage = ({
  current,
  collections,
}: {
  current: CollectionSummary;
  collections: CollectionSummary[];
}) => {
  const hydrated = useHydrated();
  const moreButton = useRef<HTMLButtonElement>(null);
  const createButton = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const [opened, setOpened] = useState<OpenAction | null>(null);
  const [filter, setFilter] = useState("");
  const overview = useQuery(
    rpcQuery.collections.listItems.queryOptions({
      input: { id: current.id, page: 0 },
    })
  ).data?.overview;
  const guidance = useQuery(
    rpcQuery.collections.getGuidance.queryOptions({ input: { id: current.id } })
  ).data;
  const previews = new Map(
    overview?.children.map((entry) => [entry.id, entry])
  );
  const directChildren = collections.filter(
    (entry) => entry.parentId === current.id
  );
  const childrenById = new Map(
    directChildren.map((entry) => [entry.id, entry])
  );
  const children = [
    ...(overview?.children.flatMap(({ id }) => {
      const entry = childrenById.get(id);
      return entry ? [entry] : [];
    }) ?? []),
    ...directChildren.filter((entry) => !previews.has(entry.id)),
  ];
  const filtered = children.filter((entry) =>
    entry.name.toLowerCase().includes(filter.trim().toLowerCase())
  );
  const open = (next: OpenAction, trigger: HTMLElement | null) => {
    returnFocus.current = trigger;
    setOpened(next);
  };
  const close = () => {
    setOpened(null);
    requestAnimationFrame(() => returnFocus.current?.focus());
  };
  return (
    <section className="space-y-8 font-mono">
      <header className="flex flex-wrap items-end justify-between gap-x-5 gap-y-2">
        <div className="min-w-0 space-y-2">
          <CollectionBreadcrumb collections={collections} current={current} />
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <h1
              tabIndex={-1}
              className="text-h1 leading-10 font-bold tracking-h1 wrap-anywhere"
            >
              {current.name}
            </h1>
            {overview && (
              <p className="text-body text-muted-foreground">
                {overview.totalItems}{" "}
                {overview.totalItems === 1 ? "Item" : "Items"} total
              </p>
            )}
            <CollectionPin id={current.id} />
          </div>
          {guidance?.purpose !== undefined && guidance.purpose !== "" && (
            <p className="text-body leading-6 wrap-anywhere text-muted-foreground">
              {guidance.purpose}
            </p>
          )}
        </div>
        <div className="flex max-w-full shrink-0 flex-wrap gap-2">
          <DialogTrigger
            nativeButton={false}
            render={
              <Link
                to="."
                search={(previous) => ({
                  ...previous,
                  searchModal: { collectionId: current.id },
                })}
                resetScroll={false}
                className="inline-flex h-9 w-[300px] max-w-[60vw] items-center gap-2 rounded-sm border border-input px-3 text-body-sm text-muted-foreground outline-none hover:bg-highlight focus-visible:focus-ring"
              />
            }
          >
            <Search aria-hidden="true" className="size-3.5" />
            <span className="truncate">Search in {current.name}</span>
          </DialogTrigger>
          <CollectionPackageDialog
            collection={current}
            collections={collections}
            path={collectionPath(collections, current)}
          />
          <CollectionMenu
            entry={current}
            collections={collections}
            counts={
              overview && {
                items: overview.totalItems,
                collections: directChildren.length,
              }
            }
            trigger={moreButton}
            disabled={!hydrated}
            onAction={(action) => {
              open({ action, target: current }, moreButton.current);
            }}
          />
        </div>
      </header>
      <Collapsible
        render={<section aria-label="Collections" />}
        defaultOpen
        className="group/collections space-y-3"
      >
        <div className="flex min-h-8 flex-wrap items-center justify-between gap-3">
          <h2>
            <CollapsibleTrigger
              render={
                <Button
                  variant="ghost"
                  className="px-1.5 text-body aria-expanded:bg-transparent"
                />
              }
            >
              <ChevronRight
                aria-hidden="true"
                className="size-3.5 transition-transform group-data-open/collections:rotate-90"
              />
              Collections{" "}
              <span className="text-xs font-normal text-muted-foreground">
                {children.length}
              </span>
            </CollapsibleTrigger>
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            {!!children.length && (
              <div className="relative hidden group-data-open/collections:block">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute top-2.5 left-3 size-3 text-muted-foreground"
                />
                <Input
                  type="search"
                  aria-label="Filter Collections"
                  placeholder={`Filter ${children.length} Collections`}
                  className="w-60 max-w-[55vw] pl-8"
                  value={filter}
                  onChange={(event) => {
                    setFilter(event.target.value);
                  }}
                />
              </div>
            )}
            <Button
              ref={createButton}
              variant="outline"
              disabled={!hydrated}
              onClick={() => {
                open(
                  { action: "create", target: current },
                  createButton.current
                );
              }}
            >
              <Plus aria-hidden="true" />
              New Collection
            </Button>
          </div>
        </div>
        <CollapsibleContent>
          {filtered.length > 0 && (
            <ul
              className="grid gap-x-5 sm:grid-cols-2 lg:grid-cols-3"
              aria-label="Child Collections"
            >
              {filtered.map((entry) => (
                <ChildCollection
                  key={entry.id}
                  entry={entry}
                  collections={collections}
                  summary={previews.get(entry.id)}
                  highlighted={
                    opened?.action === "delete" && opened.target.id === entry.id
                  }
                  disabled={!hydrated}
                  onAction={open}
                />
              ))}
            </ul>
          )}
          {filtered.length === 0 && children.length > 0 && (
            <output className="block py-5 text-sm text-muted-foreground">
              No matching Collections.
            </output>
          )}
          {children.length === 0 && (
            <Empty className="border bg-card py-6">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <FolderOpen aria-hidden="true" />
                </EmptyMedia>
                <EmptyTitle>No Collections yet</EmptyTitle>
                <EmptyDescription>
                  Use New Collection to organize this Collection further.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          )}
        </CollapsibleContent>
      </Collapsible>
      <CollectionItems collectionId={current.id} />
      {opened && (
        <CollectionActionSheet
          opened={opened}
          collections={collections}
          viewingId={current.id}
          onClose={close}
          returnFocus={returnFocus}
          preferredChildren={children}
        />
      )}
    </section>
  );
};

export const CollectionsView = ({ collectionId }: { collectionId: string }) => {
  const { data: collections } = useSuspenseQuery(
    rpcQuery.collections.list.queryOptions()
  );
  const current = collections.find((entry) => entry.id === collectionId);
  return current ? (
    <CollectionPage current={current} collections={collections} />
  ) : (
    <p role="alert">Collection not found.</p>
  );
};
