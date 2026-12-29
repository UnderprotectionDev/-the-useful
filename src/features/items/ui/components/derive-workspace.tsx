import { Link } from "@tanstack/react-router";
import {
  ArrowUpRight,
  ChevronRight,
  Code,
  FileIcon,
  ImageIcon,
  Lock,
  PanelLeftOpen,
  Plus,
  TextQuote,
  X,
} from "lucide-react";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { ReactNode } from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { DialogDescription, DialogTitle } from "@/components/ui/dialog";
import {
  collectionPath,
  MembershipPicker,
  spaceColor,
} from "@/features/collections/public";
import type { CollectionSummary } from "@/features/collections/schemas";
import { stanceLabels } from "@/features/items/schemas";
import type { ItemDetail } from "@/features/items/schemas";
import {
  ItemPath,
  SpaceSwatch,
} from "@/features/items/ui/components/detail/item-path";
import {
  detailCardPreview,
  PreviewFigure,
} from "@/features/items/ui/components/item-card-preview";
import type { CaptureDraft } from "@/features/items/ui/forms/capture-draft";
import { cn } from "@/lib/utils";

// Paper 06.3 Derive workspace: the read-only source beside the shared
// Capture editor, with its Destination column. The Relationship is fixed.

export const DeriveHeader = ({
  source,
  disabled,
  onClose,
}: {
  source: ItemDetail;
  disabled: boolean;
  onClose: () => void;
}) => {
  const path = source.memberships[0]?.path;
  return (
    <header className="flex shrink-0 items-start gap-3 border-b border-divider py-3.5 pr-4 pl-7">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <DialogTitle className="text-body font-bold">Derive Item</DialogTitle>
        <DialogDescription className="flex min-w-0 items-center gap-1.5 text-body-sm/[18px] text-subtle-foreground">
          <Lock aria-hidden="true" className="size-3 shrink-0" />
          <span className="shrink-0">Derived from</span>
          {path !== undefined && <SpaceSwatch path={path} />}
          <span className="truncate font-medium text-foreground underline decoration-1 underline-offset-[3px]">
            {source.title}
          </span>
          <span className="shrink-0 max-sm:sr-only">
            · Source stays unchanged.
          </span>
        </DialogDescription>
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label="Close"
        disabled={disabled}
        onClick={onClose}
      >
        <X aria-hidden="true" className="text-muted-foreground" />
      </Button>
    </header>
  );
};

// Select text in the source's description to quote it into the new Item.
const QuotableText = ({
  text,
  onQuote,
}: {
  text: string;
  onQuote: (quote: string) => void;
}) => {
  const ref = useRef<HTMLParagraphElement>(null);
  const [selection, setSelection] = useState<{
    text: string;
    top: number;
  } | null>(null);
  const readSelection = () => {
    const current = window.getSelection();
    const quoted = current?.toString().trim() ?? "";
    const node = ref.current;
    if (
      quoted === "" ||
      node === null ||
      current === null ||
      current.rangeCount === 0 ||
      !node.contains(current.anchorNode)
    ) {
      setSelection(null);
      return;
    }
    const range = current.getRangeAt(0).getBoundingClientRect();
    const box = node.getBoundingClientRect();
    setSelection({ text: quoted, top: range.bottom - box.top + 8 });
  };
  const read = useEffectEvent(readSelection);
  // Pointer and keyboard selections both end in mouseup or keyup.
  useEffect(() => {
    const listener = () => {
      read();
    };
    document.addEventListener("mouseup", listener);
    document.addEventListener("keyup", listener);
    return () => {
      document.removeEventListener("mouseup", listener);
      document.removeEventListener("keyup", listener);
    };
  }, []);
  return (
    <div className="relative pt-1">
      <p
        ref={ref}
        className="text-body-sm/5 whitespace-pre-line text-muted-foreground selection:bg-text-selection selection:text-foreground"
      >
        {text}
      </p>
      {selection && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          style={{ top: selection.top }}
          className="absolute left-2 z-10 border-border-raised bg-popover font-medium shadow-[0_4px_16px_var(--color-scrim)] hover:bg-popover"
          onClick={() => {
            onQuote(selection.text);
            window.getSelection()?.removeAllRanges();
            setSelection(null);
          }}
        >
          <TextQuote aria-hidden="true" />
          Quote in new Item
        </Button>
      )}
    </div>
  );
};

