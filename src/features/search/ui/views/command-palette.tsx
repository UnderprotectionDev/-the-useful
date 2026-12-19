import { HotkeysProvider, useHotkey } from "@tanstack/react-hotkeys";
import { useDebouncedValue } from "@tanstack/react-pacer/debouncer";
import { noop, useQuery } from "@tanstack/react-query";
import { useNavigate, useParams } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { useRef, useState } from "react";
import type { ComponentProps } from "react";
import { flushSync } from "react-dom";

import { RetryAlert } from "@/components/layout/retry-alert";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { InspectImage } from "@/features/items/public";
import { searchQueryOptions } from "@/features/search/query-options";
import { hasSearchCriteria, webSearchInput } from "@/features/search/schemas";
import type { SearchResult, WebSearchInput } from "@/features/search/schemas";
import { PaletteItemActions } from "@/features/search/ui/components/palette-item-actions";
import type { ImageTarget } from "@/features/search/ui/components/palette-item-actions";
import {
  paletteFooterClass,
  palettePreviewClass,
} from "@/features/search/ui/components/palette-item-preview";
import {
  PaletteCollectionResults,
  PaletteItemResults,
  PalettePath,
} from "@/features/search/ui/components/palette-results";
import { PaletteSearchControls } from "@/features/search/ui/components/palette-search-controls";
import { useIsInvalidated } from "@/hooks/use-is-invalidated";
import { rpcQuery } from "@/lib/orpc/query";
import { cn } from "@/lib/utils";

const emptySearchInput = webSearchInput.parse({ presentation: true });

const usePaletteSearchResults = (input: WebSearchInput) => {
  const [debounced] = useDebouncedValue(input.query, { wait: 200 });
  const searching =
    hasSearchCriteria(input) || input.collectionId !== undefined;
  const ready = searching && debounced === input.query;
  const options = searchQueryOptions({ ...input, query: debounced });
  const result = useQuery({ ...options, enabled: ready });
  const invalidated = useIsInvalidated(options.queryKey);
  const failed = ready && result.isError;
  const pending =
    searching &&
    !failed &&
    (!ready ||
      result.isPending ||
      (invalidated && result.fetchStatus !== "idle"));
  return {
    entries: ready && !pending && !failed ? result.data : undefined,
    pending,
    failed,
    refetch: result.refetch,
  };
};

const usePaletteEntries = (input: WebSearchInput, draft: string) => {
  const parsed = webSearchInput.shape.query.safeParse(draft);
  const invalid = !parsed.success;
  const criteria = { ...input, query: parsed.data ?? "" };
  const initial =
    !invalid &&
    !hasSearchCriteria(criteria) &&
    criteria.collectionId === undefined;
  const search = usePaletteSearchResults(invalid ? emptySearchInput : criteria);
  const home = useQuery(
    rpcQuery.library.home.queryOptions({ enabled: initial })
  );
  const recent = initial
    ? (home.data?.recent ?? []).filter(
        ({ validity }) => validity !== "deprecated"
      )
    : [];
  const items = search.entries?.items ?? recent;
  const collections = search.entries?.collections ?? [];
  return { ...search, criteria, initial, invalid, items, collections };
};

type PaletteEntries = ReturnType<typeof usePaletteEntries>;

const NewItemAction = ({
  initial,
  destination,
  onNewItem,
}: {
  initial: boolean;
  destination: string;
  onNewItem: () => void;
}) => (
  <div
    className={cn(
      "z-1 col-start-1 row-start-3 mx-1.5 flex h-[52px] flex-col justify-center px-1.5",
      initial ? "mt-2 self-start" : "self-end"
    )}
  >
    <p className="px-1.5 text-caption text-subtle-foreground">Actions</p>
    <div className="flex min-w-0 items-center gap-0.5">
      <Button
        variant="ghost"
        className="h-8 justify-start px-1.5"
        aria-description={`Saves to ${destination}`}
        onClick={onNewItem}
      >
        <Plus aria-hidden="true" className="size-3.5 text-subtle-foreground" />
        New Item
      </Button>
      <span
        aria-hidden="true"
        className="truncate text-label text-muted-foreground"
      >
        Saves to {destination}
      </span>
    </div>
  </div>
);

