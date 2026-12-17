import { useDragDropMonitor, useDragOperation } from "@dnd-kit/react";
import {
  noop,
  useMutation,
  useQueryClient,
  useQuery,
  useSuspenseQuery,
} from "@tanstack/react-query";
import type { UseQueryResult } from "@tanstack/react-query";
import {
  getRouteApi,
  Link,
  useHydrated,
  useNavigate,
} from "@tanstack/react-router";
import { ChevronRight, FileText, GalleryHorizontal, List } from "lucide-react";
import {
  createContext,
  use,
  useCallback,
  useMemo,
  useRef,
  useState,
} from "react";
import type { ReactNode } from "react";

import {
  itemRowIconClassName,
  itemRowLinkClassName,
} from "@/components/layout/item-row-styles";
import { RetryAlert } from "@/components/layout/retry-alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  Item,
  ItemContent,
  ItemMedia,
  ItemTitle,
  ItemDescription,
} from "@/components/ui/item";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useItemActions } from "@/features/collections/hooks/use-item-actions";
import type {
  CollectionSummary,
  CollectionView,
} from "@/features/collections/schemas";
import { collectionView } from "@/features/collections/schemas";
import { CollectionItemDialog } from "@/features/collections/ui/components/collection-item-dialog";
import {
  ItemDragFeedback,
  readCollectionDrop,
  readItemDrag,
  useItemDrag,
} from "@/features/collections/ui/components/item-drag";
import { ItemMenu } from "@/features/collections/ui/components/item-menu";
import { ItemSelectionBar } from "@/features/collections/ui/components/item-selection-bar";
import { GalleryPreview } from "@/features/items/public";
import type {
  BrowseItemSummary,
  GalleryItemPreview,
} from "@/features/items/schemas";
import { validityLabels } from "@/features/items/schemas";
import { rpcQuery } from "@/lib/orpc/query";
import { cn } from "@/lib/utils";

const viewLabels = { list: "List", gallery: "Gallery" } as const;
const DeprecatedBadge = ({ entry }: { entry: BrowseItemSummary }) =>
  entry.validity === "deprecated" ? (
    <Badge variant="secondary">{validityLabels.deprecated}</Badge>
  ) : null;

const collectionRoute = getRouteApi("/_owner/collections/$collectionId");

interface ItemSelection {
  current: CollectionSummary;
  collections: CollectionSummary[];
  selected: Set<string>;
  toggle: (id: string) => void;
}

const SelectionContext = createContext<ItemSelection | null>(null);

const useSelection = () => {
  const selection = use(SelectionContext);
  if (!selection) {
    throw new Error("Item cards render inside CollectionItems.");
  }
  return selection;
};

// A real link to the Item page (new tab, copy link) that opens the Item modal
// over the Collection on a plain click. While Items are selected, a plain
// click toggles the selection instead. Dragging it moves the Item, or the
// whole selection when the Item is part of it.
const ItemCardLink = ({
  entry,
  className,
  onOpenMenu,
}: {
  entry: BrowseItemSummary;
  className: string;
  // A right click on the card opens its Item menu.
  onOpenMenu: () => void;
}) => {
  const { collectionId } = collectionRoute.useParams();
  const { page } = collectionRoute.useSearch();
  const navigate = useNavigate();
  const { selected, toggle } = useSelection();
  const { ref } = useItemDrag(entry.id, {
    itemIds: selected.has(entry.id) ? [...selected] : [entry.id],
    fromCollectionId: collectionId,
    title: entry.title,
  });
  return (
    <Link
      ref={ref}
      className={className}
      data-item-card={entry.id}
      params={{ itemId: entry.id }}
      search={{ from: collectionId, fromPage: page }}
      to="/items/$itemId"
      onContextMenu={(event) => {
        event.preventDefault();
        onOpenMenu();
      }}
      onClick={(event) => {
        if (
          event.button !== 0 ||
          event.metaKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.altKey
        ) {
          return;
        }
        event.preventDefault();
        if (selected.size > 0) {
          toggle(entry.id);
          return;
        }
        navigate({
          to: ".",
          search: (previous) => ({ ...previous, item: entry.id }),
          resetScroll: false,
        }).catch(noop);
      }}
    >
      {entry.title}
    </Link>
  );
};

