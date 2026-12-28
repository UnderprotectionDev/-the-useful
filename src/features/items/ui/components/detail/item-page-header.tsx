import { Link, useHydrated } from "@tanstack/react-router";
import {
  ArchiveRestore,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Code,
  Ellipsis,
  Link2,
  Pin,
  SquareArrowOutUpRight,
  Text,
} from "lucide-react";
import { useRef, useState } from "react";
import type { ReactNode } from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  ArchivedIcon,
  CopyPagesIcon,
  EditIcon,
  InspectorIcon,
  PreviewIcon,
  TrashIcon,
} from "@/components/ui/icons";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "@/components/ui/segmented-control";
import { toast } from "@/components/ui/toast";
import { useCollectionItemSequence } from "@/features/collections/public";
import {
  agentContext,
  codeBlocks,
} from "@/features/items/content/agent-context";
import { quickCopyBlocks } from "@/features/items/content/quick-copy";
import {
  assetReferences,
  originalText,
} from "@/features/items/content/serialization";
import { useTrashItem } from "@/features/items/hooks/use-trash-item";
import type { ItemDetail } from "@/features/items/schemas";
import { ArchiveItemDialog } from "@/features/items/ui/components/archive-item-dialog";
import {
  copyItemLink,
  copyText,
  DownloadButton,
} from "@/features/items/ui/components/content/detail-actions";
import {
  ItemCopyEntries,
  ItemOrganizationMenus,
} from "@/features/items/ui/components/item-actions-menu";
import { useItemPin } from "@/features/items/ui/components/item-pin";
import { useUnarchiveItem } from "@/features/items/ui/components/unarchive-item-button";
import { cn } from "@/lib/utils";

import { ItemPath, SpaceSwatch } from "./item-path";

export type ItemMode = "preview" | "edit";

export interface ItemOrigin {
  collectionId: string;
  // The Collection browse page the Item sits on.
  page: number;
}

// The Collection the page pages through: where it was opened from, else the
// Item's first Membership.
export const itemCollection = (
  detail: Pick<ItemDetail, "memberships">,
  origin?: ItemOrigin
) => {
  const collectionId =
    origin?.collectionId ?? detail.memberships.at(0)?.collectionId;
  const membership = detail.memberships.find(
    (entry) => entry.collectionId === collectionId
  );
  return collectionId === undefined
    ? undefined
    : {
        collectionId,
        page: origin?.page ?? 0,
        path: membership?.path,
      };
};

const stepLink = (
  collectionId: string,
  step: { itemId: string; page: number }
) => ({
  to: "/items/$itemId" as const,
  params: { itemId: step.itemId },
  search: (previous: Record<string, unknown>) => ({
    ...previous,
    from: collectionId,
    fromPage: step.page === 0 ? undefined : step.page,
  }),
});

// "‹ 4 of 9 ›" beside the path.
const CollectionStepper = ({
  collectionId,
  page,
  itemId,
}: {
  collectionId: string;
  page: number;
  itemId: string;
}) => {
  const sequence = useCollectionItemSequence(collectionId, page, itemId);
  if (
    sequence.position === undefined ||
    sequence.total === undefined ||
    sequence.total === 1
  ) {
    return null;
  }
  const step = (direction: "previous" | "next") => {
    const target = sequence[direction];
    const label = direction === "previous" ? "Previous Item" : "Next Item";
    const Icon = direction === "previous" ? ChevronLeft : ChevronRight;
    const className = cn(
      buttonVariants({ variant: "ghost", size: "icon-sm" }),
      "text-muted-foreground [&_svg]:size-4"
    );
    return target === undefined ? (
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={label}
        disabled
        className="text-muted-foreground [&_svg]:size-4"
      >
        <Icon aria-hidden="true" />
      </Button>
    ) : (
      <Link
        {...stepLink(collectionId, target)}
        aria-label={label}
        className={className}
      >
        <Icon aria-hidden="true" />
      </Link>
    );
  };
  return (
    <nav
      aria-label="Items in this Collection"
      className="hidden shrink-0 items-center gap-1 pl-2 md:flex"
    >
      <span aria-hidden="true" className="mr-1.5 h-4 w-px bg-divider" />
      <span className="ml-2">{step("previous")}</span>
      <span
        aria-live="polite"
        className="font-mono text-label whitespace-nowrap text-muted-foreground tabular-nums"
      >
        {sequence.position} of {sequence.total}
      </span>
      {step("next")}
    </nav>
  );
};