const PaletteCount = ({ entries }: { entries: SearchResult }) => {
  const count = entries.facets ?? {
    items: entries.items.length,
    collections: entries.collections.length,
  };
  return (
    <p className="col-start-1 row-start-4 self-center truncate px-[18px] text-caption text-subtle-foreground">
      {count.items} {count.items === 1 ? "Item" : "Items"} · {count.collections}{" "}
      {count.collections === 1 ? "Collection" : "Collections"}
    </p>
  );
};

const PaletteResultList = ({
  items,
  collections,
  initial,
  templateOpen,
  query,
  entries,
  page,
  changeSearch,
  openItem,
  openCollection,
}: Pick<PaletteEntries, "items" | "collections" | "initial" | "entries"> & {
  templateOpen: boolean;
  query: string;
  page: number;
  changeSearch: (patch: Partial<WebSearchInput>) => void;
  openItem: (id: string) => void;
  openCollection: (id: string) => void;
}) => (
  <CommandList
    inert={templateOpen}
    className={cn(
      "col-start-1 row-start-3 max-h-none min-h-0 p-1.5",
      initial && "mt-[60px]",
      !initial && !templateOpen && "mb-[52px]"
    )}
    label="Palette results"
  >
    <PaletteItemResults
      items={items}
      heading={initial ? "Recent" : "Items"}
      query={query}
      onOpen={openItem}
      gallery={initial ? undefined : entries?.gallery}
    />
    <PaletteCollectionResults
      collections={collections}
      query={query}
      onOpen={openCollection}
    />
    {entries && (page > 0 || entries.hasNext) && (
      <CommandGroup heading={`Page ${page + 1}`}>
        {page > 0 && (
          <CommandItem
            value="page:previous"
            onSelect={() => {
              changeSearch({ page: page - 1 });
            }}
          >
            <ChevronLeft aria-hidden="true" /> Previous page
          </CommandItem>
        )}
        {entries.hasNext && (
          <CommandItem
            value="page:next"
            onSelect={() => {
              changeSearch({ page: page + 1 });
            }}
          >
            <ChevronRight aria-hidden="true" /> Next page
          </CommandItem>
        )}
      </CommandGroup>
    )}
  </CommandList>
);

const PaletteSearchPreview = ({
  collection,
  initial,
  invalid,
  pending,
  failed,
  empty,
  refetch,
}: Pick<
  PaletteEntries,
  "initial" | "invalid" | "pending" | "failed" | "refetch"
> & {
  collection?: SearchResult["collections"][number];
  empty: boolean;
}) => (
  <div className={cn(palettePreviewClass, "space-y-2")}>
    {collection && (
      <>
        <p className="text-subtle-foreground">Collection</p>
        <h3 className="text-title font-semibold wrap-anywhere">
          {collection.name}
        </h3>
        <PalettePath path={collection.path} />
        {collection.description !== "" && <p>{collection.description}</p>}
      </>
    )}
    {initial && <p className="text-subtle-foreground">Search your Library.</p>}
    {invalid && (
      <p role="alert" className="text-destructive">
        Search query is too long. Enter at most 300 characters after
        normalization.
      </p>
    )}
    {pending && (
      <output className="block text-muted-foreground">Searching…</output>
    )}
    {failed && (
      <RetryAlert
        message="Unable to search. Try again."
        onRetry={() => {
          refetch().catch(noop);
        }}
      />
    )}
    {empty && <p className="text-muted-foreground">No results</p>}
  </div>
);

