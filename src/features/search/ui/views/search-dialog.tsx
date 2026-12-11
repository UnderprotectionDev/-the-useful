import { noop } from "@tanstack/react-query";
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
import { searchInput } from "@/features/search/schemas";
import type { SearchInput } from "@/features/search/schemas";
import { SearchView } from "@/features/search/ui/views/search-view";

const owner = getRouteApi("/_owner");

export const SearchBoundary = ({ children }: { children: ReactNode }) => {
  const { searchModal } = owner.useSearch();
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
      search: (previous) => ({ ...previous, searchModal: next }),
      replace: true,
      resetScroll: false,
    }).catch(noop);
  };

  return (
    <Dialog
      open={isOpen}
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
            />
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};
