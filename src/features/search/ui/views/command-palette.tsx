import { HotkeysProvider, useHotkey } from "@tanstack/react-hotkeys";
import { useDebouncedValue } from "@tanstack/react-pacer/debouncer";
import { noop, useQuery } from "@tanstack/react-query";
import { useNavigate, useParams } from "@tanstack/react-router";
import {
  ChevronLeft,
  ChevronRight,
  FileText,
  Folder,
  Plus,
} from "lucide-react";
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
import { searchInput } from "@/features/search/schemas";
import type { SearchResult } from "@/features/search/schemas";
import { PaletteItemActions } from "@/features/search/ui/components/palette-item-actions";
import type { ImageTarget } from "@/features/search/ui/components/palette-item-actions";
import { useIsInvalidated } from "@/hooks/use-is-invalidated";

const PaletteResults = ({
  entries,
  onCollection,
  onItem,
}: {
  entries: SearchResult;
  onCollection: (id: string) => void;
  onItem: (id: string) => void;
}) => (
  <>
    {entries.collections.length > 0 && (
      <CommandGroup heading="Collections">
        {entries.collections.map((entry) => (
          <CommandItem
            key={entry.collectionId}
            value={`collection:${entry.collectionId}`}
            onSelect={() => {
              onCollection(entry.collectionId);
            }}
          >
            <Folder aria-hidden="true" />
            <span className="min-w-0 flex-1">
              <span className="block truncate">{entry.name}</span>
              <span className="block truncate text-xs text-muted-foreground">
                {entry.path}
              </span>
            </span>
          </CommandItem>
        ))}
      </CommandGroup>
    )}
    {entries.items.length > 0 && (
      <CommandGroup heading="Items">
        {entries.items.map((entry) => (
          <CommandItem
            key={entry.id}
            value={`item:${entry.id}`}
            onSelect={() => {
              onItem(entry.id);
            }}
          >
            <FileText aria-hidden="true" />
            <span className="min-w-0 flex-1">
              <span className="block truncate">{entry.title}</span>
              <span className="block truncate text-xs text-muted-foreground">
                {entry.memberships.map(({ path }) => path).join(" · ") ||
                  "Inbox"}
              </span>
            </span>
          </CommandItem>
        ))}
      </CommandGroup>
    )}
  </>
);

const emptySearchInput = searchInput.parse({});
const usePaletteSearchResults = (draft: string, page: number) => {
  const input = searchInput.safeParse({ query: draft, page });
  const query = input.data?.query ?? "";
  const [debounced] = useDebouncedValue(query, { wait: 200 });
  const options = searchQueryOptions({
    ...(input.data ?? emptySearchInput),
    query: debounced,
  });
  const searching = input.success && query !== "";
  const ready = searching && debounced === query;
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
    initial: input.success && !searching,
    invalid: !input.success,
    pending,
    failed,
    refetch: result.refetch,
  };
};

