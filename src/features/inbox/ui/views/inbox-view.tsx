import { useForm } from "@tanstack/react-form";
import {
  noop,
  useMutation,
  useQuery,
  useQueryClient,
  useSuspenseInfiniteQuery,
} from "@tanstack/react-query";
import type {
  InfiniteData,
  UseSuspenseInfiniteQueryResult,
} from "@tanstack/react-query";
import { getRouteApi, Link, useNavigate } from "@tanstack/react-router";
import { Listbox } from "@ui-sdk/react/listbox";
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  Inbox,
  Plus,
  SquareArrowOutUpRight,
} from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import type { CSSProperties } from "react";

import { LoadMore } from "@/components/layout/load-more";
import { keepPageFocus } from "@/components/layout/route-focus";
import { Button } from "@/components/ui/button";
import { Field, FieldError } from "@/components/ui/field";
import { TrashIcon } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { toast } from "@/components/ui/toast";
import {
  collectionLineage,
  collectionPath,
  CollectionPicker,
  spaceColor,
  useItemActions,
} from "@/features/collections/public";
import { itemSelectionLimit } from "@/features/collections/schemas";
import type { CollectionSummary } from "@/features/collections/schemas";
import { inboxOptions } from "@/features/inbox/queries";
import {
  InboxHeading,
  InboxLoadError,
} from "@/features/inbox/ui/components/inbox-states";
import {
  FirstChangeNote,
  ItemActionsMenu,
  ItemDialog,
  ItemReading,
  LinkedItemError,
  OrderMenu,
  OriginFilter,
  PropertyRow,
  TagChips,
  WorkbenchContextMenu,
  WorkbenchPane,
  WorkbenchRow,
  focusSelectedRow,
  itemAge,
  itemSourceLabel,
  lifecycleErrorMessage,
  savedBy,
  useNewItem,
  useListEnd,
  useTagUpdate,
  useNarrowPreview,
  useSuccessor,
  useWorkbenchRows,
  useWorkbenchView,
} from "@/features/items/public";
import type { WorkbenchRows } from "@/features/items/public";
import {
  originName,
  splitTags,
  stanceLabels,
  typedTags,
} from "@/features/items/schemas";
import type {
  InboxItem,
  InboxPage,
  ItemDetail,
} from "@/features/items/schemas";
import { isNotFound, retryUnlessGone } from "@/lib/orpc/errors";
import { rpcQuery } from "@/lib/orpc/query";
import { useInvalidateLibrary } from "@/lib/orpc/use-invalidate-library";
import { cn } from "@/lib/utils";

const inboxRoute = getRouteApi("/_owner/inbox");

type SpaceInk = CSSProperties & { "--space-ink": string };

const inkOf = (collections: CollectionSummary[], entry: CollectionSummary) =>
  spaceColor(collectionLineage(collections, entry)[0]?.name ?? "");

interface AddRequest {
  itemIds: string[];
  title: string;
  collections: CollectionSummary[];
}

// Only the Memberships this write created. An Item filed from elsewhere in the
// meantime keeps its Membership when the receipt is undone.
interface Receipt {
  title: string;
  collections: CollectionSummary[];
  added: { itemId: string; collectionId: string }[];
}

