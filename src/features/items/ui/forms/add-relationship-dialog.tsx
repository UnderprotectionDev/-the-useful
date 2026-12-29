import { ORPCError } from "@orpc/client";
import { useForm, useSelector } from "@tanstack/react-form";
import { useDebouncedValue } from "@tanstack/react-pacer/debouncer";
import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
} from "@tanstack/react-query";
import { Link, useHydrated } from "@tanstack/react-router";
import { Listbox, ListboxItem } from "@ui-sdk/react/listbox";
import {
  ArrowLeftRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  CodeXml,
  Globe,
  Image,
  Plus,
  Search,
  Text,
  X,
} from "lucide-react";
import type { ReactNode } from "react";
import { useState } from "react";

import { LoadMore } from "@/components/layout/load-more";
import { RetryAlert } from "@/components/layout/retry-alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "@/components/ui/segmented-control";
import {
  itemTypes,
  relationshipInput,
  relationshipQueryLimit,
  relationshipTypes,
} from "@/features/items/schemas";
import type {
  ItemDetail,
  RelationshipInput,
  RelationshipTarget,
} from "@/features/items/schemas";
import { usePrepareDeprecateOffer } from "@/features/items/ui/components/detail/deprecate-offer";
import {
  ItemPath,
  SpaceSwatch,
} from "@/features/items/ui/components/detail/item-path";
import { relationshipLabel } from "@/features/items/ui/components/detail/relationship-label";
import {
  detailCardPreview,
  PreviewFigure,
} from "@/features/items/ui/components/item-card-preview";
import type { CardPreview } from "@/features/items/ui/components/item-card-preview";
import { findFieldKeys } from "@/lib/find-field";
import { zeroBasedPages } from "@/lib/orpc/pages";
import { rpcQuery } from "@/lib/orpc/query";
import {
  libraryWrites,
  useInvalidateLibrary,
} from "@/lib/orpc/use-invalidate-library";
import { cn } from "@/lib/utils";

type RelationshipType = RelationshipInput["type"];
// Both directions read the same: no arrowhead and nothing to swap.
const symmetric = new Set<RelationshipType>(["related to", "alternative to"]);

const hostname = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./u, "");
  } catch {
    return url;
  }
};

const targetPreview = (target: RelationshipTarget): CardPreview => ({
  imageId: target.previewAssetId,
  code: target.preview?.code ?? null,
  language: target.preview?.language ?? null,
  excerpt:
    [target.preview?.excerpt, target.description].find(
      (text) => text !== undefined && text !== null && text !== ""
    ) ?? target.title,
  url: target.preview?.url ?? null,
});

const ResultThumb = ({ preview }: { preview: CardPreview }) => {
  let Icon = Text;
  if (preview.imageId !== null) {
    Icon = Image;
  } else if (preview.code !== null) {
    Icon = CodeXml;
  } else if (preview.url !== null) {
    Icon = Globe;
  }
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid size-8 shrink-0 place-items-center rounded-sm border border-border bg-card text-subtle-foreground",
        preview.code !== null &&
          preview.imageId === null &&
          "bg-code text-muted-foreground"
      )}
    >
      <Icon className="size-4" />
    </span>
  );
};

// "Design / Patterns / Pricing" with the Space in its colour.
const Path = ({
  path,
  plain = false,
}: {
  path: string | undefined;
  plain?: boolean;
}) => {
  const location = path ?? "Inbox";
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      {path !== undefined && <SpaceSwatch path={location} />}
      <span className="truncate text-caption text-subtle-foreground">
        {plain || path === undefined ? (
          location
        ) : (
          <ItemPath path={location} spaceOnly />
        )}
      </span>
    </span>
  );
};

const ItemCard = ({
  title,
  itemType,
  path,
  preview,
  aside,
}: {
  title: string;
  itemType: string | null;
  path: string | undefined;
  preview: CardPreview;
  aside: ReactNode;
}) => (
  <article
    aria-label={title}
    className="flex min-h-0 min-w-0 flex-col overflow-hidden rounded-md border border-border bg-background"
  >
    <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden border-b border-divider bg-code max-lg:hidden">
      <PreviewFigure preview={preview} title={title} />
    </div>
    <div className="flex shrink-0 flex-wrap items-start gap-x-3 gap-y-1.5 pt-3.5 pr-3.5 pb-4 pl-4">
      <h3 className="min-h-9 min-w-0 flex-1 basis-0 text-body-sm/[18px] font-medium wrap-anywhere">
        {title}
      </h3>
      <div className="flex min-w-7 shrink-0 justify-end">{aside}</div>
      <div className="flex w-full flex-col items-start gap-1">
        {itemType !== null && (
          <span className="text-body-sm/[18px] text-muted-foreground">
            {itemType}
          </span>
        )}
        <Path path={path} />
      </div>
    </div>
  </article>
);