const PaletteSearchStatus = ({
  entries,
  initial,
  invalid,
  pending,
  failed,
  refetch,
}: ReturnType<typeof usePaletteSearchResults>) => (
  <>
    {initial && <p>Search your Library.</p>}
    {invalid && (
      <p role="alert" className="text-destructive">
        Search query is too long. Enter at most 300 characters after
        normalization.
      </p>
    )}
    {pending && <output className="block">Searching…</output>}
    {failed && (
      <RetryAlert
        message="Unable to search. Try again."
        onRetry={() => {
          refetch().catch(noop);
        }}
      />
    )}
    {entries &&
      entries.items.length === 0 &&
      entries.collections.length === 0 && <p>No results</p>}
  </>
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
  const [draft, setDraft] = useState("");
  const [page, setPage] = useState(0);
  const [selection, setSelection] = useState("");
  const [template, setTemplate] = useState<{
    id: string;
    blockIndex: number | null;
  }>();
  const searchInputRef = useRef<HTMLInputElement>(null);
  const search = usePaletteSearchResults(draft, page);
  const { entries, invalid } = search;
  const changePage = (nextPage: number) => {
    setSelection("");
    setPage(nextPage);
  };

  const selectedItem = entries?.items.find(
    ({ id }) => selection === `item:${id}`
  );
  const actionItemId = (template ?? selectedItem)?.id;
  const hasActionArea =
    template !== undefined || Boolean(entries?.items.length);

  const openItem = (itemId: string) => {
    const differentTarget = current.itemId !== itemId;
    onNavigate(differentTarget);
    if (differentTarget) {
      navigate({ to: "/items/$itemId", params: { itemId } }).catch(noop);
    }
  };

  return (
    <>
      <Command
        className="[&_[data-slot=command-input-wrapper]]:pr-10"
        hidden={Boolean(template)}
        shouldFilter={false}
        value={selection}
        onValueChange={setSelection}
        vimBindings={false}
        label="Search Items and Collections"
      >
        <CommandInput
          ref={searchInputRef}
          value={draft}
          onValueChange={(value) => {
            setDraft(value);
            changePage(0);
          }}
          maxLength={300}
          aria-invalid={invalid}
          aria-label="Search Items and Collections"
          placeholder="Search Items and Collections"
        />
        <CommandList
          className="max-h-[min(18rem,40dvh)]"
          label="Palette results"
        >
          {entries && (
            <PaletteResults
              entries={entries}
              onCollection={(collectionId) => {
                const differentTarget = current.collectionId !== collectionId;
                onNavigate(differentTarget);
                if (differentTarget) {
                  navigate({
                    to: "/collections/$collectionId",
                    params: { collectionId },
                  }).catch(noop);
                }
              }}
              onItem={openItem}
            />
          )}
          {entries && (page > 0 || entries.hasNext) && (
            <CommandGroup heading={`Page ${page + 1}`}>
              {page > 0 && (
                <CommandItem
                  value="page:previous"
                  onSelect={() => {
                    changePage(page - 1);
                  }}
                >
                  <ChevronLeft aria-hidden="true" />
                  Previous page
                </CommandItem>
              )}
              {entries.hasNext && (
                <CommandItem
                  value="page:next"
                  onSelect={() => {
                    changePage(page + 1);
                  }}
                >
                  <ChevronRight aria-hidden="true" />
                  Next page
                </CommandItem>
              )}
            </CommandGroup>
          )}
        </CommandList>
      </Command>
      <div
        className={
          template
            ? "space-y-3 p-4"
            : "space-y-2 px-4 pb-4 text-sm text-muted-foreground"
        }
      >
        {template ? (
          <Button
            variant="outline"
            onClick={() => {
              // Move focus before the Dialog falls back to focusing its popup.
              flushSync(() => {
                setTemplate(undefined);
              });
              searchInputRef.current?.focus();
            }}
          >
            <ChevronLeft aria-hidden="true" />
            Back
          </Button>
        ) : (
          <PaletteSearchStatus {...search} />
        )}
        {hasActionArea && (
          <div
            className={
              template
                ? undefined
                : "-mx-1 h-[min(8rem,25dvh)] overflow-y-auto px-1 py-0.5"
            }
          >
            {actionItemId !== undefined && (
              <PaletteItemActions
                key={actionItemId}
                itemId={actionItemId}
                blockIndex={template?.blockIndex}
                onCopied={onClose}
                onFillTemplate={(blockIndex) => {
                  setTemplate({ id: actionItemId, blockIndex });
                }}
                onOpenImage={onOpenImage}
              />
            )}
          </div>
        )}
        {!template && (
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              aria-description={`Saves to ${destination}`}
              onClick={onNewItem}
            >
              <Plus aria-hidden="true" />
              New Item
            </Button>
            {selectedItem && (
              <Button
                variant="outline"
                onClick={() => {
                  openItem(selectedItem.id);
                }}
              >
                <FileText aria-hidden="true" />
                Open Item
              </Button>
            )}
          </div>
        )}
      </div>
    </>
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
          className="top-[10dvh] max-h-[calc(90dvh-1rem)] translate-y-0 overflow-y-auto p-0 sm:max-w-lg"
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