// Adds the chosen Items to every checked Collection, then reports what was
// added so it can be undone. Each Collection is its own write: one failing
// leaves the others in place.
const useAddToCollections = (onAdded: (receipt: Receipt) => void) => {
  const invalidate = useInvalidateLibrary();
  const add = useMutation(rpcQuery.collections.addItems.mutationOptions());
  const remove = useMutation(
    rpcQuery.collections.removeMembership.mutationOptions()
  );
  return {
    pending: add.isPending || remove.isPending,
    add: async (request: AddRequest) => {
      const results = await Promise.allSettled(
        request.collections.map(
          async (target) =>
            await add.mutateAsync({
              itemIds: request.itemIds,
              collectionId: target.id,
            })
        )
      );
      const saved = request.collections.filter(
        (_, index) => results[index]?.status === "fulfilled"
      );
      const failed = request.collections.filter(
        (_, index) => results[index]?.status !== "fulfilled"
      );
      if (failed.length > 0) {
        const refused = results.find((result) => result.status === "rejected");
        toast.add({
          title: "Unable to add to Collection",
          description: isNotFound(refused?.reason)
            ? "The Item or Collection was moved to Trash or deleted."
            : failed.map(({ name }) => name).join(", "),
          type: "error",
        });
      }
      await invalidate();
      if (saved.length > 0) {
        onAdded({
          title: request.title,
          collections: saved,
          added: results.flatMap((result, index) => {
            const target = request.collections[index];
            return result.status === "fulfilled" && target
              ? result.value.added.map((itemId) => ({
                  itemId,
                  collectionId: target.id,
                }))
              : [];
          }),
        });
      }
      return saved.length > 0;
    },
    undo: async (receipt: Receipt) => {
      const results = await Promise.allSettled(
        receipt.added.map(
          async (membership) => await remove.mutateAsync(membership)
        )
      );
      await invalidate();
      const undone = results.every(({ status }) => status === "fulfilled");
      if (!undone) {
        toast.add({ title: "Unable to undo", type: "error" });
      }
      return undone;
    },
  };
};

const AddToCollection = ({
  itemIds,
  title,
  pending,
  label = "Add to Collection",
  onAdd,
}: {
  itemIds: string[];
  title: string;
  pending: boolean;
  label?: string;
  onAdd: (request: AddRequest) => Promise<boolean>;
}) => {
  const [open, setOpen] = useState(false);
  const [checked, setChecked] = useState<string[]>([]);
  const { data: collections = [] } = useQuery(
    rpcQuery.collections.list.queryOptions()
  );
  const chosen = checked.flatMap((id) => {
    const entry = collections.find((collection) => collection.id === id);
    return entry ? [entry] : [];
  });
  const [first] = chosen;
  let confirm = "Choose a Collection";
  if (first && chosen.length === 1) {
    confirm = `Add to ${collectionPath(collections, first)}`;
  } else if (chosen.length > 1) {
    confirm = `Add to ${chosen.length} Collections`;
  }
  const submit = async () => {
    if (chosen.length === 0 || pending) {
      return;
    }
    const added = await onAdd({ itemIds, title, collections: chosen });
    if (added) {
      setOpen(false);
      setChecked([]);
    }
  };
  const toggle = (id: string) => {
    setChecked((previous) =>
      previous.includes(id)
        ? previous.filter((entry) => entry !== id)
        : [...previous, id]
    );
  };
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) {
          setChecked([]);
        }
      }}
    >
      <PopoverTrigger
        disabled={itemIds.length === 0}
        render={
          <Button
            variant="outline"
            className="h-8 gap-1.5 border-border-strong px-2.5 font-sans data-popup-open:bg-selection data-popup-open:inset-ring-1 data-popup-open:inset-ring-ring"
          />
        }
      >
        <Plus aria-hidden="true" />
        {label}
        <ChevronDown aria-hidden="true" className="text-subtle-foreground" />
      </PopoverTrigger>
      <PopoverContent
        align="end"
        aria-label="Add to Collection"
        className="w-84 gap-0 rounded-md p-1.5 font-sans"
        // Enter checks a Collection; with Command or Control it confirms.
        onKeyDownCapture={(event) => {
          if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
            event.preventDefault();
            event.stopPropagation();
            void submit();
          }
        }}
      >
        <CollectionPicker
          label="Add to Collection"
          collections={collections}
          checked={checked}
          className="max-h-72 px-0"
          onSelect={({ id }) => {
            toggle(id);
          }}
        />
        <div className="mt-1.5 flex flex-col gap-2 border-t border-divider px-1 pt-2.5">
          <Button
            disabled={chosen.length === 0 || pending}
            className="h-8 w-full"
            onClick={() => {
              void submit();
            }}
          >
            <span className="min-w-0 truncate">{confirm}</span>
          </Button>
          <p className="truncate pb-1 text-center text-caption text-subtle-foreground">
            Leaves the Inbox once added · {title}
          </p>
        </div>
      </PopoverContent>
    </Popover>
  );
};

