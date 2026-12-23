import { Autocomplete } from "@base-ui/react/autocomplete";
import { noop } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Folder, Search, X } from "lucide-react";
import { useRef, useState } from "react";

import { searchFieldId } from "@/components/layout/quick-search";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import { collectionPath } from "@/features/collections/public";
import type { CollectionSummary } from "@/features/collections/schemas";
import type { WebSearchInput } from "@/features/search/schemas";
import { cn } from "@/lib/utils";

import { SearchPath } from "./search-collection-tree";
import { searchPopupClass } from "./search-presentation";

const groupLabel = "px-3 pt-1.5 pb-0.5 text-caption text-subtle-foreground";
const suggestion =
  "flex min-h-8 cursor-default items-center gap-2 rounded-sm px-3 text-body-sm outline-none data-highlighted:bg-selection";
const groupClass = "p-1.5 [&+&]:border-t [&+&]:border-border-raised";

export const SearchQuery = ({
  input,
  path,
  collections,
  update,
}: {
  input: WebSearchInput;
  path?: string;
  collections: CollectionSummary[];
  update: (patch: Partial<WebSearchInput>) => void;
}) => {
  const navigate = useNavigate();
  const field = useRef<HTMLInputElement>(null);
  const anchor = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState<{ query: string; value: string } | null>(
    null
  );
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const queryText = draft?.query === input.query ? draft.value : input.query;
  const term = queryText.trim();
  const dirty = term !== "" && term !== input.query;
  const matches = dirty
    ? collections
        .filter(({ name }) => name.toLowerCase().includes(term.toLowerCase()))
        .slice(0, 2)
    : [];
  const commit = (patch: Partial<WebSearchInput>) => {
    setDraft(null);
    setSuggestionsOpen(false);
    update({ query: term, ...patch });
  };

  return (
    <search className="min-w-0">
      <form
        onSubmit={(event) => {
          // Base UI handles highlighted suggestions. Implicit submission commits
          // the typed query through Router and preserves the current filters.
          event.preventDefault();
          commit({});
        }}
      >
        <Autocomplete.Root
          value={queryText}
          onValueChange={(value, details) => {
            if (details.reason === "input-change") {
              setDraft({ query: input.query, value });
            }
          }}
          mode="none"
          autoHighlight
          open={dirty && suggestionsOpen}
          onOpenChange={(open, { reason }) => {
            setSuggestionsOpen(open);
            if (reason === "escape-key") {
              setDraft(null);
            }
          }}
        >
          <InputGroup ref={anchor} className="h-10">
            <InputGroupAddon className="pl-3">
              <Search aria-hidden="true" className="size-3.5" />
            </InputGroupAddon>
            <Autocomplete.Input
              id={searchFieldId}
              render={
                <InputGroupInput ref={field} className="h-full text-body" />
              }
              aria-label="Search Library"
              maxLength={300}
              placeholder="Search Items and Collections"
            />
            <InputGroupAddon align="inline-end">
              {queryText && (
                <InputGroupButton
                  variant="ghost"
                  size="icon-xs"
                  aria-label="Clear query"
                  onClick={() => {
                    commit({ query: "" });
                    field.current?.focus();
                  }}
                >
                  <X aria-hidden="true" />
                </InputGroupButton>
              )}
              <button type="submit" className="sr-only" tabIndex={-1}>
                Search
              </button>
            </InputGroupAddon>
          </InputGroup>
          <Autocomplete.Portal>
            <Autocomplete.Positioner
              anchor={anchor}
              sideOffset={6}
              align="start"
              className="z-(--floating-layer)"
            >
              <Autocomplete.Popup
                className={cn(
                  searchPopupClass,
                  "w-(--anchor-width) bg-popover shadow-menu"
                )}
              >
                <Autocomplete.List>
                  <Autocomplete.Group className={groupClass}>
                    <Autocomplete.GroupLabel className={groupLabel}>
                      Search for
                    </Autocomplete.GroupLabel>
                    <Autocomplete.Item
                      value="query"
                      className={suggestion}
                      onClick={() => {
                        commit({});
                      }}
                    >
                      <Search
                        aria-hidden="true"
                        className="size-3.5 text-subtle-foreground"
                      />
                      <span className="min-w-0 truncate">
                        Search {path ?? "Library"} for “{term}”
                      </span>
                    </Autocomplete.Item>
                  </Autocomplete.Group>
                  {matches.length > 0 && (
                    <>
                      <Autocomplete.Group className={groupClass}>
                        <Autocomplete.GroupLabel className={groupLabel}>
                          Search in
                        </Autocomplete.GroupLabel>
                        {matches.map((entry) => (
                          <Autocomplete.Item
                            key={entry.id}
                            value={`scope-${entry.id}`}
                            className={suggestion}
                            onClick={() => {
                              commit({
                                collectionId: entry.id,
                                collectionFilter: undefined,
                                directOnly: false,
                              });
                            }}
                          >
                            <span className="min-w-0 flex-1 truncate">
                              <SearchPath
                                path={collectionPath(collections, entry)}
                              />
                            </span>
                            <span className="hidden shrink-0 text-subtle-foreground md:inline">
                              Search for “{term}” here
                            </span>
                          </Autocomplete.Item>
                        ))}
                      </Autocomplete.Group>
                      <Autocomplete.Group className={groupClass}>
                        <Autocomplete.GroupLabel className={groupLabel}>
                          Open
                        </Autocomplete.GroupLabel>
                        {matches.slice(0, 1).map((entry) => (
                          <Autocomplete.Item
                            key={entry.id}
                            value={`open-${entry.id}`}
                            className={suggestion}
                            onClick={() => {
                              navigate({
                                to: "/collections/$collectionId",
                                params: { collectionId: entry.id },
                              }).catch(noop);
                            }}
                          >
                            <Folder
                              aria-hidden="true"
                              className="size-3.5 shrink-0 text-subtle-foreground"
                            />
                            <span className="min-w-0 flex-1 truncate">
                              {entry.name}
                            </span>
                            <span className="hidden min-w-0 truncate md:inline">
                              <SearchPath
                                path={collectionPath(collections, entry)}
                              />
                            </span>
                          </Autocomplete.Item>
                        ))}
                      </Autocomplete.Group>
                    </>
                  )}
                </Autocomplete.List>
                {input.query && (
                  <p className="border-t border-border-raised px-4 py-2.5 text-body-sm wrap-anywhere text-subtle-foreground">
                    Results below still show “{input.query}” until you search.
                  </p>
                )}
              </Autocomplete.Popup>
            </Autocomplete.Positioner>
          </Autocomplete.Portal>
        </Autocomplete.Root>
      </form>
    </search>
  );
};
