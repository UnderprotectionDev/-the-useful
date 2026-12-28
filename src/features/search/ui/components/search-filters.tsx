import { ChevronDown, History, Layers, Search, X } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useId, useState } from "react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  collectionLineage,
  collectionPath,
  matchCollections,
} from "@/features/collections/public";
import type { CollectionSummary } from "@/features/collections/schemas";
import {
  formatOrigin,
  itemTypes,
  stanceLabels,
  validityLabels,
  validities,
} from "@/features/items/schemas";
import { webSearchInput } from "@/features/search/schemas";
import type { SearchResult, WebSearchInput } from "@/features/search/schemas";
import { findFieldKeys } from "@/lib/find-field";
import { cn } from "@/lib/utils";

import {
  libraryScope,
  SearchCollectionTree,
  SearchPath,
} from "./search-collection-tree";
import {
  lifecycleIcons,
  searchPopupClass,
  validityIcons,
} from "./search-presentation";

type Update = (patch: Partial<WebSearchInput>) => void;
type Origin = NonNullable<WebSearchInput["origin"]>;

const headingClass =
  "px-4 pt-3 pb-1 text-caption font-normal text-subtle-foreground";
const footerClass =
  "border-t border-border-raised px-4 py-2.5 text-body-sm text-subtle-foreground";
const triggerStyle =
  "gap-1.5 font-normal inset-ring-border aria-expanded:inset-ring-input";
const activeStyle = "bg-selection inset-ring-border-raised";
const selections = (input: WebSearchInput) =>
  input.itemTypes ?? (input.itemType === undefined ? [] : [input.itemType]);

const PopupHeading = ({ children }: { children: ReactNode }) => (
  <PopoverTitle className={headingClass}>{children}</PopoverTitle>
);

const Choice = ({
  children,
  checked,
  onChange,
  disabled,
  count,
}: {
  children: ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  count?: number;
}) => (
  <label className="flex min-h-8 items-center gap-2 rounded-sm px-2.5 text-body-sm hover:bg-highlight has-disabled:text-subtle-foreground">
    <Checkbox
      checked={checked}
      disabled={disabled}
      onCheckedChange={onChange}
    />
    {children}
    {count !== undefined && (
      <span className="ml-auto text-subtle-foreground">{count}</span>
    )}
  </label>
);

const MainTrigger = ({
  children,
  active = false,
  compact = false,
}: {
  children: ReactNode;
  active?: boolean;
  compact?: boolean;
}) => (
  <PopoverTrigger
    render={
      <Button
        variant="outline"
        className={cn(
          triggerStyle,
          compact ? "h-7 max-w-full" : "h-10 w-full min-w-0 justify-start",
          active && activeStyle
        )}
      />
    }
  >
    {children}
    <ChevronDown
      aria-hidden="true"
      className="ml-auto size-3 text-subtle-foreground group-aria-expanded/button:rotate-180"
    />
  </PopoverTrigger>
);