const AddTags = ({
  itemIds,
  compact = false,
  onAdded,
}: {
  itemIds: string[];
  compact?: boolean;
  onAdded?: () => void;
}) => {
  const [open, setOpen] = useState(false);
  const errorId = useId();
  const { pending, tag } = useItemActions();
  const form = useForm({
    defaultValues: { tags: "" },
    onSubmit: async ({ value }) => {
      const tags = splitTags(value.tags);
      if (tags.length > 0 && (await tag(itemIds, tags))) {
        form.reset();
        setOpen(false);
        onAdded?.();
      }
    },
  });
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        disabled={itemIds.length === 0}
        render={
          <Button
            variant="ghost"
            className={cn("h-8 px-2.5 font-sans", compact && "h-7 font-normal")}
          />
        }
      >
        Tags
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 gap-2 p-3 font-sans">
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void form.handleSubmit();
          }}
        >
          <form.Field name="tags" validators={{ onSubmit: typedTags }}>
            {(field) => (
              <Field
                className="min-w-0 flex-1"
                data-invalid={!field.state.meta.isValid}
              >
                <Input
                  aria-label="Add Tags"
                  aria-invalid={!field.state.meta.isValid}
                  aria-describedby={
                    field.state.meta.isValid ? undefined : errorId
                  }
                  placeholder="Tags, separated by commas"
                  value={field.state.value}
                  autoFocus
                  onChange={(event) => {
                    field.handleChange(event.target.value);
                  }}
                />
                <FieldError id={errorId} errors={field.state.meta.errors} />
              </Field>
            )}
          </form.Field>
          <Button type="submit" disabled={pending}>
            Add
          </Button>
        </form>
      </PopoverContent>
    </Popover>
  );
};

const InboxTags = ({ detail }: { detail: ItemDetail }) => {
  const { pending, removeTag } = useTagUpdate(detail);
  return (
    <TagChips
      tags={detail.tags}
      disabled={pending}
      onRemove={(tag) => {
        removeTag(tag, {
          onError: (error) => {
            toast.add({
              title: lifecycleErrorMessage(error, "Unable to remove the Tag."),
              type: "error",
            });
          },
        });
      }}
    />
  );
};