// Corner checkbox, action menu and right click shared by gallery and list
// cards. The checkbox appears on hover or focus and stays while selecting.
const SelectableItem = ({
  entry,
  className,
  children,
  checkboxClassName,
  menuClassName,
}: {
  entry: BrowseItemSummary;
  className?: string;
  children: (state: {
    selected: boolean;
    dragged: boolean;
    handleOpenMenu: () => void;
  }) => ReactNode;
  checkboxClassName: string;
  menuClassName: string;
}) => {
  const { page } = collectionRoute.useSearch();
  const hydrated = useHydrated();
  const { current, collections, selected, toggle } = useSelection();
  const { source } = useDragOperation();
  const drag = readItemDrag(source?.data);
  const anchor = useRef<HTMLLIElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const isSelected = selected.has(entry.id);
  const dragged = drag.success && drag.data.itemIds.includes(entry.id);
  return (
    <li ref={anchor} className={cn("group relative min-w-0", className)}>
      {children({
        selected: isSelected,
        dragged,
        handleOpenMenu: () => {
          setMenuOpen(true);
        },
      })}
      <Checkbox
        aria-label={`Select ${entry.title}`}
        checked={isSelected}
        disabled={!hydrated}
        onCheckedChange={() => {
          toggle(entry.id);
        }}
        className={cn(
          "absolute z-10 size-5 rounded-sm border-[1.5px] border-border-strong bg-black/30 data-checked:border-foreground data-checked:bg-foreground data-checked:text-background data-checked:hover:border-foreground data-checked:hover:bg-foreground [&_svg]:size-3!",
          selected.size === 0 &&
            "opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100",
          checkboxClassName
        )}
      />
      <div className={cn("absolute z-10", menuClassName)}>
        <ItemMenu
          item={entry}
          current={current}
          collections={collections}
          page={page}
          anchor={anchor}
          open={menuOpen}
          onOpenChange={setMenuOpen}
        />
      </div>
    </li>
  );
};

const GalleryItems = ({
  items,
  gallery,
}: {
  items: BrowseItemSummary[];
  gallery: GalleryItemPreview[];
}) => {
  const previews = new Map(gallery.map((preview) => [preview.id, preview]));
  return (
    <ul
      aria-label="Collection Items"
      className="grid grid-cols-1 gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
    >
      {items.map((entry) => {
        const preview = previews.get(entry.id);
        const url = preview?.url ?? undefined;
        const host =
          url === undefined
            ? undefined
            : URL.parse(url)?.hostname.replace(/^www\./u, "");
        const filenames = new Set(preview?.files);
        if (
          preview?.filename !== undefined &&
          preview.filename !== null &&
          preview.filename !== ""
        ) {
          filenames.add(preview.filename);
        }
        const fileCount = filenames.size;
        return (
          <SelectableItem
            key={entry.id}
            entry={entry}
            checkboxClassName="top-2.5 left-2.5"
            menuClassName="top-2 right-2"
          >
            {({ selected, dragged, handleOpenMenu }) => (
              <Card
                className={cn(
                  "relative h-full gap-0 overflow-visible rounded-xl border-0 bg-transparent py-0 shadow-none ring-0",
                  dragged && "opacity-30"
                )}
              >
                <GalleryPreview
                  key={entry.previewAssetId}
                  entry={entry}
                  preview={preview}
                  cornerControl
                  className={cn(
                    selected &&
                      "shadow-[0_0_0_3px_var(--background),0_0_0_5px_var(--foreground)]"
                  )}
                />
                <CardContent className="space-y-0.5 px-0 pt-2.5">
                  <ItemCardLink
                    className={`${itemRowLinkClassName} block text-body-sm font-semibold`}
                    entry={entry}
                    onOpenMenu={handleOpenMenu}
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    {entry.itemType !== null && (
                      <span className="text-xs text-muted-foreground">
                        {entry.itemType}
                        {host !== undefined && ` · ${host}`}
                        {entry.itemType === "Reusable Part" &&
                          fileCount > 0 &&
                          ` · ${fileCount} ${fileCount === 1 ? "file" : "files"}`}
                        {entry.itemType === "Principle" &&
                          preview &&
                          preview.relatedCount > 0 &&
                          ` · ${preview.relatedCount} ${preview.relatedCount === 1 ? "Item" : "Items"}`}
                        {entry.validity === "verified" && " · Verified"}
                      </span>
                    )}
                    <DeprecatedBadge entry={entry} />
                  </div>
                </CardContent>
              </Card>
            )}
          </SelectableItem>
        );
      })}
    </ul>
  );
};

