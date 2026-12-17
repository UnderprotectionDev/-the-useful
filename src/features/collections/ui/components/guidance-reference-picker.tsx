import { useDebouncedValue } from "@tanstack/react-pacer/debouncer";
import { useQuery } from "@tanstack/react-query";
import { Plus, Search } from "lucide-react";
import { useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import type { GuidanceReference } from "@/features/collections/guidance-schemas";
import { searchInput } from "@/features/search/schemas";
import { rpcQuery } from "@/lib/orpc/query";

export const GuidanceReferencePicker = ({
  selected,
  onAdd,
}: {
  selected: string[];
  onAdd: (reference: GuidanceReference) => void;
}) => {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [page, setPage] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const [query] = useDebouncedValue(text, { wait: 200 });
  const input = searchInput.parse({ query, page });
  const results = useQuery({
    ...rpcQuery.search.query.queryOptions({ input }),
    enabled: open && input.query !== "",
  });
  const items = text === query ? results.data?.items : undefined;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={selected.length >= 20}
          />
        }
      >
        <Plus aria-hidden="true" /> Link Item
      </PopoverTrigger>
      <PopoverContent align="end" initialFocus={inputRef}>
        <PopoverTitle>Link an Item in Notes</PopoverTitle>
        <div className="relative">
          <Search
            aria-hidden="true"
            className="absolute top-2 left-2.5 size-4 text-muted-foreground"
          />
          <Input
            ref={inputRef}
            type="search"
            aria-label="Find an Item"
            placeholder="Find an Item"
            maxLength={300}
            className="pl-8"
            value={text}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
              }
            }}
            onChange={(event) => {
              setText(event.target.value);
              setPage(0);
            }}
          />
        </div>
        {results.isLoading && (
          <output className="text-xs text-muted-foreground">
            Finding Items…
          </output>
        )}
        {results.isError && <p role="alert">Unable to find Items.</p>}
        {items?.length === 0 && <output>No matching Items.</output>}
        {items && items.length > 0 && (
          <ul className="max-h-56 space-y-1 overflow-y-auto">
            {items.map((entry) => (
              <li key={entry.id}>
                <Button
                  type="button"
                  variant="ghost"
                  className="h-auto min-h-8 w-full justify-start text-left whitespace-normal"
                  disabled={selected.includes(entry.id)}
                  onClick={() => {
                    onAdd({
                      id: entry.id,
                      title: entry.title,
                      itemType: entry.itemType,
                      previewAssetId: entry.previewAssetId,
                      url: null,
                    });
                    setOpen(false);
                  }}
                >
                  {entry.title}
                </Button>
              </li>
            ))}
          </ul>
        )}
        {items && (page > 0 || results.data?.hasNext === true) && (
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={page === 0}
              onClick={() => {
                setPage(page - 1);
              }}
            >
              Previous
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={results.data?.hasNext !== true}
              onClick={() => {
                setPage(page + 1);
              }}
            >
              Next
            </Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
};
