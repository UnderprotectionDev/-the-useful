import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { Link, useHydrated } from "@tanstack/react-router";
import { ChevronRight, Plus, Search } from "lucide-react";
import { useId, useRef, useState } from "react";
import type { CSSProperties, RefObject } from "react";

import { NotFound } from "@/components/layout/not-found";
import { paletteHandle } from "@/components/layout/quick-search";
import { Button } from "@/components/ui/button";
import { DialogTrigger } from "@/components/ui/dialog";
import {
  collectionLineage,
  collectionPath,
} from "@/features/collections/hierarchy";
import type { CollectionSummary } from "@/features/collections/schemas";
import { spaceColor } from "@/features/collections/space-color";
import { CollectionBreadcrumb } from "@/features/collections/ui/components/collection-breadcrumb";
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
import { usePageTitle } from "@/lib/page-title";
import { cn } from "@/lib/utils";

// Collections show one row of folders until View all.
const folderLimit = 4;

interface OpenAction {
  action: CollectionAction;
  target: CollectionSummary;
  previews?: string[];
}

const FolderImage = ({ id, className }: { id: string; className: string }) => {
  const [failed, setFailed] = useState(false);
  return failed ? null : (
    <img
      alt=""
      src={`/api/assets/${id}?view=thumbnail`}
      loading="lazy"
      onError={() => {
        setFailed(true);
      }}
      className={cn(
        "absolute h-[50px] w-[66px] rounded-xs object-cover shadow-[0_0_0_1px_#00000066]",
        className
      )}
    />
  );
};