const EmptyCard = () => (
  <div className="flex min-w-0 items-center justify-center rounded-md border border-dashed border-border p-6 text-center text-body-sm text-muted-foreground">
    Choose an Item to link
  </div>
);

const Connector = ({
  type,
  onSwap,
  disabled,
}: {
  type: RelationshipType;
  onSwap: () => void;
  disabled: boolean;
}) => {
  const directed = !symmetric.has(type);
  return (
    <div className="flex flex-col items-center justify-center gap-2.5">
      <span className="text-body-sm/[18px] font-semibold">{type}</span>
      <svg
        aria-hidden="true"
        width="128"
        height="12"
        viewBox="0 0 128 12"
        className="shrink-0 text-border-strong"
      >
        <path
          d={directed ? "M0 6H126" : "M0 6H128"}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
        />
        {directed && (
          <path
            d="M120 1l6 5-6 5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
      </svg>
      {directed && (
        <Button
          variant="outline"
          size="sm"
          className="border-border-raised font-normal"
          disabled={disabled}
          onClick={onSwap}
        >
          <ArrowLeftRight
            aria-hidden="true"
            className="text-muted-foreground"
          />
          Swap
        </Button>
      )}
    </div>
  );
};

// Accessible names spell out type and location, plus the Item ID when two
// Items would still read the same.
const targetLabels = (targets: RelationshipTarget[]) => {
  const labels = targets.map((entry) =>
    [
      entry.title,
      ...(entry.itemType === null ? [] : [entry.itemType]),
      entry.memberships.length === 0
        ? "Inbox"
        : entry.memberships.map(({ path }) => path).join("; "),
    ].join(" — ")
  );
  const counts = new Map<string, number>();
  for (const label of labels) {
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  return new Map(
    targets.map((entry, index) => {
      const label = labels[index] ?? entry.title;
      return [
        entry.id,
        counts.get(label) === 1 ? label : `${label} — Item ID: ${entry.id}`,
      ];
    })
  );
};

const ResultRow = ({
  target,
  label,
  linked,
  first,
}: {
  target: RelationshipTarget;
  label: string;
  // Enter in the search field takes this row.
  first: boolean;
  linked: string | undefined;
}) => {
  const preview = targetPreview(target);
  const path = target.memberships[0]?.path;
  return (
    <ListboxItem
      value={target.id}
      label={label}
      aria-label={label}
      data-first-match={first ? "" : undefined}
      className="flex cursor-default items-start gap-3 rounded-sm border border-transparent p-3 outline-none hover:bg-highlight data-first-match:bg-highlight data-highlighted:focus-visible:focus-ring data-selected:border-selected-ring data-selected:bg-selection"
    >
      <ResultThumb preview={preview} />
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex items-baseline gap-2.5">
          <span className="min-w-0 flex-1 text-body-sm/[18px] font-medium wrap-anywhere">
            {target.title}
          </span>
          {target.itemType !== null && (
            <span className="shrink-0 text-caption text-subtle-foreground">
              {target.itemType}
            </span>
          )}
        </span>
        <Path path={path} plain />
        {linked !== undefined && (
          <span className="flex items-center gap-1 pt-0.5 text-caption tracking-caption text-muted-foreground">
            <Check
              aria-hidden="true"
              className="size-3 text-subtle-foreground"
              strokeWidth={2.2}
            />
            Linked · {linked}
          </span>
        )}
        {linked === undefined &&
          preview.url !== null &&
          preview.imageId === null && (
            <span className="pt-0.5 text-caption text-subtle-foreground">
              {hostname(preview.url)}
            </span>
          )}
      </span>
    </ListboxItem>
  );
};

type TypeFilter = (typeof itemTypes)[number] | "All";

const SearchBox = ({
  value,
  onChange,
  onEnter,
}: {
  value: string;
  onChange: (value: string) => void;
  onEnter: () => void;
}) => (
  <div className="relative shrink-0">
    <Search
      aria-hidden="true"
      className="pointer-events-none absolute top-3 left-3 size-4 text-subtle-foreground"
    />
    <input
      type="search"
      aria-label="Search Items"
      placeholder="Search Items…"
      value={value}
      maxLength={relationshipQueryLimit}
      // oxlint-disable-next-line jsx-a11y/no-autofocus -- the dialog opens to find an Item
      autoFocus
      className="h-10 w-full rounded-sm border border-border-strong bg-background pr-9 pl-[38px] text-body-sm text-foreground outline-none placeholder:text-subtle-foreground focus-visible:focus-ring [&::-webkit-search-cancel-button]:hidden"
      onChange={(event) => {
        onChange(event.target.value);
      }}
      onKeyDown={findFieldKeys(onEnter)}
    />
    {value !== "" && (
      <button
        type="button"
        aria-label="Clear search"
        className="absolute top-2.5 right-2.5 grid size-5 place-items-center rounded-xs text-subtle-foreground hover:text-foreground focus-visible:focus-ring"
        onClick={() => {
          onChange("");
        }}
      >
        <X aria-hidden="true" className="size-3.5" />
      </button>
    )}
  </div>
);

const TypeFilterMenu = ({
  value,
  onChange,
}: {
  value: TypeFilter;
  onChange: (value: TypeFilter) => void;
}) => (
  <DropdownMenu>
    <DropdownMenuTrigger
      render={
        <Button
          variant="ghost"
          size="sm"
          className="font-medium"
          aria-label={`Item type: ${value}`}
        />
      }
    >
      <span className="font-normal text-muted-foreground">Type:</span>
      {value}
      <ChevronDown aria-hidden="true" className="text-subtle-foreground" />
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" className="w-44">
      <DropdownMenuRadioGroup
        value={value}
        onValueChange={(next: TypeFilter) => {
          onChange(next);
        }}
      >
        {(["All", ...itemTypes] as const).map((entry) => (
          <DropdownMenuRadioItem key={entry} value={entry}>
            {entry}
          </DropdownMenuRadioItem>
        ))}
      </DropdownMenuRadioGroup>
    </DropdownMenuContent>
  </DropdownMenu>
);

const TypeControl = ({
  id,
  type,
  disabled,
  onChange,
}: {
  id: string;
  type: RelationshipType;
  disabled: boolean;
  onChange: (type: RelationshipType) => void;
}) => (
  <div className="flex flex-col gap-2.5">
    <span
      id={id}
      className="text-body-sm/[18px] font-semibold text-muted-foreground"
    >
      Relationship type
    </span>
    <SegmentedControl
      aria-labelledby={id}
      value={type}
      disabled={disabled}
      onValueChange={(value: string | null) => {
        const next = relationshipTypes.find((entry) => entry === value);
        if (next !== undefined) {
          onChange(next);
        }
      }}
      className="flex w-full rounded-sm border-border bg-card p-0.5 max-sm:grid max-sm:h-auto max-sm:grid-cols-2"
    >
      {relationshipTypes.map((entry) => (
        <SegmentedControlItem
          key={entry}
          value={entry}
          className="flex-1 px-2.5 text-body-sm font-normal"
        >
          {entry}
        </SegmentedControlItem>
      ))}
    </SegmentedControl>
  </div>
);

const relationshipVerbs: Record<RelationshipType, string> = {
  "related to": "is related to",
  "derived from": "is derived from",
  implements: "implements",
  "alternative to": "is an alternative to",
  supersedes: "supersedes",
};

const FooterStatus = ({
  error,
  type,
  chosen,
  chosenIsSource,
}: {
  error: Error | null;
  type: RelationshipType;
  chosen: string | undefined;
  chosenIsSource: boolean;
}) => {
  if (error === null) {
    // Says the whole Relationship, so its direction needs no working out.
    const other = <span className="font-medium text-foreground">{chosen}</span>;
    return (
      <p className="line-clamp-2 text-body-sm text-muted-foreground">
        {chosen === undefined && "Both Items remain unchanged."}
        {chosen !== undefined &&
          (chosenIsSource ? (
            <>
              {other} {relationshipVerbs[type]} This Item
            </>
          ) : (
            <>
              This Item {relationshipVerbs[type]} {other}
            </>
          ))}
      </p>
    );
  }
  return (
    <p role="alert" className="text-body-sm text-foreground">
      {error instanceof ORPCError && error.code === "NOT_FOUND"
        ? error.message
        : "Unable to add Relationship. Try again."}
    </p>
  );
};

const TargetCard = ({ target }: { target: RelationshipTarget }) => (
  <ItemCard
    title={target.title}
    itemType={target.itemType}
    path={target.memberships[0]?.path}
    preview={targetPreview(target)}
    aside={
      <Button
        variant="ghost"
        size="icon-xs"
        aria-label={`Open ${target.title}`}
        className="size-[22px] text-muted-foreground"
        render={
          <Link
            to="/items/$itemId"
            params={{ itemId: target.id }}
            target="_blank"
          />
        }
      >
        <ArrowUpRight aria-hidden="true" className="size-3.5" />
      </Button>
    }
  />
);

const defaultTrigger = {
  variant: "outline" as "outline" | "ghost",
  className: "w-full",
  icon: <Plus aria-hidden="true" />,
  label: "Add Relationship",
};

const matchCount = (count: number, loading: boolean) =>
  loading
    ? "Loading Items…"
    : `${count} match${count === 1 ? "" : "es"} · All Spaces`;

const DialogHeading = ({
  detail,
  closeDisabled,
}: {
  detail: ItemDetail;
  closeDisabled: boolean;
}) => (
  <div className="flex h-16 shrink-0 items-center gap-3 border-b border-divider pr-3.5 pl-6">
    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
      <DialogTitle className="text-title/[22px] font-semibold tracking-title">
        Add Relationship
      </DialogTitle>
      <DialogDescription className="truncate text-body-sm/[18px] text-subtle-foreground">
        From{" "}
        <span className="font-medium text-muted-foreground">
          {detail.title}
        </span>
        {detail.itemType !== null && ` · ${detail.itemType}`}
      </DialogDescription>
    </div>
    <DialogClose
      render={
        <Button
          variant="ghost"
          size="icon"
          aria-label="Close"
          className="text-muted-foreground"
          disabled={closeDisabled}
        />
      }
    >
      <X aria-hidden="true" className="size-4" />
    </DialogClose>
  </div>
);

const TargetList = ({
  entries,
  loaded,
  loop,
  value,
  disabled,
  linked,
  searched,
  onChange,
}: {
  searched: boolean;
  entries: RelationshipTarget[];
  loaded: boolean;
  loop: boolean;
  value: string;
  disabled: boolean;
  linked: Map<string, string>;
  onChange: (target: RelationshipTarget | undefined) => void;
}) => {
  const labels = targetLabels(entries);
  if (entries.length === 0) {
    return loaded ? (
      <p className="px-2 py-3 text-body-sm text-muted-foreground">
        No matching Items.
      </p>
    ) : null;
  }
  return (
    <Listbox
      aria-label="Items"
      value={value === "" ? null : value}
      disabled={disabled}
      loop={loop}
      onValueChange={(next: string | null) => {
        onChange(entries.find((entry) => entry.id === next));
      }}
      className="flex flex-col gap-1 outline-none"
    >
      {entries.map((entry, index) => (
        <ResultRow
          key={entry.id}
          target={entry}
          label={labels.get(entry.id) ?? entry.title}
          linked={linked.get(entry.id)}
          first={searched && index === 0}
        />
      ))}
    </Listbox>
  );
};

// The target list as the owner types: the server matches the whole Library.
const useRelationshipTargets = (sourceItemId: string, open: boolean) => {
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("All");
  const term = search.trim();
  const [settledTerm] = useDebouncedValue(term, { wait: 200 });
  const query = term === "" ? "" : settledTerm;
  const targets = useInfiniteQuery({
    ...rpcQuery.items.relationshipTargets.infiniteOptions({
      input: (page: number) => ({
        sourceItemId,
        page,
        query,
        itemType: typeFilter === "All" ? undefined : typeFilter,
      }),
      ...zeroBasedPages,
    }),
    enabled: open,
    placeholderData: keepPreviousData,
  });
  const entries = targets.data?.pages.flatMap((page) => page.items) ?? [];
  const total = targets.data?.pages[0]?.total ?? 0;
  const searching =
    term !== query || targets.isPending || targets.isPlaceholderData;
  return {
    search,
    setSearch,
    typeFilter,
    setTypeFilter,
    targets,
    entries,
    total,
    searching,
    failed: targets.isError && !targets.isFetchNextPageError,
  };
};

// Paper 06.2: find the other Item, choose the type, and see both Items with
// the direction between them before linking.
export const AddRelationshipDialog = ({
  detail,
  refreshing,
  trigger,
}: {
  // The trigger's look where it sits (Inspector, Related Items).
  trigger?: {
    label: string;
    variant?: "outline" | "ghost";
    className?: string;
    icon?: ReactNode;
  };
  detail: ItemDetail;
  refreshing: boolean;
}) => {
  const hydrated = useHydrated();
  const [open, setOpen] = useState(false);
  const {
    search,
    setSearch,
    typeFilter,
    setTypeFilter,
    targets,
    entries,
    total,
    searching,
    failed,
  } = useRelationshipTargets(detail.id, open);
  // Kept apart from the list: another search can leave the choice unlisted.
  const [selected, setSelected] = useState<RelationshipTarget>();
  const invalidate = useInvalidateLibrary();
  const [triggerElement, setTriggerElement] = useState<HTMLElement | null>(
    null
  );
  // The offer that follows takes the focus and hands it back to the trigger.
  const [offering, setOffering] = useState(false);
  const prepareOffer = usePrepareDeprecateOffer();
  const mutation = useMutation(
    rpcQuery.items.addRelationship.mutationOptions({
      onSuccess: async (_, { type: saved, targetItemId }) => {
        await invalidate(libraryWrites.relationship());
        const superseded = targetItemId === detail.id ? detail : selected;
        const showOffer =
          saved === "supersedes" && superseded !== undefined
            ? await prepareOffer({
                item: superseded,
                trigger: triggerElement,
              })
            : undefined;
        setOffering(showOffer !== undefined);
        setOpen(false);
        showOffer?.();
      },
    })
  );
  // Reads left to right from This Item, which the owner is on: "This Item is
  // derived from the chosen one". Swap turns it around.
  const defaults: RelationshipInput & { chosenIsSource: boolean } = {
    sourceItemId: detail.id,
    targetItemId: "",
    type: "related to",
    chosenIsSource: false,
  };
  const form = useForm({
    defaultValues: defaults,
    onSubmit: async ({ value, formApi }) => {
      const input = relationshipInput.parse(
        value.chosenIsSource && !symmetric.has(value.type)
          ? {
              sourceItemId: value.targetItemId,
              targetItemId: detail.id,
              type: value.type,
            }
          : {
              sourceItemId: detail.id,
              targetItemId: value.targetItemId,
              type: value.type,
            }
      );
      await mutation.mutateAsync(input);
      formApi.reset();
    },
  });
  const isSubmitting = useSelector(form.store, (state) => state.isSubmitting);
  const { type, chosenIsSource } = useSelector(
    form.store,
    (state) => state.values
  );
  const linked = new Map(
    detail.relationships.map((relationship) => [
      relationship.otherItem.id,
      relationshipLabel(detail.id, relationship),
    ])
  );
  const disabled = isSubmitting || failed;
  const canSubmit = !disabled && selected !== undefined;
  const choose = (target: RelationshipTarget | undefined) => {
    setSelected(target);
    form.setFieldValue("targetItemId", target?.id ?? "");
    mutation.reset();
  };
  const thisCard = (
    <ItemCard
      title={detail.title}
      itemType={detail.itemType}
      path={detail.memberships[0]?.path}
      preview={detailCardPreview(detail)}
      aside={
        <span className="flex h-[22px] items-center rounded-full border border-border-badge px-2 text-caption font-medium text-subtle-foreground">
          This Item
        </span>
      }
    />
  );
  const otherCard =
    selected === undefined ? <EmptyCard /> : <TargetCard target={selected} />;
  const chosenFirst = chosenIsSource && !symmetric.has(type);
  const look = { ...defaultTrigger, ...trigger };

  return (
    <Dialog
      open={open}
      onOpenChange={(next, details) => {
        if (isSubmitting) {
          details.cancel();
          return;
        }
        setOffering(false);
        if (next) {
          form.reset();
          mutation.reset();
          setSearch("");
          setTypeFilter("All");
          setSelected(undefined);
        }
        setOpen(next);
      }}
    >
      <DialogTrigger
        ref={setTriggerElement}
        data-deprecate-offer={look.label}
        render={
          <Button
            variant={look.variant}
            className={look.className}
            disabled={!hydrated || refreshing}
          />
        }
      >
        {look.icon}
        {look.label}
      </DialogTrigger>
      <DialogContent
        showCloseButton={false}
        finalFocus={!offering}
        className="flex max-h-[calc(100dvh-2rem)] w-[min(1200px,calc(100%-2rem))] max-w-none flex-col gap-0 overflow-hidden rounded-lg border border-border-raised bg-card p-0 shadow-[0_24px_64px_#00000066] sm:max-w-none"
      >
        <DialogHeading detail={detail} closeDisabled={isSubmitting} />
        <form
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={(event) => {
            event.preventDefault();
            if (canSubmit) {
              void form.handleSubmit().catch(() => {
                // Keep the draft and show the mutation error.
              });
            }
          }}
        >
          <div className="flex max-h-[calc(100dvh-11.5rem)] min-h-0 flex-col overflow-y-auto lg:h-[514px] lg:flex-row lg:overflow-visible">
            <div
              data-find=""
              className="flex shrink-0 flex-col gap-3 border-divider pt-5 pr-4 pb-4 pl-5 max-lg:h-80 max-lg:border-b lg:w-[400px] lg:border-r"
            >
              <SearchBox
                value={search}
                onChange={setSearch}
                onEnter={() => {
                  if (search.trim() !== "" && !searching && !disabled) {
                    choose(entries[0]);
                  }
                }}
              />
              <div className="flex shrink-0 items-center justify-between pl-2">
                <output className="text-caption tracking-caption text-subtle-foreground">
                  {matchCount(total, searching && !failed)}
                </output>
                <TypeFilterMenu value={typeFilter} onChange={setTypeFilter} />
              </div>
              {failed && (
                <RetryAlert
                  message="Unable to load Items."
                  pending={targets.isFetching}
                  onRetry={() => {
                    void targets.refetch();
                  }}
                />
              )}
              <div className="-mr-2 min-h-0 flex-1 overflow-y-auto pr-2">
                <TargetList
                  entries={entries}
                  loaded={!searching}
                  loop={!targets.hasNextPage}
                  value={selected?.id ?? ""}
                  disabled={disabled}
                  linked={linked}
                  searched={search.trim() !== "" && !searching}
                  onChange={choose}
                />
                {!searching && (
                  <LoadMore
                    shown={entries.length}
                    total={total}
                    query={targets}
                  />
                )}
              </div>
            </div>
            <div className="flex min-w-0 flex-col gap-5 px-6 py-5 max-lg:shrink-0 lg:flex-1">
              <TypeControl
                id={`${detail.id}-relationship-type`}
                type={type}
                disabled={isSubmitting}
                onChange={(next) => {
                  form.setFieldValue("type", next);
                  mutation.reset();
                }}
              />
              <div className="grid gap-3 sm:min-h-0 sm:flex-1 sm:grid-cols-[minmax(0,1fr)_8rem_minmax(0,1fr)] sm:gap-0">
                {chosenFirst ? otherCard : thisCard}
                <Connector
                  type={type}
                  disabled={isSubmitting}
                  onSwap={() => {
                    form.setFieldValue("chosenIsSource", !chosenIsSource);
                  }}
                />
                {chosenFirst ? thisCard : otherCard}
              </div>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center justify-end gap-x-4 gap-y-3 border-t border-divider py-4 pr-5 pl-6">
            <div className="flex min-w-48 flex-1 flex-col gap-[3px]">
              <FooterStatus
                error={mutation.error}
                type={type}
                chosen={selected?.title}
                chosenIsSource={chosenFirst}
              />
            </div>
            <DialogClose
              render={
                <Button
                  variant="outline"
                  size="lg"
                  className="font-semibold"
                  disabled={isSubmitting}
                />
              }
            >
              Cancel
            </DialogClose>
            <Button
              type="submit"
              size="lg"
              className="px-5 font-bold"
              disabled={!canSubmit}
            >
              {isSubmitting ? "Adding…" : "Add Relationship"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};