const PaletteSearch = ({
  onNavigate,
  onClose,
  onOpenImage,
  onNewItem,
  destination,
}: {
  onNavigate: (differentTarget: boolean) => void;
  onClose: () => void;
  onOpenImage: (image: ImageTarget) => void;
  onNewItem: () => void;
  destination: string;
}) => {
  const navigate = useNavigate();
  const current = useParams({ strict: false });
  const [input, setInput] = useState(emptySearchInput);
  const [draft, setDraft] = useState("");
  const [selection, setSelection] = useState("");
  const [template, setTemplate] = useState<{
    id: string;
    blockIndex: number | null;
  }>();
  const searchInputRef = useRef<HTMLInputElement>(null);
  const {
    criteria,
    initial,
    invalid,
    entries,
    pending,
    failed,
    refetch,
    items,
    collections,
  } = usePaletteEntries(input, draft);
  const selectedItem = items.find(({ id }) => selection === `item:${id}`);
  const selectedCollection = collections.find(
    ({ collectionId }) => selection === `collection:${collectionId}`
  );
  const templateOpen = template !== undefined;
  const changeSearch = (patch: Partial<WebSearchInput>) => {
    setSelection("");
    setInput((previous) => ({ ...previous, page: 0, ...patch }));
  };
  const changeDraft = (query: string) => {
    setDraft(query);
    changeSearch({});
  };
  const openItem = (itemId: string) => {
    const differentTarget = current.itemId !== itemId;
    onNavigate(differentTarget);
    if (differentTarget) {
      navigate({ to: "/items/$itemId", params: { itemId } }).catch(noop);
    }
  };
  const openCollection = (collectionId: string) => {
    const differentTarget = current.collectionId !== collectionId;
    onNavigate(differentTarget);
    if (differentTarget) {
      navigate({
        to: "/collections/$collectionId",
        params: { collectionId },
      }).catch(noop);
    }
  };
  const createAction = templateOpen ? null : (
    <NewItemAction
      initial={initial}
      destination={destination}
      onNewItem={onNewItem}
    />
  );
  const selectedId = template?.id ?? selectedItem?.id;

  return (
    <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,11fr)_minmax(0,13fr)] grid-rows-[56px_auto_minmax(0,1fr)_60px]">
      <Command
        className="contents"
        shouldFilter={false}
        value={selection}
        onValueChange={setSelection}
        vimBindings={false}
        label="Search Items and Collections"
      >
        <div
          className={cn(
            "col-span-full row-start-1 min-w-0",
            templateOpen && "opacity-disabled"
          )}
        >
          <CommandInput
            variant="palette"
            className={draft === "" ? undefined : "pr-9"}
            ref={searchInputRef}
            value={draft}
            onValueChange={changeDraft}
            maxLength={300}
            aria-invalid={invalid}
            aria-label="Search Items and Collections"
            placeholder="Search Items and Collections"
            disabled={templateOpen}
          />
        </div>
        <PaletteResultList
          items={items}
          collections={collections}
          initial={initial}
          templateOpen={templateOpen}
          query={criteria.query}
          entries={entries}
          page={input.page}
          changeSearch={changeSearch}
          openItem={openItem}
          openCollection={openCollection}
        />
      </Command>
      {initial && createAction}
      <div
        aria-hidden="true"
        className="pointer-events-none col-span-full row-start-4 border-t border-border-raised"
      />
      {entries && !templateOpen && <PaletteCount entries={entries} />}
      {selectedId !== undefined && (
        <PaletteItemActions
          key={selectedId}
          itemId={selectedId}
          paths={selectedItem?.memberships.map(({ path }) => path) ?? []}
          query={criteria.query}
          blockIndex={template?.blockIndex}
          onCopied={onClose}
          onBack={() => {
            flushSync(() => {
              setTemplate(undefined);
            });
            searchInputRef.current?.focus();
          }}
          onFillTemplate={(blockIndex) => {
            setTemplate({ id: selectedId, blockIndex });
          }}
          onOpenImage={onOpenImage}
          onOpenItem={() => {
            openItem(selectedId);
          }}
        />
      )}
      {!initial && createAction}
      {selectedId === undefined && (
        <PaletteSearchPreview
          collection={selectedCollection}
          initial={initial}
          invalid={invalid}
          pending={pending}
          failed={failed}
          empty={
            entries !== undefined && items.length + collections.length === 0
          }
          refetch={refetch}
        />
      )}
      {selectedCollection && (
        <div className={paletteFooterClass}>
          <Button
            size="lg"
            onClick={() => {
              openCollection(selectedCollection.collectionId);
            }}
          >
            Open Collection
          </Button>
        </div>
      )}
      <PaletteSearchControls
        input={{ ...criteria, query: draft }}
        update={changeSearch}
        onClearFilters={() => {
          setSelection("");
          setInput({
            ...emptySearchInput,
            collectionId: input.collectionId,
            directOnly: input.directOnly,
          });
        }}
        onClearQuery={() => {
          changeDraft("");
          searchInputRef.current?.focus();
        }}
        disabled={templateOpen}
        facets={entries?.facets}
      />
    </div>
  );
};

