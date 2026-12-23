import { useSuspenseQuery } from "@tanstack/react-query";
import { Link, useHydrated } from "@tanstack/react-router";
import { Circle, Ellipsis, X } from "lucide-react";
import { useRef, useState } from "react";

import { RetryAlert } from "@/components/layout/retry-alert";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { InTrashIcon, ReadOnlyIcon } from "@/components/ui/icons";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  assetNodes,
  DetailContent,
  DetailProperties,
  HistoryTab,
  StancePill,
  ValidityIcon,
} from "@/features/items/public";
import { validityLabels } from "@/features/items/schemas";
import type {
  PreviousLifecycle,
  TrashedItemDetail,
} from "@/features/items/schemas";
import { PermanentDeleteDialog } from "@/features/trash/ui/components/permanent-delete-dialog";
import { RestoreItemDialog } from "@/features/trash/ui/components/restore-item-dialog";
import { ReturnTree } from "@/features/trash/ui/components/return-tree";
import { countLabel } from "@/features/trash/ui/components/trash-dialog-item";
import { RestoreLifecycle } from "@/features/trash/ui/components/trash-item-summary";
import { rpcQuery } from "@/lib/orpc/query";
import { cn } from "@/lib/utils";

// Files beside other Content are counted under Kept with it and listed in the
// History tab; an Item that is only files shows them in its Preview.
const listedFiles = ({ content }: TrashedItemDetail) =>
  new Set(
    content.doc.content.every(({ type }) => type === "file")
      ? []
      : assetNodes(content)
          .filter(({ type }) => type === "file")
          .map(({ attrs }) => attrs.assetId)
  );

const TrashDetails = ({
  detail,
  refreshing,
  was,
}: {
  detail: TrashedItemDetail;
  refreshing: boolean;
  was?: PreviousLifecycle;
}) => {
  const hydrated = useHydrated();
  const [deleting, setDeleting] = useState(false);
  const menuRef = useRef<HTMLButtonElement>(null);
  const files = new Set(
    assetNodes(detail.content).map(({ attrs }) => attrs.assetId)
  ).size;
  const counted = [
    detail.relationships.length > 0 &&
      countLabel(detail.relationships.length, "Relationship"),
    files > 0 && countLabel(files, "file"),
  ]
    .filter(Boolean)
    .join(" and ");
  const assessed =
    detail.stance !== "unspecified" ||
    detail.maturity === "reviewed" ||
    detail.validity !== "unspecified";
  const facts = [
    counted,
    detail.tags.length > 0 && `tags ${detail.tags.join(", ")}`,
    detail.notes !== "" && "your note",
  ]
    .filter(Boolean)
    .join(", ");
  return (
    <>
      <section className="flex flex-col gap-3 border-b border-divider p-5">
        <div className="flex flex-col gap-1.5">
          <h1
            tabIndex={-1}
            className="text-title font-semibold tracking-title wrap-anywhere"
          >
            {detail.title}
          </h1>
          <p className="flex items-center gap-2 text-label text-muted-foreground">
            <InTrashIcon aria-hidden="true" className="size-3.5" />
            In Trash{detail.itemType ? ` · ${detail.itemType}` : ""}
          </p>
        </div>
        {assessed && (
          <div
            aria-label="Item status"
            className="flex flex-wrap items-center gap-2 text-caption text-muted-foreground [&_svg]:size-3.5"
          >
            {detail.stance !== "unspecified" && (
              <StancePill stance={detail.stance} />
            )}
            {detail.maturity === "reviewed" && (
              <span className="flex items-center gap-1">
                <Circle aria-hidden="true" />
                Reviewed
              </span>
            )}
            {detail.validity !== "unspecified" && (
              <span className="flex items-center gap-1">
                <ValidityIcon validity={detail.validity} />
                {validityLabels[detail.validity]}
              </span>
            )}
          </div>
        )}
        <div className="flex items-center gap-2">
          <RestoreItemDialog
            detail={detail}
            refreshing={refreshing}
            dimmed={deleting}
          />
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  ref={menuRef}
                  variant="outline"
                  size="icon"
                  aria-label="More Trash actions"
                  className="text-muted-foreground"
                  disabled={!hydrated || refreshing}
                />
              }
            >
              <Ellipsis aria-hidden="true" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              <DropdownMenuItem
                variant="destructive"
                onClick={() => {
                  setDeleting(true);
                }}
              >
                <InTrashIcon aria-hidden="true" /> Delete permanently…
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <PermanentDeleteDialog
            detail={detail}
            refreshing={refreshing}
            control={{
              open: deleting,
              onOpenChange: setDeleting,
              trigger: menuRef,
            }}
            was={was}
          />
        </div>
      </section>
      <section
        aria-label="Content"
        className="space-y-2 border-b border-divider px-5 py-4"
      >
        <h3 className="text-label text-subtle-foreground">Preview</h3>
        <div className="text-body [&_blockquote]:rounded-md [&_blockquote]:border [&_blockquote]:border-border [&_blockquote]:bg-accent [&_blockquote]:px-3 [&_blockquote]:py-2 [&_blockquote_p]:font-medium [&_blockquote+p]:mt-0 [&_p]:leading-[22px] [&>div]:gap-2 [&>div>*]:mt-0!">
          <DetailContent
            document={detail.content}
            contribution={detail.agentContributions}
            hiddenFiles={listedFiles(detail)}
            codeCards
          />
        </div>
      </section>
      <section className="flex flex-col border-b border-divider px-5 py-2 text-label">
        <h3 className="pt-2 pb-0.5 text-subtle-foreground">After Restore</h3>
        <div className="flex min-h-9 items-center gap-3">
          <span className="w-23 shrink-0 text-subtle-foreground">
            Lifecycle
          </span>
          <RestoreLifecycle lifecycle={detail.previousLifecycle} />
        </div>
        {detail.memberships.length === 0 && (
          <p className="py-1.5">
            {detail.previousLifecycle === "archived" ? "Archive" : "Inbox"} · No
            Memberships.
          </p>
        )}
        <div className="pt-0.5 pb-1 empty:hidden">
          <ReturnTree
            memberships={detail.memberships}
            removed={detail.removedMemberships}
          />
        </div>
        {detail.removedMemberships.length > 0 && (
          <p className="pb-2 text-subtle-foreground">
            Deleted Collections are not recreated.
          </p>
        )}
        {facts.length > 0 && (
          <div className="flex min-h-9 items-start gap-3 py-[9px]">
            <span className="w-23 shrink-0 text-subtle-foreground">
              Kept with it
            </span>
            <p className="min-w-0 wrap-anywhere">{facts}</p>
          </div>
        )}
      </section>
      <p className="flex gap-2.5 px-5 pt-3 pb-4 text-label text-muted-foreground">
        <span className="flex h-4.5 w-7 shrink-0 items-center justify-center">
          <ReadOnlyIcon aria-hidden="true" className="size-3.5" />
        </span>
        <span>
          Read-only in Trash.
          <br />
          Agents can’t see this Item here.
        </span>
      </p>
    </>
  );
};