// Back, the Collection path (+N more) and the stepper.
export const ItemHeaderPath = ({
  detail,
  origin,
  stepper = true,
  title,
}: {
  detail: Pick<ItemDetail, "id" | "memberships" | "lifecycle">;
  origin?: ItemOrigin;
  stepper?: boolean;
  title?: string;
}) => {
  const collection = itemCollection(detail, origin);
  const archived = detail.lifecycle === "archived";
  const fallback = archived ? "Archive" : "Inbox";
  const more = detail.memberships.length - 1;
  return (
    <div className="flex min-w-0 flex-1 basis-0 items-center gap-2 max-md:flex-none">
      {collection === undefined ? (
        <Link
          to={archived ? "/archive" : "/inbox"}
          aria-label={`Back to ${fallback}`}
          className={cn(
            buttonVariants({ variant: "ghost", size: "icon-sm" }),
            "text-muted-foreground"
          )}
        >
          <ChevronLeft aria-hidden="true" className="size-4" />
        </Link>
      ) : (
        <Link
          to="/collections/$collectionId"
          params={{ collectionId: collection.collectionId }}
          aria-label="Back to Collection"
          className={cn(
            buttonVariants({ variant: "ghost", size: "icon-sm" }),
            "text-muted-foreground"
          )}
        >
          <ChevronLeft aria-hidden="true" className="size-4" />
        </Link>
      )}
      {/* Narrow headers keep room for the mode switch and Inspector. */}
      <nav
        aria-label="breadcrumb"
        className="hidden min-w-0 items-center gap-2 md:flex"
      >
        {title !== undefined && (
          <span className="max-w-[45%] min-w-0 shrink-0 truncate text-label font-medium">
            {title}
          </span>
        )}
        {collection?.path === undefined ? (
          <span className="font-mono text-label text-subtle-foreground">
            {fallback}
          </span>
        ) : (
          <>
            <SpaceSwatch path={collection.path} />
            <Link
              to="/collections/$collectionId"
              params={{ collectionId: collection.collectionId }}
              className="truncate rounded-xs text-label hover:underline focus-visible:focus-ring"
            >
              <ItemPath path={collection.path} />
            </Link>
          </>
        )}
        {more > 0 && (
          <span className="shrink-0 text-label text-subtle-foreground">
            +{more} more
          </span>
        )}
      </nav>
      {stepper && collection !== undefined && (
        <CollectionStepper
          collectionId={collection.collectionId}
          page={collection.page}
          itemId={detail.id}
        />
      )}
    </div>
  );
};

export const ModeSwitch = ({
  mode,
  onModeChange,
  onIntent,
  disabled = false,
}: {
  mode: ItemMode;
  onModeChange: (mode: ItemMode) => void;
  onIntent?: () => void;
  disabled?: boolean;
}) => {
  const hydrated = useHydrated();
  return (
    <SegmentedControl
      aria-label="Item mode"
      value={mode}
      onPointerEnter={onIntent}
      onFocus={onIntent}
      disabled={disabled || !hydrated}
      onValueChange={(value) => {
        if (value === "preview" || value === "edit") {
          onModeChange(value);
        }
      }}
    >
      <SegmentedControlItem value="preview" className="sm:w-28">
        <PreviewIcon aria-hidden="true" />
        <span className="max-sm:sr-only">Preview</span>
      </SegmentedControlItem>
      <SegmentedControlItem value="edit" className="sm:w-28">
        <EditIcon aria-hidden="true" />
        <span className="max-sm:sr-only">Edit</span>
      </SegmentedControlItem>
    </SegmentedControl>
  );
};

const MenuEntry = ({
  icon,
  title,
  description,
}: {
  icon: ReactNode;
  title: string;
  description: string;
}) => (
  <>
    <span className="self-start pt-2 text-muted-foreground">{icon}</span>
    <span className="flex min-w-0 flex-col gap-0.5 py-1.5">
      <span className="text-label text-foreground">{title}</span>
      <span className="text-caption text-subtle-foreground">{description}</span>
    </span>
  </>
);