export const SearchScope = ({
  input,
  update,
  collections,
  path,
  compact = false,
}: {
  compact?: boolean;
  input: WebSearchInput;
  update: Update;
  collections: CollectionSummary[];
  path: string | undefined;
}) => {
  const id = useId();
  return (
    <Popover>
      <MainTrigger compact={compact}>
        <span
          className={cn(
            "shrink-0 text-subtle-foreground",
            !compact && "max-md:sr-only"
          )}
        >
          Search in:
        </span>
        <span className="flex min-w-0 items-center gap-2 overflow-hidden whitespace-nowrap">
          {input.collectionId === undefined ? (
            <>
              <Layers aria-hidden="true" className="size-3.5" />{" "}
              <span className="font-semibold">Library</span>
            </>
          ) : (
            <>
              <span className="min-w-0 truncate">
                {path === undefined ? (
                  "Collection unavailable"
                ) : (
                  <SearchPath path={path} />
                )}
              </span>
              <span className="shrink-0">
                ·{" "}
                {input.directOnly
                  ? "direct members only"
                  : "with subcollections"}
              </span>
            </>
          )}
        </span>
      </MainTrigger>
      <PopoverContent
        align="start"
        sideOffset={6}
        className={cn(
          searchPopupClass,
          "w-(--anchor-width) min-w-[min(100vw-24px,19rem)]"
        )}
      >
        <PopupHeading>Search in</PopupHeading>
        <SearchCollectionTree
          collections={collections}
          scope={input.collectionId}
          onScope={(value) => {
            update({
              collectionId: value === libraryScope ? undefined : value,
              directOnly: false,
              collectionFilter: undefined,
            });
          }}
        />
        {input.collectionId !== undefined && (
          <RadioGroup
            aria-label="Collection membership"
            className="gap-0 border-t border-border-raised p-1.5"
            value={input.directOnly ? "direct" : "subtree"}
            onValueChange={(value) => {
              update({ directOnly: value === "direct" });
            }}
          >
            <label
              htmlFor={`${id}-subtree`}
              className="flex items-start gap-2 rounded-sm px-3 py-1.5 text-body-sm hover:bg-highlight"
            >
              <RadioGroupItem
                id={`${id}-subtree`}
                value="subtree"
                className="mt-0.5"
              />
              <span>
                Include subcollections
                <span className="block text-subtle-foreground">
                  Items in this Collection and its subcollections
                </span>
              </span>
            </label>
            <label
              htmlFor={`${id}-direct`}
              className="flex items-start gap-2 rounded-sm px-3 py-1.5 text-body-sm hover:bg-highlight"
            >
              <RadioGroupItem
                id={`${id}-direct`}
                value="direct"
                className="mt-0.5"
              />
              <span>
                Direct members only
                <span className="block text-subtle-foreground">
                  Items placed in this Collection itself
                </span>
              </span>
            </label>
          </RadioGroup>
        )}
      </PopoverContent>
    </Popover>
  );
};

export const SearchHistory = ({
  compact = false,
  input,
  update,
}: {
  compact?: boolean;
  input: WebSearchInput;
  update: Update;
}) => {
  const history = [
    input.includeArchived && "Archived",
    input.includeDeprecated && "Deprecated",
  ]
    .filter(Boolean)
    .join(" + ");
  return (
    <Popover>
      <MainTrigger active={Boolean(history)} compact={compact}>
        <History
          aria-hidden="true"
          className="size-3.5 text-muted-foreground"
        />
        <span className="truncate">
          History: <span className="font-semibold">{history || "Off"}</span>
        </span>
      </MainTrigger>
      <PopoverContent
        align="start"
        sideOffset={6}
        className={cn(searchPopupClass, "w-(--anchor-width) min-w-60")}
      >
        <PopupHeading>Include in search</PopupHeading>
        <div className="px-1.5 pb-1">
          <Choice
            checked={input.includeArchived}
            onChange={(includeArchived) => {
              update({
                includeArchived,
                lifecycle:
                  !includeArchived && input.lifecycle === "archived"
                    ? undefined
                    : input.lifecycle,
              });
            }}
          >
            Archived Items
          </Choice>
          <Choice
            checked={input.includeDeprecated}
            onChange={(includeDeprecated) => {
              update({
                includeDeprecated,
                validity:
                  !includeDeprecated && input.validity === "deprecated"
                    ? undefined
                    : input.validity,
              });
            }}
          >
            Deprecated Items
          </Choice>
        </div>
        <p className={footerClass}>Items that are both need both.</p>
      </PopoverContent>
    </Popover>
  );
};

const FilterPopup = ({
  label,
  count = 0,
  compact = false,
  children,
}: {
  label: string;
  count?: number;
  compact?: boolean;
  children: ReactNode;
}) => (
  <Popover>
    <PopoverTrigger
      aria-label={count > 0 ? `${label} · ${count}` : label}
      render={
        <Button
          variant="outline"
          className={cn(
            triggerStyle,
            compact && "h-7",
            count > 0 && activeStyle
          )}
        />
      }
    >
      {label}
      {count > 0 && ` · ${count}`}
      <ChevronDown
        aria-hidden="true"
        className="size-3 text-subtle-foreground group-aria-expanded/button:rotate-180"
      />
    </PopoverTrigger>
    <PopoverContent
      align="start"
      sideOffset={6}
      className={cn(searchPopupClass, "w-[310px]")}
    >
      {children}
    </PopoverContent>
  </Popover>
);

const setChoice = (values: string[], value: string, checked: boolean) =>
  checked ? [...values, value] : values.filter((entry) => entry !== value);

