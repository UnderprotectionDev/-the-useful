import { noop, useQuery } from "@tanstack/react-query";
import { getRouteApi, useMatches, useNavigate } from "@tanstack/react-router";
import { Search } from "lucide-react";
import { useEffect, useRef } from "react";
import type { ReactNode } from "react";

import { routeFocusTarget } from "@/components/layout/route-focus";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ItemDialog } from "@/features/items/public";
import { searchQueryOptions } from "@/features/search/query-options";
import { hasSearchCriteria, searchInput } from "@/features/search/schemas";
import type { SearchInput } from "@/features/search/schemas";
import { SearchView } from "@/features/search/ui/views/search-view";

const owner = getRouteApi("/_owner");

// A Search result opened in the Item modal; the Search dialog steps aside
// and returns with the same results when the Item closes.
const SearchItemDialog = ({
  input,
  itemId,
  onOpen,
}: {
  input: SearchInput | undefined;
  itemId: string | undefined;
  onOpen: (id: string | undefined) => void;
}) => {
  const results = useQuery({
    ...searchQueryOptions(input ?? searchInput.parse({})),
    enabled: input !== undefined && hasSearchCriteria(input),
  });
  const items = results.data?.items ?? [];
  const index = items.findIndex((entry) => entry.id === itemId);
  const step = (offset: number) => {
    const target = index === -1 ? undefined : items.at(index + offset);
    return index + offset >= 0 && target
      ? () => {
          onOpen(target.id);
        }
      : undefined;
  };
  return (
    <ItemDialog
      itemId={input === undefined ? undefined : itemId}
      origin={<span className="text-foreground">Search</span>}
      pager={
        index === -1
          ? undefined
          : {
              name: "Items in these results",
              label: `${index + 1} of ${items.length}${results.data?.hasNext === true ? "+" : ""}`,
              previous: step(-1),
              next: step(1),
            }
      }
      onClose={() => {
        onOpen(undefined);
      }}
    />
  );
};

export const SearchBoundary = ({ children }: { children: ReactNode }) => {
  const { searchModal, searchItem } = owner.useSearch();
  const navigate = useNavigate();
  const pathname = useMatches({
    select: (matches) => matches.at(-1)?.pathname,
  });
  const openingPath = useRef(pathname);
  const isOpen = searchModal !== undefined;
  useEffect(() => {
    if (isOpen) {
      openingPath.current = pathname;
    }
  }, [isOpen, pathname]);

  const setSearch = (next: SearchInput | undefined) => {
    navigate({
      to: ".",
      search: (previous) => ({
        ...previous,
        searchModal: next,
        searchItem: next === undefined ? undefined : previous.searchItem,
      }),
      replace: true,
      resetScroll: false,
    }).catch(noop);
  };

  const openItem = (id: string | undefined) => {
    navigate({
      to: ".",
      search: (previous) => ({ ...previous, searchItem: id }),
      replace: id !== undefined && searchItem !== undefined,
      resetScroll: false,
    }).catch(noop);
  };

  return (
    <>
      <SearchItemDialog
        input={searchModal}
        itemId={searchItem}
        onOpen={openItem}
      />
      <Dialog
        open={isOpen && searchItem === undefined}
        onOpenChange={(open) => {
          if (!open) {
            setSearch(undefined);
          }
        }}
      >
        {children}
        <DialogContent
          className="flex max-h-[min(90dvh,calc(100dvh-2rem))] flex-col gap-0 overflow-hidden p-0 sm:max-w-4xl"
          finalFocus={() =>
            openingPath.current === pathname ? true : routeFocusTarget()
          }
        >
          <DialogHeader className="shrink-0 border-b px-5 py-4 pr-12">
            <DialogTitle className="flex items-center gap-2">
              <Search aria-hidden="true" className="size-5" />
              Search
            </DialogTitle>
            <DialogDescription>
              Find stored Items and Collections in your Library.
            </DialogDescription>
          </DialogHeader>
          {searchModal !== undefined && (
            <div className="min-h-0 overflow-y-auto p-4 sm:p-5">
              <SearchView
                input={searchModal}
                update={(patch) => {
                  setSearch({ ...searchModal, page: 0, ...patch });
                }}
                onClear={() => {
                  setSearch(searchInput.parse({ query: searchModal.query }));
                }}
                onOpenItem={openItem}
              />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
};