const copiedLines = (text: string, name?: string) => {
  const count = text.replace(/\n$/u, "").split("\n").length;
  const lines = count === 1 ? "1 line" : `All ${count} lines`;
  return name === undefined ? lines : `${name} · ${lines.toLowerCase()}`;
};

// Copy for agent: one primary action plus its copy targets. An image
// Reference leads with Download original instead (`primary` false).
export const CopyForAgent = ({
  detail,
  primary = true,
}: {
  detail: ItemDetail;
  primary?: boolean;
}) => {
  const codes = codeBlocks(detail);
  const texts = quickCopyBlocks(
    detail.content,
    detail.itemType === "Reusable Part"
  ).filter(({ kind }) => kind === "text");
  // Several text blocks around code have no single text to copy.
  const prose = texts.length === 1 ? texts[0]?.text : undefined;
  const copyContext = () => {
    void copyText(agentContext(detail), "Copied for agent");
  };
  return (
    <div className="flex shrink-0 gap-0.5">
      <Button
        variant={primary ? "default" : "outline"}
        className="rounded-r-xs pl-3.5"
        onClick={copyContext}
      >
        <CopyPagesIcon aria-hidden="true" className="size-3.5" />
        <span className="max-sm:sr-only">Copy for agent</span>
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              aria-label="More copy options"
              variant={primary ? "default" : "outline"}
              className={cn(
                "rounded-l-xs pr-2.5 pl-2",
                primary && "bg-primary-pressed"
              )}
            />
          }
        >
          <ChevronDown aria-hidden="true" className="size-3.5" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-70">
          <DropdownMenuItem className="items-start" onClick={copyContext}>
            <MenuEntry
              icon={<CopyPagesIcon aria-hidden="true" className="size-4" />}
              title="Copy agent context"
              description="Text, code, Stance, Validity, Usage, Source. Stored files are not included."
            />
          </DropdownMenuItem>
          {prose !== undefined && (
            <DropdownMenuItem
              className="items-start"
              onClick={() => {
                void copyText(prose, "Text copied");
              }}
            >
              <MenuEntry
                icon={<Text aria-hidden="true" className="size-4" />}
                title="Copy text"
                description="Only the words, without code or details"
              />
            </DropdownMenuItem>
          )}
          {codes.map((node, index) => {
            const text = originalText(node);
            const name = node.attrs?.filename ?? `Code ${index + 1}`;
            return (
              <DropdownMenuItem
                key={`${name}:${index}`}
                className="items-start"
                onClick={() => {
                  void copyText(text, "Code copied", name);
                }}
              >
                <MenuEntry
                  icon={<Code aria-hidden="true" className="size-4" />}
                  title={codes.length === 1 ? "Copy code" : `Copy ${name}`}
                  description={copiedLines(
                    text,
                    codes.length > 1
                      ? name
                      : (node.attrs?.filename ?? undefined)
                  )}
                />
              </DropdownMenuItem>
            );
          })}
          <DropdownMenuItem
            className="items-start"
            onClick={() => {
              void copyItemLink(detail);
            }}
          >
            <MenuEntry
              icon={<Link2 aria-hidden="true" className="size-4" />}
              title="Copy Item link"
              description="A link back to this Item"
            />
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
};

export const sourceUrl = (detail: Pick<ItemDetail, "sources">) =>
  detail.sources.find((source) => source.url !== null)?.url ?? undefined;

export const OpenSource = ({ url }: { url: string }) => (
  <a
    href={url}
    target="_blank"
    rel="noreferrer"
    className={cn(buttonVariants({ variant: "outline" }), "[&_svg]:size-3.5")}
  >
    <SquareArrowOutUpRight
      aria-hidden="true"
      className="text-muted-foreground"
    />
    Open source
  </a>
);

// One stored file downloads as itself; several download as the package.
export const DownloadOriginal = ({
  detail,
  primary = false,
}: {
  detail: ItemDetail;
  primary?: boolean;
}) => {
  const files = [
    ...new Map(
      assetReferences(detail.content).map((file) => [file.assetId, file])
    ).values(),
  ];
  const [only] = files;
  if (only === undefined) {
    return null;
  }
  return files.length === 1 ? (
    <DownloadButton
      path={`/api/assets/${only.assetId}`}
      filename={only.filename}
      label="Download original"
      text="Download original"
      variant={primary ? "default" : "outline"}
      className="[&_svg]:size-3.5"
    />
  ) : (
    <DownloadButton
      path={`/api/items/${detail.id}/package`}
      filename={`${detail.title}.zip`}
      label="Download original"
      text="Download original"
      className="[&_svg]:size-3.5"
    />
  );
};