const CollectionFilterOptions = ({
  collections,
  input,
  update,
  path,
}: {
  collections: CollectionSummary[];
  input: WebSearchInput;
  update: Update;
  path?: string;
}) => {
  const [term, setTerm] = useState("");
  const filter = input.collectionFilter ?? [];
  const onFilter = (ids: string[]) => {
    update({ collectionFilter: ids.length ? ids : undefined });
  };
  const match = matchCollections(collections, term).find(
    (entry) =>
      input.collectionId === undefined ||
      collectionLineage(collections, entry)
        .slice(0, -1)
        .some(({ id }) => id === input.collectionId)
  )?.id;
  return (
    <div data-find="">
      <PopupHeading>
        {path === undefined
          ? "Collections in Library"
          : `Collections in ${path}`}
      </PopupHeading>
      <div className="relative border-b border-border-raised px-1.5 pb-1">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute top-2.5 left-4 size-3 text-subtle-foreground"
        />
        <Input
          type="search"
          aria-label="Find a Collection"
          placeholder="Find a Collection…"
          value={term}
          onChange={(event) => {
            setTerm(event.target.value);
          }}
          onKeyDown={findFieldKeys(() => {
            if (match !== undefined) {
              onFilter(setChoice(filter, match, !filter.includes(match)));
            }
          })}
          className="bg-transparent pl-8 text-body-sm inset-ring-0"
        />
      </div>
      <SearchCollectionTree
        collections={collections}
        scope={input.collectionId}
        term={term}
        match={match}
        filter={filter}
        onFilter={onFilter}
      />
      <p className={footerClass}>Filters include subcollections.</p>
    </div>
  );
};

interface FilterOption {
  value: string;
  label: string;
  icon?: LucideIcon;
  disabled?: boolean;
  count?: number;
}

interface FilterDefinition {
  label: string;
  selected: string[];
  options: FilterOption[];
  change: (values: string[]) => void;
  footer?: string;
}

const single = (value: string | undefined) =>
  value === undefined ? [] : [value];
const originName = (value: Origin) => {
  if (value === "agent") {
    return "Agent";
  }
  if (value === "ai") {
    return "AI";
  }
  return formatOrigin(value);
};

const pairs = (labels: Record<string, string>) =>
  Object.entries(labels).map(([value, label]) => ({ value, label }));