const paletteScope = "command-palette";
type PaletteHandoff =
  | { kind: "newItem" }
  | { kind: "image"; target: ImageTarget };

const PaletteDialog = ({
  destination,
  onNewItem,
}: {
  destination: string;
  onNewItem: () => void;
}) => {
  const [open, setOpen] = useState(false);
  const [image, setImage] = useState<ImageTarget | null>(null);
  const [afterClose, setAfterClose] = useState<PaletteHandoff | null>(null);
  const navigating = useRef(false);
  useHotkey(
    "Mod+K",
    () => {
      if (open) {
        setOpen(false);
      } else {
        navigating.current = false;
        setOpen(true);
      }
    },
    {
      enabled: !image && afterClose === null,
      ignoreDefaultPrevented: true,
      requireReset: true,
    }
  );
  const handoff = (action: PaletteHandoff) => {
    setAfterClose(action);
    setOpen(false);
  };
  return (
    <>
      <Dialog
        open={open}
        onOpenChange={setOpen}
        onOpenChangeComplete={(next) => {
          if (!next) {
            if (afterClose?.kind === "newItem") {
              onNewItem();
            } else if (afterClose?.kind === "image") {
              setImage(afterClose.target);
            }
            setAfterClose(null);
          }
        }}
      >
        <DialogContent
          className="top-[min(120px,13.333dvh)] flex h-[min(600px,calc(86.667dvh-12px))] max-w-[calc(100%-24px)] translate-y-0 flex-col gap-0 overflow-hidden p-0 font-sans shadow-[inset_0_0_0_1px_var(--border-raised),0_12px_32px_var(--scrim)] sm:max-w-[min(960px,calc(100%-24px))]"
          showCloseButton={false}
          allowedHotkeyScopes={[paletteScope]}
          finalFocus={() => !navigating.current}
        >
          <DialogHeader className="sr-only">
            <DialogTitle>Command Palette</DialogTitle>
            <DialogDescription>
              Search and open Items and Collections.
            </DialogDescription>
          </DialogHeader>
          {open && (
            <PaletteSearch
              destination={destination}
              onNewItem={() => {
                handoff({ kind: "newItem" });
              }}
              onOpenImage={(target) => {
                handoff({ kind: "image", target });
              }}
              onClose={() => {
                setOpen(false);
              }}
              onNavigate={(differentTarget) => {
                navigating.current = differentTarget;
                setOpen(false);
              }}
            />
          )}
        </DialogContent>
      </Dialog>
      {image && (
        <InspectImage
          {...image}
          onClose={() => {
            setImage(null);
          }}
        />
      )}
    </>
  );
};

export const CommandPalette = (props: ComponentProps<typeof PaletteDialog>) => (
  <HotkeysProvider scope={paletteScope}>
    <PaletteDialog {...props} />
  </HotkeysProvider>
);