const folderImageClasses = [
  "top-[18px] left-3.5 -rotate-4",
  "top-3.5 left-[70px] rotate-1",
  "top-[18px] left-[126px] rotate-5",
];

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
        "group/child relative h-30 min-w-0 shrink-0 rounded-md sm:w-51",
        highlighted && "outline-1 outline-offset-2 outline-destructive-border",
        drop.isDropTarget && "shadow-[0_0_0_2px_var(--space-ink)]"
      )}
    >
      <span
        aria-hidden="true"
        className="absolute top-0 left-0 h-[18px] w-18 rounded-t-[7px] bg-card"
      />
      <span
        aria-hidden="true"
        className="absolute inset-x-0 top-2.5 bottom-0 overflow-hidden rounded-md bg-card"
      />
      <span
        aria-hidden="true"
        className="absolute inset-0 overflow-hidden rounded-md"
      >
        {summary?.previewAssetIds.slice(0, 3).map((id, index) => (
          <FolderImage
            key={id}
            id={id}
            className={folderImageClasses[index] ?? ""}
          />
        ))}
      </span>
      <div className="absolute inset-x-0 top-[54px] bottom-0 flex flex-col justify-center rounded-md bg-accent px-3.5 shadow-[inset_0_0_0_1px_var(--border),0_-6px_12px_#00000059] transition-colors group-focus-within/child:bg-selection group-hover/child:bg-selection">
        <Link
          className="line-clamp-2 pr-7 font-mono text-sm leading-5 font-semibold wrap-break-word outline-none after:absolute after:inset-0 after:rounded-md focus-visible:after:focus-ring"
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
              "truncate font-mono text-xs leading-4 text-subtle-foreground pointer-coarse:pr-7",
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
      <div className="absolute right-1.5 bottom-3">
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
      </div>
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
    case "package": {
      return (
        <CollectionPackageDialog
          collection={target}
          collections={collections}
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

// Counts the whole subtree, Archived Items included; the Items section below
// lists only the direct Active ones.
const CollectionTotal = ({
  overview: { totalItems, archivedItems },
  nested,
}: {
  overview: { totalItems: number; archivedItems: number };
  nested: boolean;
}) => (
  <p className="text-body leading-5 text-muted-foreground">
    <span className="sr-only">Total Items: </span>
    {totalItems}
    {archivedItems > 0 && (
      <span className="text-body-sm">
        {nested && " with child Collections"}, including {archivedItems}{" "}
        archived
      </span>
    )}
  </p>
);

const CollectionPage = ({
  current,
  collections,
}: {
  current: CollectionSummary;
  collections: CollectionSummary[];
}) => {
  usePageTitle(current.name);
  const hydrated = useHydrated();
  const moreButton = useRef<HTMLButtonElement>(null);
  const createButton = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const [opened, setOpened] = useState<OpenAction | null>(null);
  const [showAll, setShowAll] = useState(false);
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
  const open = (next: OpenAction, trigger: HTMLElement | null) => {
    returnFocus.current = trigger;
    setOpened(next);
  };
  const close = () => {
    setOpened(null);
    requestAnimationFrame(() => returnFocus.current?.focus());
  };
  const isSpace = current.parentId === null;
  const spaceInk: CSSProperties & { "--space-ink": string } = {
    "--space-ink": spaceColor(
      collectionLineage(collections, current)[0]?.name ?? ""
    ),
  };
  // Folding away a single Collection would save nothing.
  const folds = children.length > folderLimit + 1;
  const shown = showAll || !folds ? children : children.slice(0, folderLimit);
  return (
    <section className="flex flex-col gap-3 font-sans" style={spaceInk}>
      <header className="flex flex-col gap-1.5">
        <CollectionBreadcrumb collections={collections} current={current} />
        <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2">
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
            {isSpace && (
              <span
                aria-hidden="true"
                className="size-3.5 shrink-0 rounded-xs bg-(--space-ink)"
              />
            )}
            <h1
              tabIndex={-1}
              className="text-h2 leading-9 font-[650] tracking-h2 wrap-anywhere"
            >
              {current.name}
            </h1>
            {overview && (
              <CollectionTotal
                overview={overview}
                nested={children.length > 0}
              />
            )}
            <CollectionPin id={current.id} />
          </div>
          <div className="flex max-w-full shrink-0 flex-wrap gap-2">
            <DialogTrigger
              handle={paletteHandle}
              payload={{ collectionId: current.id }}
              disabled={!hydrated}
              className="inline-flex h-8 max-w-full min-w-0 items-center gap-1.5 rounded-sm border border-border px-2.5 text-body-sm outline-none hover:bg-highlight focus-visible:focus-ring sm:max-w-80"
            >
              <Search aria-hidden="true" className="size-3.5 shrink-0" />
              <span className="truncate">Search in {current.name}</span>
            </DialogTrigger>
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
        </div>
        {guidance?.purpose !== undefined && guidance.purpose !== "" && (
          <p className="text-body leading-5 wrap-anywhere text-muted-foreground">
            {guidance.purpose}
          </p>
        )}
      </header>
      {children.length > 0 && (
        <section aria-label="Collections" className="flex flex-col gap-3">
          <div className="flex min-h-8 flex-wrap items-center justify-between gap-3">
            <h2 className="flex items-baseline gap-2 text-title font-semibold">
              Collections
              <span className="text-body-sm font-normal text-muted-foreground">
                {children.length}
              </span>
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              {folds && (
                <Button
                  variant="outline"
                  aria-expanded={showAll}
                  className="h-8 gap-1.5 border-border px-2.5 font-normal"
                  onClick={() => {
                    setShowAll((value) => !value);
                  }}
                >
                  <ChevronRight
                    aria-hidden="true"
                    className={cn(
                      "size-3.5 transition-transform",
                      showAll && "rotate-90"
                    )}
                  />
                  {showAll ? "Show fewer" : `View all ${children.length}`}
                </Button>
              )}
              <Button
                ref={createButton}
                variant="outline"
                disabled={!hydrated}
                className="h-8 gap-1.5 border-border px-2.5 font-normal"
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
          <ul
            className="grid grid-cols-2 gap-3 sm:flex sm:flex-wrap sm:gap-4"
            aria-label="Child Collections"
          >
            {shown.map((entry) => (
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
        </section>
      )}
      <CollectionItems
        collectionId={current.id}
        onNewCollection={() => {
          open({ action: "create", target: current }, null);
        }}
      />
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
    <NotFound
      trash
      title="Collection not found"
      description="It may have been deleted. Its Items stay in your Library."
    />
  );
};