export const SearchFilters = ({
  input,
  update,
  onClear,
  collections,
  origins,
  path,
  facets,
  compact = false,
}: {
  compact?: boolean;
  input: WebSearchInput;
  update: Update;
  onClear: () => void;
  collections: CollectionSummary[];
  origins: Origin[];
  path?: string;
  facets?: SearchResult["facets"];
}) => {
  const types = selections(input);
  const makeTypes = (values: string[]) => {
    const selectedTypes = new Set(values);
    const itemTypesFilter = itemTypes.filter((type) => selectedTypes.has(type));
    update({
      itemType: undefined,
      itemTypes: itemTypesFilter.length ? itemTypesFilter : undefined,
      resultType: undefined,
    });
  };
  const definitions: FilterDefinition[] = [
    {
      label: "Item type",
      options: itemTypes.map((value) => ({ value, label: value })),
      selected: types,
      change: makeTypes,
    },
    {
      label: "Collection",
      options: collections.map((entry) => ({
        value: entry.id,
        label: collectionPath(collections, entry),
      })),
      selected: input.collectionFilter ?? [],
      change: (values) => {
        update({ collectionFilter: values.length ? values : undefined });
      },
    },
    {
      label: "Origin",
      options: [...new Set<Origin>(["user", "agent", "ai", ...origins])].map(
        (value) => ({
          value,
          label: originName(value),
        })
      ),
      selected: single(input.origin),
      change: (values) => {
        update({ origin: webSearchInput.shape.origin.parse(values.at(-1)) });
      },
    },
    {
      label: "Maturity",
      options: pairs({ raw: "Raw", reviewed: "Reviewed" }),
      selected: single(input.maturity),
      change: (values) => {
        update({
          maturity: webSearchInput.shape.maturity.parse(values.at(-1)),
        });
      },
    },
    {
      label: "Validity",
      options: validities.map((value) => ({
        value,
        label: validityLabels[value],
        icon: validityIcons[value],
        disabled: value === "deprecated" && !input.includeDeprecated,
        count:
          input.validity === undefined &&
          (value !== "deprecated" || input.includeDeprecated) &&
          facets
            ? (facets.validity[value] ?? 0)
            : undefined,
      })),
      selected: single(input.validity),
      change: (values) => {
        update({
          validity: webSearchInput.shape.validity.parse(values.at(-1)),
        });
      },
      footer: input.includeDeprecated
        ? undefined
        : "Turn on Deprecated Items in History.",
    },
    {
      label: "Lifecycle",
      options: [
        { value: "active", label: "Active", icon: lifecycleIcons.active },
        {
          value: "archived",
          label: "Archived",
          icon: lifecycleIcons.archived,
          disabled: !input.includeArchived,
        },
      ],
      selected: single(input.lifecycle),
      change: (values) => {
        update({
          lifecycle: webSearchInput.shape.lifecycle.parse(values.at(-1)),
        });
      },
      footer: input.includeArchived
        ? undefined
        : "Turn on Archived Items in History.",
    },
    {
      label: "Stance",
      options: pairs(stanceLabels),
      selected: single(input.stance),
      change: (values) => {
        update({ stance: webSearchInput.shape.stance.parse(values.at(-1)) });
      },
    },
  ];
  const chips = definitions.flatMap(({ label, options, selected, change }) =>
    selected.map((value) => ({
      key: `${label}-${value}`,
      label,
      value:
        options.find((option) => option.value === value)?.label ??
        "Unavailable",
      remove: () => {
        change(setChoice(selected, value, false));
      },
    }))
  );

  const controls = (
    <div
      className={cn(
        "flex flex-wrap items-center justify-between gap-x-4 gap-y-2",
        compact ? "px-3 pb-3" : "border-b border-divider pt-3 pb-4"
      )}
    >
      <div
        className={cn(
          "flex gap-2",
          // One row that scrolls on a phone, so results start higher.
          compact
            ? "flex-wrap"
            : "max-md:-mx-1 max-md:w-full max-md:min-w-0 max-md:scrollbar-none max-md:overflow-x-auto max-md:p-1 md:flex-wrap"
        )}
      >
        {definitions.map(({ label, selected, options, change, footer }) => (
          <FilterPopup key={label} label={label} count={selected.length}>
            {label === "Collection" ? (
              <CollectionFilterOptions
                collections={collections}
                input={input}
                update={update}
                path={path}
              />
            ) : (
              <>
                <PopupHeading>{label}</PopupHeading>
                <div className="px-1.5 pb-1.5">
                  {options.map(
                    ({ value, label: name, icon: Icon, disabled, count }) => (
                      <Choice
                        key={value}
                        checked={selected.includes(value)}
                        disabled={disabled}
                        count={count}
                        onChange={(checked) => {
                          change(setChoice(selected, value, checked));
                        }}
                      >
                        {Icon && (
                          <Icon
                            aria-hidden="true"
                            className={cn(
                              "size-3.5 text-subtle-foreground",
                              value === "verified" && "text-success",
                              value === "needs-reverification" && "text-warning"
                            )}
                          />
                        )}
                        {name}
                      </Choice>
                    )
                  )}
                </div>
                {footer !== undefined && (
                  <p className={footerClass}>{footer}</p>
                )}
              </>
            )}
          </FilterPopup>
        ))}
      </div>
      {(chips.length > 0 ||
        input.includeArchived ||
        input.includeDeprecated) && (
        <div className="flex flex-wrap items-center gap-2">
          {chips.map(({ key, label, value, remove }) => (
            <Button
              key={key}
              size="sm"
              variant="secondary"
              className="max-w-full gap-1 font-normal inset-ring-1 inset-ring-border"
              aria-label={`Remove ${label}: ${value}`}
              onClick={remove}
            >
              <span className="text-subtle-foreground">{label}:</span>{" "}
              <span className="truncate">{value}</span>{" "}
              <X aria-hidden="true" className="size-3" />
            </Button>
          ))}
          <Button
            size="sm"
            variant="ghost"
            className="font-normal"
            onClick={onClear}
          >
            Clear filters
          </Button>
        </div>
      )}
    </div>
  );
  return compact ? (
    <FilterPopup compact label="Filters" count={chips.length}>
      <PopupHeading>Filters</PopupHeading>
      {controls}
    </FilterPopup>
  ) : (
    controls
  );
};
