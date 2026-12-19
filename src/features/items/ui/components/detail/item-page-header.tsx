import { Link } from "@tanstack/react-router";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Code,
  Copy,
  Ellipsis,
  Eye,
  Link2,
  PanelRight,
  Pencil,
  SquareArrowOutUpRight,
} from "lucide-react";
import { useState } from "react";
import type { ReactNode } from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
import {
  assetReferences,
  originalText,
} from "@/features/items/content/serialization";
import type { ItemDetail } from "@/features/items/schemas";
import { ArchiveItemDialog } from "@/features/items/ui/components/archive-item-dialog";
import { DownloadButton } from "@/features/items/ui/components/content/detail-actions";
import { useItemPin } from "@/features/items/ui/components/item-pin";
import { TrashItemDialog } from "@/features/items/ui/components/trash-item-dialog";
import { UnarchiveItemButton } from "@/features/items/ui/components/unarchive-item-button";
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
  if (sequence.position === undefined || sequence.total === undefined) {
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
}: {
  detail: Pick<ItemDetail, "id" | "memberships" | "lifecycle">;
  origin?: ItemOrigin;
  stepper?: boolean;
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
            "text-muted-foreground [&_svg]:size-4"
          )}
        >
          <ChevronLeft aria-hidden="true" />
        </Link>
      ) : (
        <Link
          to="/collections/$collectionId"
          params={{ collectionId: collection.collectionId }}
          aria-label="Back to Collection"
          className={cn(
            buttonVariants({ variant: "ghost", size: "icon-sm" }),
            "text-muted-foreground [&_svg]:size-4"
          )}
        >
          <ChevronLeft aria-hidden="true" />
        </Link>
      )}
      {/* Narrow headers keep room for the mode switch and Inspector. */}
      <nav
        aria-label="breadcrumb"
        className="hidden min-w-0 items-center gap-2 md:flex"
      >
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
  disabled = false,
}: {
  mode: ItemMode;
  onModeChange: (mode: ItemMode) => void;
  disabled?: boolean;
}) => (
  <SegmentedControl
    aria-label="Item mode"
    value={mode}
    disabled={disabled}
    onValueChange={(value) => {
      if (value === "preview" || value === "edit") {
        onModeChange(value);
      }
    }}
  >
    <SegmentedControlItem value="preview" className="sm:w-28">
      <Eye aria-hidden="true" />
      <span className="max-sm:sr-only">Preview</span>
    </SegmentedControlItem>
    <SegmentedControlItem value="edit" className="sm:w-28">
      <Pencil aria-hidden="true" />
      <span className="max-sm:sr-only">Edit</span>
    </SegmentedControlItem>
  </SegmentedControl>
);

const copyText = async (value: string, title: string, description: string) => {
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
    void copyText(
      agentContext(detail),
      "Agent context copied",
      `Text, Stance, Usage, Scope and Compatibility for ${detail.title}.`
    );
  };
  return (
    <div className="flex shrink-0 gap-0.5">
      <Button
        variant={primary ? "default" : "outline"}
        className="rounded-r-xs pl-3.5"
        onClick={copyContext}
      >
        <Copy aria-hidden="true" className="size-3.5" />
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
              icon={<Copy aria-hidden="true" className="size-4" />}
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
    <PanelRight aria-hidden="true" />
  </Button>
);

export const HeaderDivider = () => (
  <span aria-hidden="true" className="h-5 w-px shrink-0 bg-divider" />
);

// Pin and Lifecycle actions.
export const ItemMoreMenu = ({
  detail,
  refreshing,
}: {
  detail: Pick<ItemDetail, "id" | "title" | "lifecycle">;
  refreshing: boolean;
}) => {
  const pin = useItemPin(detail.id);
  const [dialog, setDialog] = useState<"archive" | "trash" | null>(null);
  const control = (name: "archive" | "trash") => ({
    open: dialog === name,
    onOpenChange: (open: boolean) => {
      setDialog(open ? name : null);
    },
  });
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="ghost"
              size="icon"
              aria-label="More Item actions"
              className="text-muted-foreground"
            />
          }
        >
          <Ellipsis aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem
            disabled={!pin.ready || pin.pending}
            onClick={() => {
              pin.toggle();
            }}
          >
            {pin.pinned ? "Unpin" : "Pin"}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          {detail.lifecycle === "active" && (
            <DropdownMenuItem
              disabled={refreshing}
              onClick={() => {
                setDialog("archive");
              }}
            >
              Archive…
            </DropdownMenuItem>
          )}
          <DropdownMenuItem
            variant="destructive"
            disabled={refreshing}
            onClick={() => {
              setDialog("trash");
            }}
          >
            Move to Trash…
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {detail.lifecycle === "archived" && (
        <UnarchiveItemButton id={detail.id} refreshing={refreshing} />
      )}
      <ArchiveItemDialog
        id={detail.id}
        title={detail.title}
        refreshing={refreshing}
        control={control("archive")}
      />
      <TrashItemDialog
        id={detail.id}
        title={detail.title}
        refreshing={refreshing}
        control={control("trash")}
      />
    </>
  );
};
