import { useHotkey } from "@tanstack/react-hotkeys";
import { useDebouncedValue } from "@tanstack/react-pacer/debouncer";
import { noop, useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { FileText, Folder, Plus } from "lucide-react";
import { useRef, useState } from "react";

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
import { hasActiveDialog } from "@/components/ui/dialog-state";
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

const usePaletteSearchResults = (query: string) => {
  const [debounced] = useDebouncedValue(query, { wait: 200 });
  const options = searchQueryOptions(searchInput.parse({ query: debounced }));
  const result = useQuery({
    ...options,
    enabled: debounced !== "" && debounced === query,
  });
  const invalidated = useIsInvalidated(options.queryKey);
  const pending =
    query !== "" &&
    (query !== debounced ||
      result.isPending ||
      (invalidated && result.isFetching));
  const entries =
    query !== "" && !pending && !result.isError ? result.data : undefined;
  return {
    entries,
    pending,
    failed: !pending && query !== "" && result.isError,
    refetch: result.refetch,
  };
};

const PaletteSearch = ({
  onNavigate,
  onClose,
  onOpenImage,
  onNewItem,
  destination,
}: {
  onNavigate: () => void;
  onClose: () => void;
  onOpenImage: (image: ImageTarget) => void;
  onNewItem: () => void;
  destination: string;
}) => {
  const navigate = useNavigate();
  const [draft, setDraft] = useState("");
  const [selection, setSelection] = useState("");
  const query = draft.trim().normalize();
  const { entries, pending, failed, refetch } = usePaletteSearchResults(query);

  const selectedItem = entries?.items.find(
    ({ id }) => selection === `item:${id}`
  );

  return (
    <>
      <Command
        className="[&_[data-slot=command-input-wrapper]]:pr-10"
        shouldFilter={false}
        value={selection}
        onValueChange={setSelection}
        vimBindings={false}
        label="Search Items and Collections"
      >
        <CommandInput
          value={draft}
          onValueChange={setDraft}
          maxLength={300}
          aria-label="Search Items and Collections"
          placeholder="Search Items and Collections"
        />
        <CommandList label="Palette results">
          {entries && (
            <PaletteResults
              entries={entries}
              onCollection={(collectionId) => {
                onNavigate();
                navigate({
                  to: "/collections/$collectionId",
                  params: { collectionId },
                }).catch(noop);
              }}
              onItem={(itemId) => {
                onNavigate();
                navigate({ to: "/items/$itemId", params: { itemId } }).catch(
                  noop
                );
              }}
            />
          )}
        </CommandList>
      </Command>
      <div className="space-y-2 px-4 pb-4 text-sm text-muted-foreground">
        {query === "" && <p>Search your Library.</p>}
        {pending && <output>Searching…</output>}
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
        {entries?.hasNext === true && (
          <p>More matches available. Refine your search.</p>
        )}
        {selectedItem && (
          <PaletteItemActions
            key={selectedItem.id}
            itemId={selectedItem.id}
            onCopied={onClose}
            onOpenImage={onOpenImage}
          />
        )}
        <Button
          variant="outline"
          aria-description={`Saves to ${destination}`}
          onClick={onNewItem}
        >
          <Plus aria-hidden="true" />
          New Item
        </Button>
        <p>↑ ↓ Navigate · Enter Open · Tab Actions · Esc Close</p>
      </div>
    </>
  );
};

export const CommandPalette = ({
  destination,
  onNewItem,
}: {
  destination: string;
  onNewItem: () => void;
}) => {
  const [open, setOpen] = useState(false);
  const [image, setImage] = useState<ImageTarget | null>(null);
  const afterClose = useRef<(() => void) | null>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const navigating = useRef(false);
  useHotkey(
    "Mod+K",
    () => {
      if (open) {
        setOpen(false);
      } else if (!image && !afterClose.current && !hasActiveDialog()) {
        returnFocus.current =
          document.activeElement instanceof HTMLElement
            ? document.activeElement
            : null;
        navigating.current = false;
        setOpen(true);
      }
    },
    { ignoreDefaultPrevented: true }
  );
  const handoff = (action: () => void) => {
    afterClose.current = action;
    setOpen(false);
  };
  return (
    <>
      <Dialog
        open={open}
        onOpenChange={setOpen}
        onOpenChangeComplete={(next) => {
          if (!next) {
            const action = afterClose.current;
            afterClose.current = null;
            action?.();
          }
        }}
      >
        <DialogContent
          className="max-h-[calc(100dvh-2rem)] overflow-y-auto p-0 sm:max-w-lg"
          finalFocus={() =>
            navigating.current ? false : (returnFocus.current ?? true)
          }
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
                handoff(onNewItem);
              }}
              onOpenImage={(target) => {
                handoff(() => {
                  setImage(target);
                });
              }}
              onClose={() => {
                setOpen(false);
              }}
              onNavigate={() => {
                navigating.current = true;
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