const ListItems = ({ items }: { items: BrowseItemSummary[] }) => (
  <Card className="py-0">
    <ul className="divide-y" aria-label="Collection Items">
      {items.map((entry) => (
        <SelectableItem
          key={entry.id}
          entry={entry}
          checkboxClassName="top-1/2 left-1.5 -translate-y-1/2"
          menuClassName="top-1/2 right-10 -translate-y-1/2"
        >
          {({ selected, dragged, handleOpenMenu }) => (
            <Item
              render={<div />}
              className={cn(
                "min-w-0 flex-nowrap gap-3 rounded-none border-0 p-4 pl-9 focus-within:bg-highlight hover:bg-highlight",
                selected &&
                  "bg-selection outline-2 -outline-offset-2 outline-foreground",
                dragged && "opacity-30"
              )}
            >
              <ItemMedia variant="icon" className={itemRowIconClassName}>
                <FileText aria-hidden="true" />
              </ItemMedia>
              <ItemContent className="min-w-0">
                <ItemTitle className="line-clamp-none flex w-full min-w-0 flex-wrap gap-2">
                  <ItemCardLink
                    className={itemRowLinkClassName}
                    entry={entry}
                    onOpenMenu={handleOpenMenu}
                  />
                  {entry.itemType !== null && (
                    <span className="text-label text-muted-foreground">
                      {entry.itemType}
                    </span>
                  )}
                  <DeprecatedBadge entry={entry} />
                </ItemTitle>
                {entry.description !== null && entry.description !== "" && (
                  <ItemDescription className="wrap-break-word">
                    {entry.description}
                  </ItemDescription>
                )}
              </ItemContent>
              <ChevronRight
                aria-hidden="true"
                className="size-4 shrink-0 text-muted-foreground group-hover:text-foreground"
              />
            </Item>
          )}
        </SelectableItem>
      ))}
    </ul>
  </Card>
);

