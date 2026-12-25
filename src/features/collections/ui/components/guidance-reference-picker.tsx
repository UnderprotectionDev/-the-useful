import { useDebouncedValue } from "@tanstack/react-pacer/debouncer";
import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Command,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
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
        <Command
          shouldFilter={false}
          label="Find an Item"
          className="bg-transparent [&_[data-slot=command-input-wrapper]]:p-0"
        >
          <CommandInput
            ref={inputRef}
            placeholder="Find an Item"
            maxLength={300}
            value={text}
            onValueChange={(next) => {
              setText(next);
              setPage(0);
            }}
          />
          {results.isLoading && (
            <output className="pt-2 text-xs text-muted-foreground">
              Finding Items…
            </output>
          )}
          {results.isError && (
            <p role="alert" className="pt-2">
              Unable to find Items.
            </p>
          )}
          {items?.length === 0 && (
            <output className="pt-2">No matching Items.</output>
          )}
          <CommandList className="max-h-56 px-0 pb-0 empty:p-0">
            {items?.map((entry) => (
              <CommandItem
                key={entry.id}
                value={entry.id}
                className="h-auto min-h-8 whitespace-normal"
                disabled={selected.includes(entry.id)}
                onSelect={() => {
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
              </CommandItem>
            ))}
          </CommandList>
        </Command>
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
