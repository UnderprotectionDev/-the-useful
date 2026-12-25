import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  Download,
  Ellipsis,
  Eye,
  Folder,
  Link2,
  SquareArrowOutUpRight,
} from "lucide-react";
import { useRef, useState } from "react";
import type { ReactNode, RefObject, SyntheticEvent } from "react";

import { Button } from "@/components/ui/button";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { CopyPagesIcon, EditIcon, TrashIcon } from "@/components/ui/icons";
import { toast } from "@/components/ui/toast";
import {
  ItemMembershipPopover,
  useItemActions,
  useRemoveMembership,
} from "@/features/collections/public";
import { agentContext } from "@/features/items/content/agent-context";
import { assetReferences } from "@/features/items/content/serialization";
import { useItemUpdate } from "@/features/items/hooks/use-item-update";
import { stanceLabels, stances } from "@/features/items/schemas";
import type { ItemDetail } from "@/features/items/schemas";
import {
  copyItemLink,
  copyText,
} from "@/features/items/ui/components/content/detail-actions";
import { downloadFile } from "@/lib/download";
import { rpcQuery } from "@/lib/orpc/query";
import { cn } from "@/lib/utils";

interface MenuItem {
  id: string;
  title: string;
}

// Copy for agent, Download files and Copy link; without `detail` only the
// link is ready.
export const ItemCopyEntries = ({
  item,
  detail,
}: {
  item: MenuItem;
  detail: ItemDetail | undefined;
}) => (
  <>
    <DropdownMenuItem
      disabled={detail === undefined}
      onClick={() => {
        if (detail) {
          void copyText(agentContext(detail), "Copied for agent");
        }
      }}
    >
      <CopyPagesIcon aria-hidden="true" /> Copy for agent
    </DropdownMenuItem>
    {detail && assetReferences(detail.content).length > 0 && (
      <DropdownMenuItem
        onClick={() => {
          void downloadFile(
            `/api/items/${item.id}/package`,
            `${item.title}.zip`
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
        void copyItemLink(item);
      }}
    >
      <Link2 aria-hidden="true" /> Copy link
    </DropdownMenuItem>
  </>
);

const MembershipEntries = ({
  detail,
  refreshing,
  onRemoved,
  children,
}: {
  detail: ItemDetail;
  refreshing: boolean;
  onRemoved?: (collectionId: string) => void;
  children: ReactNode;
}) => {
  const remove = useRemoveMembership(detail.memberships);
  // The menu closes on click; only mutateAsync still reports back then.
  const removeFrom = async (collectionId: string) => {
    try {
      await remove.mutateAsync({ itemId: detail.id, collectionId });
    } catch {
      toast.add({
        title: "Unable to remove Membership. Try again.",
        type: "error",
      });
      return;
    }
    onRemoved?.(collectionId);
  };
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger disabled={refreshing || remove.isPending}>
        <Folder aria-hidden="true" /> Manage memberships
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent className="max-w-72">
        {children}
        {detail.memberships.map(({ collectionId, path }) => (
          <DropdownMenuItem
            key={collectionId}
            className="whitespace-normal"
            onClick={() => {
              void removeFrom(collectionId);
            }}
          >
            Remove from {path}
          </DropdownMenuItem>
        ))}
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
};

const StanceEntries = ({
  detail,
  refreshing,
  children,
}: {
  detail: ItemDetail;
  refreshing: boolean;
  children?: ReactNode;
}) => {
  const stance = useItemUpdate(detail);
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger disabled={refreshing || stance.pending}>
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
        {children}
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
};

// Manage memberships and Edit Stance; `membership` leads the first submenu
// and `stance` ends the second.
export const ItemOrganizationMenus = ({
  membership,
  stance,
  onRemoved,
  ...shared
}: {
  detail: ItemDetail;
  refreshing: boolean;
  membership: ReactNode;
  stance?: ReactNode;
  onRemoved?: (collectionId: string) => void;
}) => (
  <>
    <MembershipEntries {...shared} onRemoved={onRemoved}>
      {membership}
    </MembershipEntries>
    <StanceEntries {...shared}>{stance}</StanceEntries>
  </>
);

interface ItemActionsProps {
  item: MenuItem;
  // Opens the Item over its list; without it Open leads to the Item page.
  onOpen?: () => void;
  // The menu of an Item that is open already leaves Open out.
  opened?: boolean;
  pageSearch?: { from?: string; fromPage?: number };
  onTrashed?: () => void;
  onMembershipRemoved?: (collectionId: string) => void;
  // Entries only this list has.
  children?: ReactNode;
}

// Mounted while the menu is open, so a list never reads its rows' details.
const ItemActionEntries = ({
  item,
  onOpen,
  opened = false,
  pageSearch,
  onTrashed,
  onMembershipRemoved,
  onAdd,
  children,
}: ItemActionsProps & { onAdd: () => void }) => {
  const actions = useItemActions();
  const { data, isError, isFetching } = useQuery(
    rpcQuery.items.detail.queryOptions({ input: { id: item.id } })
  );
  const page = (
    <Link
      to="/items/$itemId"
      params={{ itemId: item.id }}
      search={pageSearch ?? {}}
    />
  );
  return (
    <>
      {onOpen ? (
        <>
          <DropdownMenuItem onClick={onOpen}>
            <Eye aria-hidden="true" /> Open
          </DropdownMenuItem>
          <DropdownMenuItem render={page}>
            <SquareArrowOutUpRight aria-hidden="true" /> Open as page
          </DropdownMenuItem>
        </>
      ) : (
        !opened && (
          <DropdownMenuItem render={page}>
            <SquareArrowOutUpRight aria-hidden="true" /> Open
          </DropdownMenuItem>
        )
      )}
      {(data === undefined || data.lifecycle === "active") && (
        <DropdownMenuItem
          disabled={data === undefined}
          render={
            <Link
              to="/items/$itemId"
              params={{ itemId: item.id }}
              search={{ ...pageSearch, edit: true }}
            />
          }
        >
          <EditIcon aria-hidden="true" /> Edit
        </DropdownMenuItem>
      )}
      <ItemCopyEntries item={item} detail={data} />
      {children}
      {data ? (
        <ItemOrganizationMenus
          detail={data}
          refreshing={isFetching}
          membership={
            <DropdownMenuItem onClick={onAdd}>
              Add to Collection…
            </DropdownMenuItem>
          }
          onRemoved={onMembershipRemoved}
        />
      ) : (
        <>
          <DropdownMenuItem disabled>
            <Folder aria-hidden="true" /> Manage memberships
          </DropdownMenuItem>
          <DropdownMenuItem disabled>
            <EditIcon aria-hidden="true" /> Edit Stance
          </DropdownMenuItem>
          {isError && (
            <p
              role="alert"
              className="px-3 py-1.5 text-caption text-muted-foreground"
            >
              Unable to load Item details.
            </p>
          )}
        </>
      )}
      <DropdownMenuSeparator />
      <DropdownMenuItem
        variant="destructive"
        onClick={() => {
          void actions.trash([item.id], item.title).then((ok) => {
            if (ok) {
              onTrashed?.();
            }
            return ok;
          });
        }}
      >
        <TrashIcon aria-hidden="true" /> Move to Trash
      </DropdownMenuItem>
    </>
  );
};

// Lets the menu close and return focus before the popover takes it.
const useAddPopover = () => {
  const [open, setOpen] = useState(false);
  return {
    open,
    onOpenChange: setOpen,
    handleAdd: () => {
      requestAnimationFrame(() => {
        setOpen(true);
      });
    },
  };
};

const contentClass = "w-[260px]";

// The … button of one Item. A list controls `open` to open it by right click.
export const ItemActionsMenu = ({
  overlay = false,
  anchor,
  open,
  onOpenChange,
  ...entries
}: ItemActionsProps & {
  // Sits on a card and shows while the card is hovered or focused.
  overlay?: boolean;
  // Where Add to Collection opens; the button by default.
  anchor?: RefObject<HTMLElement | null>;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) => {
  const { item } = entries;
  const button = useRef<HTMLButtonElement>(null);
  const { handleAdd, ...popover } = useAddPopover();
  return (
    <>
      <DropdownMenu open={open} onOpenChange={onOpenChange}>
        <DropdownMenuTrigger
          render={
            <Button
              ref={button}
              variant="ghost"
              size="icon-sm"
              aria-label={`Actions for ${item.title}`}
              className={cn(
                overlay &&
                  "relative z-10 bg-popover/80 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 data-popup-open:opacity-100 pointer-coarse:opacity-100"
              )}
            />
          }
        >
          <Ellipsis aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className={contentClass}>
          <ItemActionEntries {...entries} onAdd={handleAdd} />
        </DropdownMenuContent>
      </DropdownMenu>
      <ItemMembershipPopover
        itemId={item.id}
        anchor={anchor ?? button}
        {...popover}
      />
    </>
  );
};

// The same menu at the pointer, for a Listbox whose options cannot hold a
// button. One menu serves every row.
export const WorkbenchContextMenu = ({
  items,
  onSelect,
  onOpen,
  children,
}: {
  items: MenuItem[];
  onSelect: (id: string) => void;
  onOpen?: (id: string) => void;
  children: ReactNode;
}) => {
  const [item, setItem] = useState<MenuItem | null>(null);
  const row = useRef<HTMLElement | null>(null);
  const { handleAdd, ...popover } = useAddPopover();
  const target = (event: SyntheticEvent) => {
    row.current =
      event.target instanceof Element
        ? event.target.closest<HTMLElement>("[data-workbench-row]")
        : null;
    const next = items.find(
      ({ id }) => id === row.current?.dataset.workbenchRow
    );
    if (next) {
      setItem(next);
    }
    return next;
  };
  return (
    <>
      <ContextMenu>
        <ContextMenuTrigger
          // A long press opens the menu without a contextmenu event.
          onTouchStart={(event) => {
            target(event);
          }}
          onContextMenu={(event) => {
            const next = target(event);
            if (next) {
              onSelect(next.id);
            } else {
              event.preventBaseUIHandler();
            }
          }}
        >
          {children}
        </ContextMenuTrigger>
        {item && (
          <ContextMenuContent
            aria-label={`Actions for ${item.title}`}
            className={contentClass}
          >
            <ItemActionEntries
              item={item}
              onOpen={
                onOpen &&
                (() => {
                  onOpen(item.id);
                })
              }
              onAdd={handleAdd}
            />
          </ContextMenuContent>
        )}
      </ContextMenu>
      {item && (
        <ItemMembershipPopover itemId={item.id} anchor={row} {...popover} />
      )}
    </>
  );
};
