import { Link, useHydrated } from "@tanstack/react-router";
import {
  ArchiveRestore,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Code,
  Download,
  Ellipsis,
  Folder,
  Link2,
  Pin,
  SquareArrowOutUpRight,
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
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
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
import {
  useCollectionItemSequence,
  useRemoveMembership,
} from "@/features/collections/public";
import {
  agentContext,
  codeBlocks,
} from "@/features/items/content/agent-context";
import {
  assetReferences,
  originalText,
} from "@/features/items/content/serialization";
import { useItemUpdate } from "@/features/items/hooks/use-item-update";
import { stanceLabels, stances } from "@/features/items/schemas";
import type { ItemDetail } from "@/features/items/schemas";
import { ArchiveItemDialog } from "@/features/items/ui/components/archive-item-dialog";
import { DownloadButton } from "@/features/items/ui/components/content/detail-actions";
import { useItemPin } from "@/features/items/ui/components/item-pin";
import { TrashItemDialog } from "@/features/items/ui/components/trash-item-dialog";
import { useUnarchiveItem } from "@/features/items/ui/components/unarchive-item-button";
import { downloadFile } from "@/lib/download";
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
    <div className="flex min-w-0 flex-1 basis-0 items-center gap-2">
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

const copyText = async (value: string, title: string, description?: string) => {
  try {
    await navigator.clipboard.writeText(value);
    toast.add({ title, description, type: "success" });
  } catch {
    toast.add({
      title: "Copy failed",
      description: "Select the original text to copy it manually.",
      type: "error",
    });
  }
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
    <span className="self-start pt-0.5 text-muted-foreground">{icon}</span>
    <span className="flex min-w-0 flex-col gap-0.5 py-1.5">
      <span className="text-label text-foreground">{title}</span>
      <span className="text-caption text-subtle-foreground">{description}</span>
    </span>
  </>
);

const lineCount = (text: string) => text.replace(/\n$/u, "").split("\n").length;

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
                  description={`${name}, all ${lineCount(text)} lines`}
                />
              </DropdownMenuItem>
            );
          })}
          <DropdownMenuItem
            className="items-start"
            onClick={() => {
              void copyText(
                new URL(`/items/${detail.id}`, window.location.origin).href,
                "Item link copied",
                detail.title
              );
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
  <span aria-hidden="true" className="h-5 w-px shrink-0 bg-divider" />
);

const ItemOrganizationMenus = ({
  detail,
  refreshing,
  onOrganize,
}: {
  detail: ItemDetail;
  refreshing: boolean;
  onOrganize: () => void;
}) => {
  const hydrated = useHydrated();
  const stance = useItemUpdate(detail);
  const remove = useRemoveMembership(detail.memberships);
  return (
    <>
      <DropdownMenuSub>
        <DropdownMenuSubTrigger
          disabled={!hydrated || refreshing || remove.isPending}
        >
          <Folder aria-hidden="true" /> Manage memberships
        </DropdownMenuSubTrigger>
        <DropdownMenuSubContent className="max-w-72">
          <DropdownMenuItem onClick={onOrganize}>
            Manage Collections…
          </DropdownMenuItem>
          {detail.memberships.map(({ collectionId, path }) => (
            <DropdownMenuItem
              key={collectionId}
              className="whitespace-normal"
              onClick={() => {
                remove.mutate(
                  { itemId: detail.id, collectionId },
                  {
                    onError: () => {
                      toast.add({
                        title: "Unable to remove Membership. Try again.",
                        type: "error",
                      });
                    },
                  }
                );
              }}
            >
              Remove from {path}
            </DropdownMenuItem>
          ))}
        </DropdownMenuSubContent>
      </DropdownMenuSub>
      <DropdownMenuSub>
        <DropdownMenuSubTrigger
          disabled={!hydrated || refreshing || stance.pending}
        >
          <EditIcon aria-hidden="true" /> Edit Stance
        </DropdownMenuSubTrigger>
        <DropdownMenuSubContent>
          <DropdownMenuRadioGroup
            value={detail.stance}
            onValueChange={(value) => {
              const next = stances.find((entry) => entry === value);
              if (next !== undefined && next !== detail.stance) {
                stance.update(
                  { stance: next },
                  {
                    onError: () => {
                      toast.add({
                        title: "Unable to update Stance. Try again.",
                        type: "error",
                      });
                    },
                  }
                );
              }
            }}
          >
            {stances.map((value) => (
              <DropdownMenuRadioItem key={value} value={value} closeOnClick>
                {stanceLabels[value]}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={onOrganize}>
            Stance &amp; state…
          </DropdownMenuItem>
        </DropdownMenuSubContent>
      </DropdownMenuSub>
    </>
  );
};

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
  const [dialog, setDialog] = useState<"archive" | "trash" | null>(null);
  const url = sourceUrl(detail);
  const files = assetReferences(detail.content);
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
            <DropdownMenuItem
              onClick={() => {
                void copyText(agentContext(detail), "Copied for agent");
              }}
            >
              <CopyPagesIcon aria-hidden="true" /> Copy for agent
            </DropdownMenuItem>
            {files.length > 0 && (
              <DropdownMenuItem
                onClick={() => {
                  void downloadFile(
                    `/api/items/${detail.id}/package`,
                    `${detail.title}.zip`
                  ).catch(() => {
                    toast.add({
                      title: "Unable to download files. Try again.",
                      type: "error",
                    });
                  });
                }}
              >
                <Download aria-hidden="true" /> Download files
              </DropdownMenuItem>
            )}
            <DropdownMenuItem
              onClick={() => {
                void copyText(
                  window.location.href,
                  "Item link copied",
                  detail.title
                );
              }}
            >
              <Link2 aria-hidden="true" /> Copy link
            </DropdownMenuItem>
            {onOrganize !== undefined && (
              <ItemOrganizationMenus
                detail={detail}
                refreshing={refreshing}
                onOrganize={onOrganize}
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
                  setDialog("archive");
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
              disabled={refreshing}
              onClick={() => {
                setDialog("trash");
              }}
            >
              <TrashIcon aria-hidden="true" /> Move to Trash…
            </DropdownMenuItem>
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      <ArchiveItemDialog
        id={detail.id}
        title={detail.title}
        refreshing={refreshing}
        control={{
          open: dialog === "archive",
          onOpenChange: (open) => {
            setDialog(open ? "archive" : null);
          },
          trigger: menuRef,
        }}
      />
      <TrashItemDialog
        detail={detail}
        lifecycle={detail.lifecycle === "archived" ? "archived" : "active"}
        refreshing={refreshing}
        control={{
          open: dialog === "trash",
          onOpenChange: (open) => {
            setDialog(open ? "trash" : null);
          },
          trigger: menuRef,
        }}
      />
    </>
  );
};