const InboxPane = ({
  entry,
  pending,
  onAdd,
  onOpen,
  onEdit,
  now,
  narrow,
}: {
  entry: InboxItem;
  pending: boolean;
  narrow: ReturnType<typeof useNarrowPreview>;
  onAdd: (request: AddRequest) => Promise<boolean>;
  onOpen: () => void;
  onEdit: () => void;
  now: number;
}) => {
  const detail = useQuery(
    rpcQuery.items.detail.queryOptions({
      input: { id: entry.id },
      retry: retryUnlessGone,
      // The Item may have changed or gone elsewhere since it was last shown.
      staleTime: 0,
    })
  );
  const host = URL.parse(entry.preview.url ?? "")?.hostname.replace(
    /^www\./u,
    ""
  );
  const notes = detail.data?.notes.trim() ?? "";
  return (
    <WorkbenchPane
      title={entry.title}
      backLabel="Back to Inbox"
      narrow={narrow}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h2 className="min-w-0 font-sans text-2xl leading-8 font-semibold tracking-h2 wrap-anywhere">
          {entry.title}
        </h2>
        <div className="flex flex-wrap items-center gap-1">
          <AddTags itemIds={[entry.id]} />
          <Button
            variant="ghost"
            className="h-8 px-2.5 font-sans"
            onClick={onEdit}
          >
            Edit Item
          </Button>
          <Link
            to="/items/$itemId"
            params={{ itemId: entry.id }}
            className="inline-flex h-8 items-center gap-1.5 rounded-sm border border-border-strong px-2.5 font-sans text-label font-medium outline-none hover:bg-highlight focus-visible:focus-ring"
          >
            <SquareArrowOutUpRight aria-hidden="true" className="size-3.5" />
            Open
          </Link>
          <AddToCollection
            itemIds={[entry.id]}
            title={entry.title}
            pending={pending}
            onAdd={onAdd}
          />
          <ItemActionsMenu item={entry} onOpen={onOpen} />
        </div>
      </div>
      <div className="-mt-3 flex flex-wrap items-center gap-2 font-sans text-body-sm">
        <span className="text-muted-foreground">
          {entry.itemType ?? "No type"}
        </span>
        {host !== undefined && host !== "" && entry.preview.url !== null && (
          <>
            <span aria-hidden="true" className="text-subtle-foreground">
              ·
            </span>
            <a
              href={entry.preview.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-0.5 text-muted-foreground hover:text-foreground"
            >
              {host}
              <ArrowUpRight aria-hidden="true" className="size-3.5" />
            </a>
          </>
        )}
        <span aria-hidden="true" className="text-subtle-foreground">
          ·
        </span>
        <span className="text-subtle-foreground">{savedBy(entry.origin)}</span>
        <span aria-hidden="true" className="text-subtle-foreground">
          ·
        </span>
        <time dateTime={entry.createdAt} className="text-subtle-foreground">
          {itemAge(entry.createdAt, now)} ago
        </time>
      </div>
      <FirstChangeNote detail={detail.data} />
      <div className="flex flex-col gap-9">
        <ItemReading detail={detail.data} query={detail} itemId={entry.id} />
        <div className="flex flex-wrap items-start gap-6">
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <h3 className="text-caption font-medium tracking-caption text-subtle-foreground">
              Description
            </h3>
            <p className="font-sans text-body leading-6">
              {entry.description ?? "No description yet."}
            </p>
          </div>
          {notes !== "" && (
            <aside className="flex w-85 max-w-full shrink-0 flex-col gap-2 rounded-md bg-card px-4 pt-3.5 pb-4">
              <h3 className="flex items-center gap-2 text-body-sm font-medium">
                <span
                  aria-hidden="true"
                  className="grid size-5 place-items-center rounded-full bg-selection text-[9px] font-semibold"
                >
                  {originName(entry.origin).slice(0, 2).toUpperCase()}
                </span>
                Your note
              </h3>
              <p className="line-clamp-6 text-sm leading-[21px] whitespace-pre-wrap">
                {notes}
              </p>
            </aside>
          )}
        </div>
        <div className="flex flex-col gap-1.5 border-t border-divider pt-4 pb-8">
          <PropertyRow label="Collections">
            <span className="text-muted-foreground">None yet</span>
          </PropertyRow>
          <PropertyRow label="Tags">
            {detail.data && detail.data.tags.length > 0 ? (
              <InboxTags detail={detail.data} />
            ) : (
              <span className="text-muted-foreground">
                {detail.isPending ? "Loading…" : "None yet"}
              </span>
            )}
          </PropertyRow>
          <PropertyRow label="Stance">
            <span className="text-muted-foreground">
              {detail.data ? stanceLabels[detail.data.stance] : "…"}
            </span>
          </PropertyRow>
        </div>
      </div>
    </WorkbenchPane>
  );
};

const isSelectAll = (event: unknown) =>
  event instanceof KeyboardEvent &&
  (event.ctrlKey || event.metaKey) &&
  event.key.toLowerCase() === "a";

type AddActions = ReturnType<typeof useAddToCollections>;

const ReceiptRow = ({
  receipt,
  collections,
  pending,
  onUndo,
}: {
  receipt: Receipt;
  collections: CollectionSummary[];
  pending: boolean;
  onUndo: () => void;
}) => {
  const [target] = receipt.collections;
  if (!target) {
    return null;
  }
  const ink: SpaceInk = { "--space-ink": inkOf(collections, target) };
  return (
    <output
      className="flex h-13 items-center gap-3.5 rounded-md border border-dashed border-border px-2"
      style={ink}
    >
      <span className="grid size-6 shrink-0 place-items-center rounded-full bg-secondary">
        <Check aria-hidden="true" className="size-3.5" />
      </span>
      <p className="min-w-0 flex-1 truncate font-sans text-body-sm text-muted-foreground">
        {receipt.title} · added to{" "}
        <span className="text-(--space-ink)">
          {receipt.collections.length === 1
            ? collectionPath(collections, target)
            : `${receipt.collections.length} Collections`}
        </span>
      </p>
      <Button
        variant="secondary"
        className="h-7 px-2.5 text-xs"
        disabled={pending}
        onClick={onUndo}
      >
        Undo
      </Button>
    </output>
  );
};

const useSelectedItem = (
  items: InboxItem[],
  selectedId: string | undefined,
  listed: ReturnType<typeof useWorkbenchView>["listed"],
  hasNextPage: boolean
) => {
  const successor = useSuccessor(items, selectedId, listed);
  const loaded = items.find((entry) => entry.id === selectedId);
  // The link can name an Item the loaded pages do not hold.
  const beyondPages =
    selectedId !== undefined && loaded === undefined && hasNextPage;
  const linked = useQuery({
    ...rpcQuery.items.inboxEntry.queryOptions({
      input: { id: selectedId ?? "", origin: listed.origin },
    }),
    enabled: beyondPages,
  });
  // Null data means the Item left the Inbox; without data it is not known yet.
  const waiting = beyondPages && linked.data === undefined;
  return {
    selected:
      loaded ??
      (beyondPages ? linked.data : undefined) ??
      (waiting ? null : successor),
    failed: waiting && linked.isError ? linked : null,
  };
};

const InboxWorkbench = ({
  rows: { counts, total, outdated, items, hasNextPage },
  query,
  view,
  setView,
  listed,
  receipt,
  actions,
  onUndo,
}: ReturnType<typeof useWorkbenchView> & {
  rows: WorkbenchRows<InboxItem>;
  query: UseSuspenseInfiniteQueryResult<InfiniteData<InboxPage>>;
  receipt: Receipt | null;
  actions: AddActions;
  onUndo: () => void;
}) => {
  const client = useQueryClient();
  const navigate = useNavigate();
  const { item: selectedId } = inboxRoute.useSearch();
  const { dataUpdatedAt: now } = query;
  const end = useListEnd(items);
  const itemActions = useItemActions();
  const [selecting, setSelecting] = useState(false);
  const [checked, setChecked] = useState<string[]>([]);
  // Selecting the whole list waits for its ids. A later choice wins over them.
  const choice = useRef(0);
  const choose = (ids: string[]) => {
    choice.current += 1;
    setChecked(ids);
  };
  const { data: collections = [] } = useQuery(
    rpcQuery.collections.list.queryOptions()
  );
  const { selected, failed } = useSelectedItem(
    items,
    selectedId,
    listed,
    hasNextPage
  );
  const focusedReceipt = useRef(receipt);
  const shownId = selected?.id;
  // A linked Item can leave the list before its replacement is known.
  useEffect(() => {
    if (
      receipt !== null &&
      receipt !== focusedReceipt.current &&
      !selecting &&
      shownId !== undefined &&
      !receipt.added.some(({ itemId }) => itemId === shownId)
    ) {
      focusedReceipt.current = receipt;
      focusSelectedRow();
    }
  }, [receipt, selecting, shownId]);
  const narrow = useNarrowPreview(selectedId, selected?.id);
  const select = (id: string | undefined, openDialog = false) => {
    navigate({
      to: "/inbox",
      search: { item: id, open: openDialog || undefined },
      replace: true,
      resetScroll: false,
    }).catch(noop);
  };
  const edit = async (id: string) => {
    // Back must find this Item even when it was only selected by default.
    await navigate({
      to: "/inbox",
      search: { item: id },
      replace: true,
      resetScroll: false,
    });
    await navigate({
      to: "/items/$itemId",
      params: { itemId: id },
      search: { edit: true },
    });
  };
  // Covers the whole list, not only the loaded pages; again clears it.
  const toggleAll = async () => {
    if (checked.length >= Math.min(total, itemSelectionLimit)) {
      choose([]);
      return;
    }
    choice.current += 1;
    const { current: request } = choice;
    try {
      const ids = await client.query(
        rpcQuery.items.inboxIds.queryOptions({
          input: { origin: listed.origin, order: listed.order },
          // A batch write must not reach Items filed elsewhere since.
          staleTime: 0,
        })
      );
      if (choice.current === request) {
        choose(ids);
      }
    } catch {
      toast.add({
        title: "Unable to select all Items. Try again.",
        type: "error",
      });
    }
  };
  const clearSelection = () => {
    choose([]);
    setSelecting(false);
    narrow.setOpened(false);
  };
  const stopSelecting = () => {
    clearSelection();
    focusSelectedRow();
  };
  const add = async (next: AddRequest) => {
    const added = await actions.add(next);
    if (added) {
      clearSelection();
    }
    return added;
  };
  return (
    <div className="flex min-h-[640px] flex-col border-t border-divider lg:flex-row">
      <div
        className={cn(
          "flex w-full shrink-0 flex-col gap-3 border-divider pt-4 pb-8 lg:w-104 lg:border-r lg:pr-4",
          narrow.open && "max-lg:hidden"
        )}
      >
        <div className="flex flex-col gap-2">
          <OriginFilter
            counts={counts}
            value={view.origin}
            onValueChange={(origin) => {
              // The checked Items may not be listed under another filter.
              choose([]);
              setView({ ...view, origin, since: now });
            }}
          />
          <div
            className={cn(
              "flex items-center justify-between pl-2.5",
              // The actions need the whole row of a phone.
              selecting && "max-sm:pl-0 max-sm:*:first:hidden"
            )}
          >
            <OrderMenu
              value={view.order}
              onValueChange={(order) => {
                choose([]);
                setView({ ...view, order, since: now });
              }}
            />
            {selecting ? (
              <div className="flex items-center gap-1">
                <AddToCollection
                  itemIds={checked}
                  title={`${checked.length} ${checked.length === 1 ? "Item" : "Items"}`}
                  label={`Add ${checked.length}`}
                  pending={actions.pending}
                  onAdd={add}
                />
                <AddTags compact itemIds={checked} onAdded={stopSelecting} />
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Move ${checked.length} to Trash`}
                  title="Move to Trash"
                  disabled={checked.length === 0 || itemActions.pending}
                  onClick={() => {
                    void itemActions.trash(checked).then((ok) => {
                      if (ok) {
                        stopSelecting();
                      }
                      return ok;
                    });
                  }}
                >
                  <TrashIcon aria-hidden="true" className="text-destructive" />
                </Button>
                <Button
                  variant="ghost"
                  className="h-7 px-2.5 font-sans font-normal"
                  onClick={stopSelecting}
                >
                  Cancel
                </Button>
              </div>
            ) : (
              <Button
                variant="ghost"
                className="h-7 px-2.5 font-sans font-normal text-muted-foreground"
                onClick={() => {
                  setSelecting(true);
                }}
              >
                Select
              </Button>
            )}
          </div>
        </div>
        {receipt && (
          <ReceiptRow
            receipt={receipt}
            collections={collections}
            pending={actions.pending}
            onUndo={onUndo}
          />
        )}
        {outdated && (
          <output className="py-6 text-body-sm text-muted-foreground">
            Loading Items…
          </output>
        )}
        {selecting ? (
          <Listbox
            key="select"
            multiple
            aria-label="Inbox Items"
            value={checked}
            loop={!hasNextPage}
            onHighlight={end.handleHighlight}
            onValueChange={(value: string[], { event }) => {
              if (hasNextPage && isSelectAll(event)) {
                void toggleAll();
              } else {
                choose(value);
              }
            }}
            className="flex flex-col gap-0.5 outline-none"
          >
            {items.map((entry) => (
              <InboxRow key={entry.id} entry={entry} now={now} checkbox />
            ))}
          </Listbox>
        ) : (
          <WorkbenchContextMenu
            items={items}
            onSelect={select}
            onOpen={(id) => {
              select(id, true);
            }}
          >
            <Listbox
              key="browse"
              aria-label="Inbox Items"
              value={selected?.id ?? null}
              // The last loaded row is not the end of the list.
              loop={!hasNextPage}
              onHighlight={end.handleHighlight}
              onValueChange={(value: string | null) => {
                if (value !== null) {
                  select(value);
                }
              }}
              className="flex flex-col gap-0.5 outline-none"
            >
              {items.map((entry) => (
                <InboxRow
                  key={entry.id}
                  entry={entry}
                  now={now}
                  onOpen={() => {
                    select(entry.id);
                    narrow.setOpened(true);
                  }}
                />
              ))}
            </Listbox>
          </WorkbenchContextMenu>
        )}
        {failed && <LinkedItemError query={failed} />}
        {!outdated && (
          <LoadMore
            shown={items.length}
            total={total}
            reached={end.reached}
            query={query}
          />
        )}
      </div>
      {selected && (
        <InboxPane
          key={selected.id}
          entry={selected}
          pending={actions.pending}
          narrow={narrow}
          now={now}
          onAdd={add}
          onOpen={() => {
            select(selected.id, true);
          }}
          onEdit={() => {
            edit(selected.id).catch(noop);
          }}
        />
      )}
    </div>
  );
};

// Opens exactly the Item in the URL. A link or refresh can name an Item that
// has left the Inbox since; its own details show where it is now.
const InboxItemDialog = () => {
  const navigate = useNavigate();
  const { item: itemId, open } = inboxRoute.useSearch();
  const { data: detail } = useQuery({
    ...rpcQuery.items.detail.queryOptions({ input: { id: itemId ?? "" } }),
    enabled: open === true && itemId !== undefined,
  });
  const inInbox =
    detail?.lifecycle === "active" && detail.memberships.length === 0;
  return (
    <ItemDialog
      itemId={open === true ? itemId : undefined}
      origin={
        <>
          <span className="text-foreground">Inbox</span>
          {inInbox && " · No Collections"}
        </>
      }
      onClose={() => {
        navigate({
          to: "/inbox",
          search: { item: itemId },
          replace: true,
          resetScroll: false,
        }).catch(noop);
      }}
    />
  );
};

const InboxRow = ({
  entry,
  now,
  checkbox = false,
  onOpen,
}: {
  entry: InboxItem;
  now: number;
  checkbox?: boolean;
  onOpen?: () => void;
}) => (
  <WorkbenchRow
    onOpen={onOpen}
    entry={entry}
    now={now}
    checkbox={checkbox}
    meta={
      <span className="truncate">
        {[
          entry.itemType,
          itemSourceLabel(entry.preview),
          originName(entry.origin),
        ]
          .filter(Boolean)
          .join(" · ")}
      </span>
    }
  />
);

const InboxEmpty = () => {
  const newItem = useNewItem();
  return (
    <div className="flex min-h-[520px] flex-col items-center justify-center gap-4 border-t border-divider pb-16 text-center font-sans">
      <Inbox aria-hidden="true" className="size-8 text-subtle-foreground" />
      <div className="flex flex-col gap-1">
        <h2 className="text-title font-semibold">Inbox is clear</h2>
        <p className="w-110 max-w-full text-body text-muted-foreground">
          New Items without a Collection, saved by you, Claude Code or Codex,
          land here until you add them to a Collection.
        </p>
      </div>
      <Button
        disabled={newItem === null}
        className="h-8 gap-1.5 px-3 font-semibold"
        {...newItem}
      >
        <Plus aria-hidden="true" />
        New Item
      </Button>
    </div>
  );
};

export const InboxView = () => {
  const workbench = useWorkbenchView();
  const options = inboxOptions(workbench.listed);
  const query = useSuspenseInfiniteQuery(options);
  const rows = useWorkbenchRows(workbench, options.queryKey, query);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const actions = useAddToCollections(setReceipt);
  const isEmpty = rows.counts.total === 0;
  useEffect(() => {
    if (receipt && isEmpty) {
      keepPageFocus();
    }
  }, [isEmpty, receipt]);
  const { data: collections = [] } = useQuery(
    rpcQuery.collections.list.queryOptions()
  );
  const undo = () => {
    if (receipt) {
      void actions.undo(receipt).then((undone) => {
        if (undone) {
          setReceipt(null);
          focusSelectedRow();
        }
        return undone;
      });
    }
  };
  if (query.isRefetchError) {
    return (
      <InboxLoadError
        retrying={query.isFetching}
        onRetry={() => {
          void query.refetch();
        }}
      />
    );
  }
  return (
    <section aria-label="Inbox" className="flex flex-col">
      <InboxHeading count={rows.counts.total} />
      {isEmpty ? (
        <>
          {receipt && (
            <div className="w-full pb-3 lg:w-104">
              <ReceiptRow
                receipt={receipt}
                collections={collections}
                pending={actions.pending}
                onUndo={undo}
              />
            </div>
          )}
          <InboxEmpty />
        </>
      ) : (
        <InboxWorkbench
          {...workbench}
          rows={rows}
          query={query}
          receipt={receipt}
          actions={actions}
          onUndo={undo}
        />
      )}
      <InboxItemDialog />
    </section>
  );
};