export const DeriveSource = ({
  source,
  onQuote,
}: {
  source: ItemDetail;
  onQuote: (quote: string) => void;
}) => {
  const [shown, setShown] = useState(true);
  const preview = detailCardPreview(source);
  const path = source.memberships[0]?.path;
  const derived = source.relationships.filter(
    (relationship) =>
      relationship.type === "derived from" &&
      relationship.targetItemId === source.id
  );
  if (!shown) {
    return (
      <div className="hidden shrink-0 border-r border-divider bg-background p-2 lg:block">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Show source"
          onClick={() => {
            setShown(true);
          }}
        >
          <PanelLeftOpen aria-hidden="true" />
        </Button>
      </div>
    );
  }
  return (
    <section
      aria-label="Source Item"
      className="flex w-full shrink-0 flex-col gap-4 border-b border-divider bg-background p-5 lg:w-80 lg:overflow-y-auto lg:border-r lg:border-b-0"
    >
      <div className="flex h-7 shrink-0 items-center justify-between">
        <span className="flex items-center gap-1.5 text-caption tracking-caption text-subtle-foreground">
          <Lock aria-hidden="true" className="size-3" />
          Source · Read-only
        </span>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="font-medium"
          onClick={() => {
            setShown(false);
          }}
        >
          Hide source
        </Button>
      </div>
      <div className="flex flex-col gap-1">
        <h3 className="text-title/[22px] font-semibold wrap-anywhere">
          {source.title}
        </h3>
        <p className="flex min-w-0 items-center gap-2 text-body-sm/[18px] text-muted-foreground">
          {source.itemType ?? "Item"}
          {path !== undefined && (
            <>
              <span aria-hidden="true" className="text-border-badge">
                ·
              </span>
              <SpaceSwatch path={path} />
              <span className="truncate text-caption">{path}</span>
            </>
          )}
        </p>
      </div>
      {(preview.imageId !== null || preview.code !== null) && (
        <div className="flex h-44 shrink-0 items-center justify-center overflow-hidden rounded-md border border-divider bg-code">
          <PreviewFigure preview={preview} title={source.title} fit="cover" />
        </div>
      )}
      {preview.excerpt.trim() !== "" && (
        <QuotableText text={preview.excerpt} onQuote={onQuote} />
      )}
      <div className="flex gap-2 pt-4">
        <Button
          nativeButton={false}
          variant="outline"
          size="sm"
          className="border-border-raised text-body-sm font-normal"
          render={
            <Link
              to="/items/$itemId"
              params={{ itemId: source.id }}
              target="_blank"
            />
          }
        >
          Open source Item
          <ArrowUpRight
            aria-hidden="true"
            className="size-[13px] text-muted-foreground"
          />
        </Button>
        {preview.url !== null && (
          <a
            href={preview.url}
            target="_blank"
            rel="noreferrer"
            className={cn(
              buttonVariants({ variant: "ghost", size: "sm" }),
              "text-body-sm font-normal text-muted-foreground"
            )}
          >
            Open original
            <ArrowUpRight aria-hidden="true" className="size-[13px]" />
          </a>
        )}
      </div>
      <Collapsible className="mt-auto flex flex-col gap-1.5 border-t border-divider pt-3">
        <CollapsibleTrigger className="group/source flex items-center gap-1.5 rounded-xs text-body-sm/[18px] focus-visible:focus-ring">
          <ChevronRight
            aria-hidden="true"
            className="size-3.5 text-muted-foreground group-data-panel-open/source:rotate-90"
            strokeWidth={2}
          />
          Source of
          <span className="text-caption text-subtle-foreground">
            {derived.length} Item{derived.length === 1 ? "" : "s"}
          </span>
        </CollapsibleTrigger>
        <CollapsibleContent>
          {derived.length === 0 ? (
            <p className="pl-5 text-caption text-muted-foreground">
              No Items derived from it yet.
            </p>
          ) : (
            <ul className="flex flex-col gap-1">
              {derived.map(({ otherItem }) => (
                <li
                  key={otherItem.id}
                  className="flex flex-col gap-[3px] rounded-md border border-border bg-card px-3 py-2.5"
                >
                  <span className="flex items-baseline justify-between gap-2.5">
                    <span className="text-body-sm/[18px] font-medium wrap-anywhere">
                      {otherItem.title}
                    </span>
                    <span className="shrink-0 text-caption text-subtle-foreground">
                      {otherItem.itemType}
                    </span>
                  </span>
                  {otherItem.location !== undefined && (
                    <span className="flex items-center gap-1.5 text-caption text-muted-foreground">
                      <SpaceSwatch
                        path={otherItem.location}
                        className="size-1.5"
                      />
                      <ItemPath path={otherItem.location} spaceOnly />
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </CollapsibleContent>
      </Collapsible>
    </section>
  );
};

// Item type sits in the document; the summary names what is folded here.
const propertySummary = (value: CaptureDraft) => {
  const tags = value.tags ?? [];
  return [
    `${stanceLabels[value.stance ?? "unspecified"]} stance`,
    tags.length === 0
      ? "No tags"
      : `${tags.length} tag${tags.length === 1 ? "" : "s"}`,
  ].join(" · ");
};

const insertActions = [
  { label: "Block", icon: Plus, action: "paragraph" },
  { label: "Code", icon: Code, action: "codeBlock" },
  { label: "Image", icon: ImageIcon, action: "files" },
  { label: "File", icon: FileIcon, action: "files" },
] as const;

// Paper 06.3: the derived document's insert row with its Item type.
export const DeriveInsertRow = ({
  disabled,
  onAppend,
  onChooseFiles,
  children,
}: {
  disabled: boolean;
  onAppend: (type: "paragraph" | "codeBlock") => void;
  onChooseFiles: () => void;
  children: ReactNode;
}) => (
  <div className="-mx-2 flex shrink-0 flex-wrap items-center gap-1">
    {insertActions.map(({ label, icon: Icon, action }) => (
      <Button
        key={label}
        type="button"
        variant="ghost"
        disabled={disabled}
        className="h-7 gap-1.5 px-2 text-body-sm font-normal text-muted-foreground [&_svg]:size-3.5"
        onClick={() => {
          if (action === "files") {
            onChooseFiles();
          } else {
            onAppend(action);
          }
        }}
      >
        <Icon aria-hidden="true" />
        {label}
      </Button>
    ))}
    <span className="flex-1" />
    {children}
  </div>
);

export const DeriveAside = ({
  collections,
  source,
  suggestSource,
  value,
  disabled,
  onCollectionsChange,
  children,
}: {
  collections: CollectionSummary[];
  source: ItemDetail;
  // A template usually sits in a Collection of its own, so it suggests none.
  suggestSource: boolean;
  value: CaptureDraft;
  disabled: boolean;
  onCollectionsChange: (next: string[]) => void;
  // Item type, Stance, Tags, Source and Notes from the shared Capture parts.
  children: ReactNode;
}) => {
  const selected = value.collectionIds;
  const chosen = collections.filter(({ id }) => selected.includes(id));
  const suggested = (suggestSource ? source.memberships : [])
    .filter(({ collectionId }) => !selected.includes(collectionId))
    .slice(0, 3);
  const add = (collectionId: string) => {
    onCollectionsChange([...selected, collectionId]);
  };
  return (
    <aside className="flex w-full shrink-0 flex-col gap-5 border-t border-divider px-6 pt-6 pb-7 lg:w-[264px] lg:overflow-y-auto lg:border-t-0 lg:border-l">
      <section aria-label="Destination" className="flex flex-col gap-2.5">
        <h3 className="text-caption tracking-caption text-subtle-foreground">
          Destination
        </h3>
        {chosen.length === 0 ? (
          <div className="flex flex-col gap-0.5">
            <p className="text-body-sm/[18px] font-semibold">Inbox</p>
            <p className="text-body-sm/[18px] text-muted-foreground">
              No Collections selected
            </p>
          </div>
        ) : (
          <ul className="flex flex-col gap-1">
            {chosen.map((entry) => {
              const path = collectionPath(collections, entry);
              return (
                <li
                  key={entry.id}
                  className="flex items-start gap-2 text-body-sm/[18px]"
                >
                  <SpaceSwatch path={path} className="mt-[5px] size-2" />
                  <span className="min-w-0 flex-1 wrap-anywhere">
                    <ItemPath path={path} spaceOnly />
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    aria-label={`Remove ${path}`}
                    className="-my-0.5 text-subtle-foreground"
                    disabled={disabled}
                    onClick={() => {
                      onCollectionsChange(
                        selected.filter((id) => id !== entry.id)
                      );
                    }}
                  >
                    <X aria-hidden="true" />
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
        {suggested.length > 0 && (
          <div className="flex flex-col gap-0.5">
            <p className="pt-1 text-caption tracking-caption text-subtle-foreground">
              Suggested · the source’s Collection
              {suggested.length === 1 ? "" : "s"}
            </p>
            {suggested.map(({ collectionId, path }) => {
              const segments = path.split(" / ");
              const space = segments[0] ?? "";
              return (
                <div
                  key={collectionId}
                  className="flex items-center gap-x-2.5 rounded-sm px-2 py-1"
                >
                  <span className="flex h-[18px] w-2 shrink-0 items-center self-start">
                    <SpaceSwatch path={path} className="size-2" />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="text-body-sm/[18px] font-medium wrap-anywhere">
                      {segments.at(-1)}
                    </span>
                    {segments.length > 1 && (
                      <span
                        style={{ color: spaceColor(space) }}
                        className="truncate font-mono text-caption tracking-mono-sm"
                      >
                        {segments.slice(0, -1).join(" / ")}
                      </span>
                    )}
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-label={`Add to ${path}`}
                    className="font-medium"
                    disabled={disabled}
                    onClick={() => {
                      add(collectionId);
                    }}
                  >
                    <Plus aria-hidden="true" />
                    Add
                  </Button>
                </div>
              );
            })}
          </div>
        )}
        <MembershipPicker
          collections={collections}
          memberIds={selected}
          disabled={disabled}
          triggerVariant="ghost"
          triggerClassName="h-7 self-start px-0 font-normal text-muted-foreground hover:bg-transparent hover:text-foreground [&_svg]:size-3"
          trigger={
            <>
              <Plus aria-hidden="true" />
              Add to Collection
            </>
          }
          onAdd={async (collectionId) => {
            add(collectionId);
            await Promise.resolve();
          }}
        />
      </section>
      <Collapsible className="flex flex-col gap-4 border-t border-divider pt-5">
        <CollapsibleTrigger className="group/properties flex flex-wrap items-center gap-x-1.5 gap-y-0.5 rounded-xs text-left focus-visible:focus-ring">
          <ChevronRight
            aria-hidden="true"
            className="size-3.5 text-muted-foreground group-data-panel-open/properties:rotate-90"
            strokeWidth={2}
          />
          <span className="text-body-sm/7">More properties</span>
          <span className="basis-full pl-5 text-caption tracking-caption text-subtle-foreground">
            {propertySummary(value)}
          </span>
        </CollapsibleTrigger>
        <CollapsibleContent className="flex flex-col gap-6">
          {children}
        </CollapsibleContent>
      </Collapsible>
    </aside>
  );
};
