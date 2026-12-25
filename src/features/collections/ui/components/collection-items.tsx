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
  Navigate,
  useHydrated,
  useNavigate,
} from "@tanstack/react-router";
import {
  ChevronDown,
  FolderPlus,
  LayoutGrid,
  List,
  Plus,
  Search,
} from "lucide-react";
import {
  createContext,
  use,
  useCallback,
  useMemo,
  useRef,
  useState,
} from "react";
import type { ReactNode } from "react";

import { itemRowLinkClassName } from "@/components/layout/item-row-styles";
import { RetryAlert } from "@/components/layout/retry-alert";
import { keepPageFocus } from "@/components/layout/route-focus";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
import {
  HighlightedCode,
  savedLink,
  SavedLinkFace,
  useNewItem,
} from "@/features/items/public";
import type {
  BrowseItemSummary,
  GalleryItemPreview,
} from "@/features/items/schemas";
import { itemPageSize, validityLabels } from "@/features/items/schemas";
import { rpcQuery } from "@/lib/orpc/query";
import { cn } from "@/lib/utils";

const viewLabels = { list: "List", gallery: "Gallery" } as const;

const collectionRoute = getRouteApi("/_owner/collections/$collectionId");

interface ItemSelection {
  current: CollectionSummary;
  collections: CollectionSummary[];
  selected: Set<string>;
  // With `extend` (Shift), everything from the last toggled Item to this one.
  toggle: (id: string, extend?: boolean) => void;
  deselect: (ids: string[]) => void;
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
        const selecting = selected.size > 0;
        if (
          event.button !== 0 ||
          event.metaKey ||
          event.ctrlKey ||
          event.altKey ||
          (event.shiftKey && !selecting)
        ) {
          return;
        }
        event.preventDefault();
        if (selecting) {
          toggle(entry.id, event.shiftKey);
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
  const { current, collections, selected, toggle, deselect } = useSelection();
  const { source } = useDragOperation();
  const drag = readItemDrag(source?.data);
  const anchor = useRef<HTMLLIElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const isSelected = selected.has(entry.id);
  const dragged = drag.success && drag.data.itemIds.includes(entry.id);
  return (
    <li
      ref={anchor}
      data-selecting={selected.size > 0 || undefined}
      className={cn(
        "group relative min-w-0 data-selecting:select-none",
        className
      )}
    >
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
        onCheckedChange={(_, { event }) => {
          toggle(entry.id, "shiftKey" in event && event.shiftKey === true);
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
          onLeave={() => {
            deselect([entry.id]);
          }}
        />
      </div>
    </li>
  );
};

// "Reference · linear.app", "Reusable Part · 3 files".
const itemMeta = (
  entry: BrowseItemSummary,
  preview: GalleryItemPreview | undefined
) => {
  const parts: string[] = [entry.itemType ?? "No type"];
  const host = URL.parse(preview?.url ?? "")?.hostname.replace(/^www\./u, "");
  const files = new Set(preview?.files);
  const filename = preview?.filename;
  if (filename !== undefined && filename !== null && filename !== "") {
    files.add(filename);
  }
  if (host !== undefined && host !== "") {
    parts.push(host);
  } else if (entry.itemType === "Reusable Part" && files.size > 0) {
    parts.push(`${files.size} ${files.size === 1 ? "file" : "files"}`);
  } else if (preview && preview.relatedCount > 0) {
    parts.push(`${preview.relatedCount} related`);
  }
  if (entry.validity === "verified") {
    parts.push("Verified");
  }
  return parts.join(" · ");
};

const DeprecatedPill = ({ entry }: { entry: BrowseItemSummary }) =>
  entry.validity === "deprecated" ? (
    <span className="flex h-5 shrink-0 items-center rounded-full border border-border-badge px-2 text-caption font-medium text-muted-foreground">
      {validityLabels.deprecated}
    </span>
  ) : null;

// Makes room for the checkbox whenever it shows.
const besideCheckbox =
  "group-focus-within:pl-5 group-hover:pl-5 group-data-selecting:pl-5 pointer-coarse:pl-5";

// The card's preview: saved image, code with its filename, or the opening
// text under the Item type.
const CardPreview = ({
  entry,
  preview,
  className,
}: {
  entry: BrowseItemSummary;
  preview: GalleryItemPreview | undefined;
  className?: string;
}) => {
  const [failed, setFailed] = useState(false);
  const frame = cn(
    "h-32 overflow-hidden rounded-md",
    entry.validity === "deprecated" && "opacity-70",
    className
  );
  if (entry.previewAssetId !== null && !failed) {
    return (
      <div className={cn(frame, "bg-card")}>
        <img
          alt={`Preview of ${entry.title}`}
          className="size-full object-cover"
          loading="lazy"
          src={`/api/assets/${entry.previewAssetId}?view=thumbnail`}
          onError={() => {
            setFailed(true);
          }}
        />
      </div>
    );
  }
  if (preview?.code !== null && preview?.code !== undefined) {
    return (
      <div
        aria-hidden="true"
        className={cn(frame, "flex flex-col gap-2 bg-code p-3.5")}
      >
        <span
          className={cn(
            "shrink-0 truncate text-body-sm text-muted-foreground",
            besideCheckbox
          )}
        >
          {preview.filename ?? "Code"}
        </span>
        <HighlightedCode
          text={preview.code}
          language={preview.language ?? ""}
          label={entry.title}
          preview
          className="min-h-0 overflow-hidden border-0 bg-transparent p-0 font-mono text-body leading-5 whitespace-pre"
        />
      </div>
    );
  }
  if (preview && preview.excerpt !== "") {
    return (
      <div
        aria-hidden="true"
        className={cn(frame, "flex flex-col gap-2 bg-card p-3.5")}
      >
        <p className={cn("text-body-sm text-muted-foreground", besideCheckbox)}>
          {entry.itemType ?? "Item"}
        </p>
        <p className="truncate text-title font-semibold">
          {preview.heading ?? entry.title}
        </p>
        <p className="line-clamp-2 text-body leading-5 text-muted-foreground">
          {preview.excerpt}
        </p>
      </div>
    );
  }
  const link = savedLink(preview);
  if (link) {
    return (
      <div className={cn(frame, "bg-card")}>
        <SavedLinkFace
          link={link}
          className="justify-start px-3.5 py-3.5"
          iconClassName="group-focus-within:ml-5 group-hover:ml-5 group-data-selecting:ml-5 pointer-coarse:ml-5"
        />
      </div>
    );
  }
  return (
    <div
      aria-hidden="true"
      className={cn(frame, "flex flex-col justify-end gap-1 bg-card p-4")}
    >
      <p className="text-body-sm text-subtle-foreground">
        {entry.itemType ?? "Item"}
      </p>
      <p className="truncate text-title font-semibold text-subtle-foreground">
        {entry.title}
      </p>
    </div>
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
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-[1.43fr_1fr_1fr]"
    >
      {items.map((entry) => {
        const preview = previews.get(entry.id);
        return (
          <SelectableItem
            key={entry.id}
            entry={entry}
            checkboxClassName="top-2.5 left-2.5"
            menuClassName="top-2 right-2"
          >
            {({ selected, dragged, handleOpenMenu }) => (
              <div
                className={cn(
                  "flex min-w-0 flex-col gap-1.5",
                  dragged && "opacity-30"
                )}
              >
                <CardPreview
                  key={entry.previewAssetId}
                  entry={entry}
                  preview={preview}
                  className={cn(
                    selected &&
                      "shadow-[0_0_0_3px_var(--background),0_0_0_5px_var(--foreground)]"
                  )}
                />
                <div className="flex min-w-0 flex-col gap-0.5">
                  <ItemCardLink
                    className={`${itemRowLinkClassName} block truncate text-title font-semibold`}
                    entry={entry}
                    onOpenMenu={handleOpenMenu}
                  />
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="truncate text-body-sm text-muted-foreground">
                      {itemMeta(entry, preview)}
                    </span>
                    <DeprecatedPill entry={entry} />
                  </div>
                </div>
              </div>
            )}
          </SelectableItem>
        );
      })}
    </ul>
  );
};

const listDate = new Intl.DateTimeFormat("en", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

const ListItems = ({
  items,
  gallery,
}: {
  items: BrowseItemSummary[];
  gallery: GalleryItemPreview[];
}) => {
  const previews = new Map(gallery.map((preview) => [preview.id, preview]));
  return (
    <ul aria-label="Collection Items" className="flex flex-col">
      {items.map((entry) => {
        const deprecated = entry.validity === "deprecated";
        // Without a description the title has the row to itself.
        const described = (entry.description ?? "") !== "";
        return (
          <SelectableItem
            key={entry.id}
            entry={entry}
            className="border-t border-border max-md:pl-7"
            checkboxClassName="top-1/2 left-0 -translate-y-1/2 md:-left-9"
            menuClassName="top-1/2 right-0 -translate-y-1/2 md:right-16"
          >
            {({ selected, dragged, handleOpenMenu }) => (
              <div
                className={cn(
                  "flex min-h-13 items-center gap-4 rounded-md py-1 focus-within:bg-highlight hover:bg-highlight max-md:-mx-1.5 max-md:px-1.5 md:-mx-3 md:px-3",
                  selected && "bg-selection",
                  dragged && "opacity-30"
                )}
              >
                <div
                  className={cn(
                    "flex min-w-0 flex-1 flex-col max-md:pr-8",
                    described && "md:w-1/2 md:flex-none"
                  )}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <ItemCardLink
                      className={cn(
                        itemRowLinkClassName,
                        "text-title leading-6 font-semibold max-md:line-clamp-2 md:truncate",
                        deprecated && "text-muted-foreground"
                      )}
                      entry={entry}
                      onOpenMenu={handleOpenMenu}
                    />
                    <DeprecatedPill entry={entry} />
                  </div>
                  <span className="truncate text-body-sm leading-4 text-muted-foreground">
                    {itemMeta(entry, previews.get(entry.id))}
                    <span className="md:hidden">
                      {" · "}
                      {listDate.format(new Date(entry.createdAt))}
                    </span>
                  </span>
                </div>
                <p
                  className={cn(
                    "hidden min-w-0 truncate text-body leading-5",
                    described && "flex-1 md:block",
                    deprecated
                      ? "text-subtle-foreground"
                      : "text-muted-foreground"
                  )}
                >
                  {entry.description}
                </p>
                <time
                  dateTime={entry.createdAt}
                  className="w-12 shrink-0 text-right font-mono text-body-sm text-muted-foreground max-md:hidden"
                >
                  {listDate.format(new Date(entry.createdAt))}
                </time>
              </div>
            )}
          </SelectableItem>
        );
      })}
    </ul>
  );
};

const BrowseResults = ({
  items,
  gallery,
  total,
  view,
  page,
  name,
  nested,
  onNewCollection,
}: {
  // Items that sit only in the child Collections.
  nested: number;
  items: BrowseItemSummary[];
  gallery: GalleryItemPreview[];
  total: number;
  view: CollectionView;
  page: number;
  name: string;
  onNewCollection: () => void;
}) => {
  const newItem = useNewItem();
  if (items.length > 0) {
    return view === "gallery" ? (
      <GalleryItems items={items} gallery={gallery} />
    ) : (
      <ListItems items={items} gallery={gallery} />
    );
  }
  if (page > 0) {
    // The last Item of this page left the Collection.
    return (
      <Navigate
        to="."
        search={(previous) => ({
          ...previous,
          page:
            Math.max(0, Math.min(page, Math.ceil(total / itemPageSize)) - 1) ||
            undefined,
        })}
        replace
      />
    );
  }
  return (
    <div className="flex flex-col items-center gap-5 pt-12 pb-40 text-center">
      <div className="flex flex-col gap-1">
        <h2 className="text-title font-semibold wrap-anywhere">
          {nested > 0
            ? `No Items directly in ${name}`
            : `No Items in ${name} yet`}
        </h2>
        <p className="text-body text-muted-foreground">
          {nested > 0
            ? `${nested} ${nested === 1 ? "Item is" : "Items are"} in the Collections above.`
            : "Items appear here once you add them to this Collection."}
        </p>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        <Button
          disabled={newItem === null}
          className="h-8 gap-1.5 px-3 font-semibold"
          {...newItem}
        >
          <Plus aria-hidden="true" />
          New Item
        </Button>
        <Button
          variant="outline"
          className="h-8 gap-1.5 border-border px-2.5 font-normal"
          onClick={onNewCollection}
        >
          <FolderPlus aria-hidden="true" />
          New Collection
        </Button>
      </div>
    </div>
  );
};

const BrowsePageContent = ({
  query,
  view,
  page,
  hydrated,
  name,
  onNewCollection,
}: {
  query: UseQueryResult<{
    items: BrowseItemSummary[];
    gallery: GalleryItemPreview[];
    overview: { directItems: number; totalItems: number };
  }>;
  view: CollectionView | undefined;
  page: number;
  hydrated: boolean;
  name: string;
  onNewCollection: () => void;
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
      total={query.data.overview.directItems}
      nested={query.data.overview.totalItems - query.data.overview.directItems}
      view={view}
      page={page}
      name={name}
      onNewCollection={onNewCollection}
    />
  );
};

const toolbarButton =
  "h-8 gap-1.5 border-border px-2.5 font-normal data-pressed:bg-selection aria-pressed:bg-selection";

// The saved default view of this Collection, chosen from a menu.
const DefaultViewControl = ({
  defaultView,
  disabled,
  onSave,
}: {
  defaultView: CollectionView;
  disabled: boolean;
  onSave: (view: CollectionView) => void;
}) => (
  <DropdownMenu>
    <DropdownMenuTrigger
      disabled={disabled}
      render={<Button variant="outline" className={toolbarButton} />}
    >
      <ChevronDown aria-hidden="true" />
      Default view
      <span className="sr-only">: {viewLabels[defaultView]}</span>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" className="w-52">
      <DropdownMenuGroup>
        <DropdownMenuLabel>Open this Collection in</DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={defaultView}
          onValueChange={(value: CollectionView) => {
            onSave(value);
          }}
        >
          {collectionView.options.map((value) => (
            <DropdownMenuRadioItem key={value} value={value} closeOnClick>
              {viewLabels[value]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuGroup>
    </DropdownMenuContent>
  </DropdownMenu>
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

// An empty Collection without child Collections shows only its empty state;
// a Space with Collections explains that only its direct Items are listed.
const itemsLayout = (
  current: CollectionSummary,
  collections: CollectionSummary[],
  itemCount: number | undefined,
  page: number
) => {
  const hasChildren = collections.some(
    (entry) => entry.parentId === current.id
  );
  return {
    bare: itemCount === 0 && page === 0 && !hasChildren,
    spaceFootnote:
      current.parentId === null && hasChildren && (itemCount ?? 0) > 0,
  };
};

const ItemsToolbar = ({
  count,
  view,
  defaultView,
  disabled,
  saving,
  onView,
  onSaveDefault,
}: {
  count: number | undefined;
  view: CollectionView | undefined;
  defaultView: CollectionView | undefined;
  disabled: boolean;
  saving: boolean;
  onView: (view: CollectionView) => void;
  onSaveDefault: (view: CollectionView) => void;
}) => (
  <div className="flex min-h-8 flex-wrap items-center justify-between gap-3">
    <h2 className="flex items-baseline gap-2 text-title font-semibold">
      Items
      {count !== undefined && (
        <span className="text-body-sm font-normal text-muted-foreground">
          {count}
        </span>
      )}
    </h2>
    <div className="flex flex-wrap items-center gap-1.5">
      <ToggleGroup
        aria-label="Collection view"
        disabled={disabled}
        value={view === undefined ? [] : [view]}
        onValueChange={(values) => {
          const next = collectionView.safeParse(values[0]);
          if (next.success) {
            onView(next.data);
          }
        }}
        variant="outline"
        spacing={1.5}
      >
        <ToggleGroupItem value="gallery" className={toolbarButton}>
          <LayoutGrid aria-hidden="true" />
          Gallery
        </ToggleGroupItem>
        <ToggleGroupItem value="list" className={toolbarButton}>
          <List aria-hidden="true" />
          List
        </ToggleGroupItem>
      </ToggleGroup>
      {defaultView !== undefined && (
        <DefaultViewControl
          defaultView={defaultView}
          disabled={disabled || saving}
          onSave={onSaveDefault}
        />
      )}
    </div>
  </div>
);

// Owns the Item selection of this Collection page and moves dragged Items to
// the Collection they are dropped on.
const useItemSelection = (
  current: CollectionSummary,
  items: BrowseItemSummary[] | undefined
) => {
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  // Where a Shift range starts.
  const anchor = useRef<string | null>(null);
  const actions = useItemActions();
  const { source } = useDragOperation();
  const clear = () => {
    setSelected(new Set());
    // The selection bar leaves with its buttons.
    keepPageFocus();
  };
  const toggle = useCallback(
    (id: string, extend = false) => {
      const ids = items?.map((entry) => entry.id) ?? [];
      // An emptied selection leaves nothing to extend.
      const from =
        extend && selected.size > 0 ? ids.indexOf(anchor.current ?? "") : -1;
      const to = ids.indexOf(id);
      if (from !== -1 && to !== -1) {
        const range = ids.slice(Math.min(from, to), Math.max(from, to) + 1);
        setSelected((previous) => new Set([...previous, ...range]));
        return;
      }
      anchor.current = id;
      setSelected((previous) => {
        const next = new Set(previous);
        if (!next.delete(id)) {
          next.add(id);
        }
        return next;
      });
    },
    [items, selected.size]
  );
  const deselect = useCallback((ids: string[]) => {
    setSelected(
      (previous) => new Set([...previous].filter((id) => !ids.includes(id)))
    );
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
          deselect(itemIds);
        }
      };
      void moveDropped();
    },
  });
  return {
    selected,
    dragging: readItemDrag(source?.data).success,
    toggle,
    deselect,
    handleSelectAll: (ids: string[]) => {
      setSelected(new Set(ids));
    },
    handleClear: clear,
  };
};

export const CollectionItems = ({
  collectionId,
  onNewCollection,
}: {
  collectionId: string;
  onNewCollection: () => void;
}) => {
  const { data: collections } = useSuspenseQuery(
    rpcQuery.collections.list.queryOptions()
  );
  const current = collections.find((entry) => entry.id === collectionId);
  return current ? (
    <CollectionItemsSection
      current={current}
      collections={collections}
      onNewCollection={onNewCollection}
    />
  ) : null;
};

const CollectionItemsSection = ({
  current,
  collections,
  onNewCollection,
}: {
  current: CollectionSummary;
  collections: CollectionSummary[];
  onNewCollection: () => void;
}) => {
  const collectionId = current.id;
  const hydrated = useHydrated();
  const client = useQueryClient();
  const [viewOverride, setViewOverride] = useState<CollectionView | null>(null);
  const { page = 0, item } = collectionRoute.useSearch();
  const navigate = useNavigate();
  const query = useQuery(
    rpcQuery.collections.listItems.queryOptions({
      input: { id: collectionId, page },
    })
  );
  const { data, isError, isPending } = query;
  const selection = useItemSelection(current, data?.items);
  const view = viewOverride ?? data?.defaultView;
  const { bare, spaceFootnote } = itemsLayout(
    current,
    collections,
    data?.items.length,
    page
  );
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
  const { selected, toggle, deselect } = selection;
  const context = useMemo(
    () => ({ current, collections, selected, toggle, deselect }),
    [current, collections, selected, toggle, deselect]
  );
  return (
    <SelectionContext value={context}>
      <section
        aria-label="Items"
        className={cn(
          "flex flex-col gap-3 border-t pt-2",
          bare ? "mt-3 border-divider" : "border-border"
        )}
      >
        {!bare && (
          <ItemsToolbar
            count={data?.overview.directItems}
            view={view}
            defaultView={data?.defaultView}
            disabled={!hydrated || !data}
            saving={saveDefault.isPending || isError}
            onView={setViewOverride}
            onSaveDefault={(defaultView) => {
              setViewOverride(defaultView);
              saveDefault.mutate({ id: collectionId, defaultView });
            }}
          />
        )}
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
          name={current.name}
          onNewCollection={onNewCollection}
        />
        {spaceFootnote && (
          <p className="flex items-center gap-2 border-t border-divider pt-3 text-body-sm text-muted-foreground">
            <Search
              aria-hidden="true"
              className="size-4 shrink-0 text-subtle-foreground"
            />
            Only Items placed directly in {current.name} are listed here. Items
            inside its Collections are found with Search in {current.name}.
          </p>
        )}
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