export const InspectorToggle = ({
  open,
  onOpenChange,
  everywhere = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  // Shown at every width, for an Inspector that also opens as a sheet.
  everywhere?: boolean;
}) => (
  <Button
    variant="ghost"
    size="icon"
    aria-label="Inspector"
    aria-pressed={open}
    className={cn(
      "text-muted-foreground aria-pressed:bg-accent",
      !everywhere && "hidden lg:inline-flex"
    )}
    onClick={() => {
      onOpenChange(!open);
    }}
  >
    <InspectorIcon aria-hidden="true" />
  </Button>
);

export const HeaderDivider = () => (
  <span
    aria-hidden="true"
    className="h-5 w-px shrink-0 bg-divider max-sm:hidden"
  />
);

// Item actions share the same implementations as their header and Inspector controls.
export const ItemMoreMenu = ({
  detail,
  refreshing,
  onOrganize,
}: {
  detail: ItemDetail;
  refreshing: boolean;
  onOrganize?: () => void;
}) => {
  const hydrated = useHydrated();
  const pin = useItemPin(detail.id);
  const unarchive = useUnarchiveItem();
  const menuRef = useRef<HTMLButtonElement>(null);
  const trash = useTrashItem(detail);
  const [archiving, setArchiving] = useState(false);
  const url = sourceUrl(detail);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              ref={menuRef}
              variant="ghost"
              size="icon"
              aria-label="More Item actions"
              disabled={!hydrated}
              className="text-muted-foreground"
            />
          }
        >
          <Ellipsis aria-hidden="true" className="stroke-1" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" sideOffset={4} className="w-[260px]">
          <DropdownMenuGroup>
            <DropdownMenuLabel>Item</DropdownMenuLabel>
            {url !== undefined && (
              <DropdownMenuItem
                render={
                  <a
                    aria-label="Open source"
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                  />
                }
              >
                <PreviewIcon aria-hidden="true" /> Open source
              </DropdownMenuItem>
            )}
            <ItemCopyEntries item={detail} detail={detail} />
            {onOrganize !== undefined && (
              <ItemOrganizationMenus
                detail={detail}
                refreshing={refreshing}
                membership={
                  <DropdownMenuItem onClick={onOrganize}>
                    Manage Collections…
                  </DropdownMenuItem>
                }
                stance={
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={onOrganize}>
                      Stance &amp; state…
                    </DropdownMenuItem>
                  </>
                }
              />
            )}
            <DropdownMenuItem
              disabled={!pin.ready || pin.pending}
              onClick={() => {
                pin.toggle();
              }}
            >
              <Pin aria-hidden="true" /> {pin.pinned ? "Unpin" : "Pin"}
            </DropdownMenuItem>
            {detail.lifecycle === "active" ? (
              <DropdownMenuItem
                disabled={refreshing}
                onClick={() => {
                  setArchiving(true);
                }}
              >
                <ArchivedIcon aria-hidden="true" /> Archive…
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem
                disabled={refreshing || unarchive.isPending}
                onClick={() => {
                  unarchive.mutate(
                    { id: detail.id },
                    {
                      onError: () => {
                        toast.add({
                          title: "Unable to unarchive Item. Try again.",
                          type: "error",
                        });
                      },
                    }
                  );
                }}
              >
                <ArchiveRestore aria-hidden="true" /> Unarchive
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem
              variant="destructive"
              disabled={refreshing || trash.isPending}
              onClick={() => {
                trash.mutate({ id: detail.id });
              }}
            >
              <TrashIcon aria-hidden="true" /> Move to Trash
            </DropdownMenuItem>
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      <ArchiveItemDialog
        id={detail.id}
        title={detail.title}
        refreshing={refreshing}
        control={{
          open: archiving,
          onOpenChange: setArchiving,
          trigger: menuRef,
        }}
      />
    </>
  );
};