const BrowseResults = ({
  items,
  gallery,
  view,
  page,
}: {
  items: BrowseItemSummary[];
  gallery: GalleryItemPreview[];
  view: CollectionView;
  page: number;
}) => {
  if (items.length > 0) {
    return view === "gallery" ? (
      <GalleryItems items={items} gallery={gallery} />
    ) : (
      <ListItems items={items} />
    );
  }
  if (page > 0) {
    return <p>No Items on this page.</p>;
  }
  return (
    <Empty className="border bg-card py-8">
      <EmptyHeader>
        <EmptyMedia variant="icon" className="size-12 text-muted-foreground">
          <FileText aria-hidden="true" className="size-6" />
        </EmptyMedia>
        <EmptyTitle>No Items yet</EmptyTitle>
        <EmptyDescription>
          Use New Item, paste content, or drop a file here to start this
          Collection.
        </EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
};

const BrowsePageContent = ({
  query,
  view,
  page,
  hydrated,
}: {
  query: UseQueryResult<{
    items: BrowseItemSummary[];
    gallery: GalleryItemPreview[];
  }>;
  view: CollectionView | undefined;
  page: number;
  hydrated: boolean;
}) => {
  if (query.isPending || (query.isError && !hydrated)) {
    return <output>Loading Items…</output>;
  }
  if (query.isError) {
    return (
      <Card>
        <CardContent>
          <RetryAlert
            message="Unable to load Items."
            pending={query.isFetching}
            onRetry={() => {
              void query.refetch();
            }}
          />
        </CardContent>
      </Card>
    );
  }
  return view === undefined ? null : (
    <BrowseResults
      items={query.data.items}
      gallery={query.data.gallery}
      view={view}
      page={page}
    />
  );
};

const DefaultViewControl = ({
  view,
  defaultView,
  disabled,
  onSave,
}: {
  view: CollectionView;
  defaultView: CollectionView;
  disabled: boolean;
  onSave: () => void;
}) => (
  <div className="flex flex-wrap items-center gap-2">
    <span className="text-xs text-muted-foreground" aria-live="polite">
      Default view: {viewLabels[defaultView]}
    </span>
    <Button
      size="sm"
      variant="outline"
      disabled={disabled || view === defaultView}
      onClick={onSave}
    >
      Set as default
    </Button>
  </div>
);

const BrowsePagination = ({
  page,
  hasNext,
  pending,
  hydrated,
  onPageChange,
}: {
  page: number;
  hasNext: boolean;
  pending: boolean;
  hydrated: boolean;
  onPageChange: (page: number) => void;
}) => {
  if (!hasNext && page === 0) {
    return null;
  }
  return (
    <nav
      aria-label="Item pages"
      className="flex flex-wrap items-center justify-between gap-2"
    >
      <Button
        variant="outline"
        disabled={!hydrated || pending || page === 0}
        onClick={() => {
          onPageChange(page - 1);
        }}
      >
        Previous page
      </Button>
      <span className="text-sm text-muted-foreground" aria-live="polite">
        Page {page + 1}
      </span>
      <Button
        variant="outline"
        disabled={!hydrated || !hasNext}
        onClick={() => {
          onPageChange(page + 1);
        }}
      >
        Next page
      </Button>
    </nav>
  );
};

// Owns the Item selection of this Collection page and moves dragged Items to
// the Collection they are dropped on.
const useItemSelection = (current: CollectionSummary) => {
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const actions = useItemActions();
  const { source } = useDragOperation();
  const clear = () => {
    setSelected(new Set());
  };
  const toggle = useCallback((id: string) => {
    setSelected((previous) => {
      const next = new Set(previous);
      if (!next.delete(id)) {
        next.add(id);
      }
      return next;
    });
  }, []);
  useDragDropMonitor({
    onDragEnd: ({ canceled, operation }) => {
      const dragged = readItemDrag(operation.source?.data);
      const target = readCollectionDrop(operation.target?.data);
      if (
        canceled ||
        !dragged.success ||
        !target.success ||
        dragged.data.fromCollectionId !== current.id ||
        target.data.collectionId === current.id
      ) {
        return;
      }
      const { itemIds } = dragged.data;
      const moveDropped = async () => {
        const moved = await actions.move(
          {
            itemIds,
            fromCollectionId: current.id,
            toCollectionId: target.data.collectionId,
          },
          target.data.name
        );
        if (moved) {
          setSelected(
            (previous) =>
              new Set([...previous].filter((id) => !itemIds.includes(id)))
          );
        }
      };
      void moveDropped();
    },
  });
  return {
    selected,
    dragging: readItemDrag(source?.data).success,
    toggle,
    handleSelectAll: (ids: string[]) => {
      setSelected(new Set(ids));
    },
    handleClear: clear,
  };
};

export const CollectionItems = ({ collectionId }: { collectionId: string }) => {
  const { data: collections } = useSuspenseQuery(
    rpcQuery.collections.list.queryOptions()
  );
  const current = collections.find((entry) => entry.id === collectionId);
  return current ? (
    <CollectionItemsSection current={current} collections={collections} />
  ) : null;
};

const CollectionItemsSection = ({
  current,
  collections,
}: {
  current: CollectionSummary;
  collections: CollectionSummary[];
}) => {
  const collectionId = current.id;
  const hydrated = useHydrated();
  const client = useQueryClient();
  const selection = useItemSelection(current);
  const [viewOverride, setViewOverride] = useState<CollectionView | null>(null);
  const { page = 0, item } = collectionRoute.useSearch();
  const navigate = useNavigate();
  const query = useQuery(
    rpcQuery.collections.listItems.queryOptions({
      input: { id: collectionId, page },
    })
  );
  const { data, isError, isPending } = query;
  const view = viewOverride ?? data?.defaultView;
  const saveDefault = useMutation(
    rpcQuery.collections.setDefaultView.mutationOptions({
      onSuccess: async ({ id, defaultView }) => {
        const filters = {
          queryKey: rpcQuery.collections.listItems.key({ input: { id } }),
        };
        // Acknowledged preference applies to all cached pages of this Collection.
        await client.cancelQueries(filters);
        client.setQueriesData<NonNullable<typeof data>>(
          filters,
          (cached) => cached && { ...cached, defaultView }
        );
        await client.invalidateQueries(filters);
      },
    })
  );
  const { selected, toggle } = selection;
  const context = useMemo(
    () => ({ current, collections, selected, toggle }),
    [current, collections, selected, toggle]
  );
  return (
    <SelectionContext value={context}>
      <section aria-label="Items" className="space-y-4">
        <div className="group/items flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-body font-semibold">
            Items{" "}
            {data && (
              <span className="text-xs font-normal text-muted-foreground">
                {data.overview.directItems}
              </span>
            )}
          </h2>
          <div className="flex flex-wrap items-center gap-3 opacity-0 transition-opacity group-focus-within/items:opacity-100 group-hover/items:opacity-100 pointer-coarse:opacity-100">
            <ToggleGroup
              aria-label="Collection view"
              disabled={!hydrated || !data}
              value={view === undefined ? [] : [view]}
              onValueChange={(values) => {
                const next = collectionView.safeParse(values[0]);
                if (next.success) {
                  setViewOverride(next.data);
                }
              }}
              variant="outline"
              spacing={0}
            >
              <ToggleGroupItem value="gallery">
                <GalleryHorizontal aria-hidden="true" />
                Gallery
              </ToggleGroupItem>
              <ToggleGroupItem value="list">
                <List aria-hidden="true" />
                List
              </ToggleGroupItem>
            </ToggleGroup>
            {data && view !== undefined && (
              <DefaultViewControl
                view={view}
                defaultView={data.defaultView}
                disabled={!hydrated || saveDefault.isPending || isError}
                onSave={() => {
                  saveDefault.mutate({ id: collectionId, defaultView: view });
                }}
              />
            )}
          </div>
        </div>
        {saveDefault.isError && (
          <p role="alert" className="text-sm text-destructive">
            Unable to save default view. Try again.
          </p>
        )}
        <BrowsePageContent
          query={query}
          view={view}
          page={page}
          hydrated={hydrated}
        />
        <BrowsePagination
          page={page}
          hasNext={!isError && data?.hasNext === true}
          pending={isPending}
          hydrated={hydrated}
          onPageChange={(next) => {
            navigate({
              to: ".",
              search: (previous) => ({
                ...previous,
                page: next === 0 ? undefined : next,
              }),
            }).catch(noop);
          }}
        />
        <CollectionItemDialog
          collectionId={collectionId}
          page={page}
          itemId={item}
        />
        <ItemDragFeedback />
        {selection.selected.size > 0 && !selection.dragging && (
          <ItemSelectionBar
            current={current}
            collections={collections}
            selected={[...selection.selected]}
            directItems={data?.overview.directItems ?? selection.selected.size}
            onSelectAll={selection.handleSelectAll}
            onClear={selection.handleClear}
          />
        )}
      </section>
    </SelectionContext>
  );
};