const tabClass = "h-12! px-0 pb-[3px]! font-medium text-subtle-foreground";

export const TrashedItemView = ({
  itemId,
  was,
}: {
  itemId: string;
  was?: PreviousLifecycle;
}) => {
  const {
    data: detail,
    isRefetchError,
    isFetching,
    refetch,
  } = useSuspenseQuery(
    rpcQuery.items.trashedDetail.queryOptions({ input: { id: itemId } })
  );
  return (
    <aside
      aria-label="Trashed Item details"
      className="min-w-0 flex-1 border-l border-divider lg:w-[388px] lg:flex-none"
    >
      <Tabs defaultValue="details" className="h-full gap-0">
        <div className="flex h-12 shrink-0 items-center justify-between border-b border-divider px-5">
          <TabsList
            variant="line"
            aria-label="Trashed Item inspector"
            className="h-12 gap-5 border-0! p-0!"
          >
            <TabsTrigger value="details" className={tabClass}>
              Details
            </TabsTrigger>
            <TabsTrigger value="history" className={tabClass}>
              History
            </TabsTrigger>
          </TabsList>
          <Link
            to="/trash"
            search={{ was }}
            aria-label="Close Trashed Item"
            className={cn(
              buttonVariants({ variant: "ghost", size: "icon-sm" }),
              "mt-[7px] self-start text-subtle-foreground"
            )}
          >
            <X aria-hidden="true" />
          </Link>
        </div>
        {isRefetchError ? (
          <RetryAlert
            message="Unable to refresh Trashed Item."
            pending={isFetching}
            onRetry={() => {
              void refetch();
            }}
          />
        ) : (
          <>
            <TabsContent value="details" className="min-h-0">
              <ScrollArea className="h-full">
                <TrashDetails
                  detail={detail}
                  refreshing={isFetching}
                  was={was}
                />
              </ScrollArea>
            </TabsContent>
            <TabsContent value="history" className="min-h-0">
              <ScrollArea className="h-full">
                <HistoryTab detail={detail} />
                <div className="space-y-3 p-5">
                  {detail.relationships.length > 0 && (
                    <section
                      aria-label="Relationships"
                      className="space-y-2 text-label"
                    >
                      <h3 className="text-subtle-foreground">Relationships</h3>
                      <ul className="space-y-1">
                        {detail.relationships.map(
                          ({ sourceItemId, targetItemId, type, otherItem }) => (
                            <li
                              key={`${sourceItemId}:${targetItemId}:${type}`}
                              className="wrap-anywhere"
                            >
                              <span className="text-muted-foreground">
                                {type}
                              </span>{" "}
                              {otherItem.title}
                            </li>
                          )
                        )}
                      </ul>
                    </section>
                  )}
                  {listedFiles(detail).size > 0 && (
                    <section
                      aria-label="Files"
                      className="space-y-2 text-label"
                    >
                      <h3 className="text-subtle-foreground">Files</h3>
                      <DetailContent
                        document={{
                          ...detail.content,
                          doc: {
                            ...detail.content.doc,
                            content: detail.content.doc.content.filter(
                              ({ type }) => type === "file"
                            ),
                          },
                        }}
                      />
                    </section>
                  )}
                  <DetailProperties detail={detail} />
                </div>
              </ScrollArea>
            </TabsContent>
          </>
        )}
      </Tabs>
    </aside>
  );
};
